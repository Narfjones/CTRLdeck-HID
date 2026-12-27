// Native macOS CoreAudio HAL + macOS 14.2+ CoreAudio Process Tap bridge for CTRLdeck.
// Compiled exclusively on macOS targets via `core/build.rs` with ARC (`-fobjc-arc`).
//
// Zero external apps, zero virtual audio drivers, zero kexts:
// - Master & Mic volume/mute via CoreAudio HAL (`AudioObjectSetPropertyData`)
// - Named output/input devices via `kAudioHardwarePropertyDevices`
// - Per-app volume, mute, and live peak VU metering via macOS 14.2+ `CATapDescription` +
//   `AudioHardwareCreateProcessTap` + private Aggregate Device + lock-free atomic gain IOProc.

#import <AppKit/AppKit.h>
#import <AudioToolbox/AudioToolbox.h>
#import <CoreAudio/CoreAudio.h>
#import <Foundation/Foundation.h>
#include <libproc.h>
#include <math.h>
#include <signal.h>
#include <stdatomic.h>
#include <stdbool.h>
#include <stdint.h>
#include <string.h>

#if __MAC_OS_X_VERSION_MAX_ALLOWED >= 140200
#import <CoreAudio/AudioHardwareTapping.h>
#import <CoreAudio/CATapDescription.h>
#define CTRLDECK_HAS_PROCESS_TAP 1
#else
#define CTRLDECK_HAS_PROCESS_TAP 0
#endif

typedef struct {
    int32_t pid;
    uint32_t object_id;
    uint8_t active;
    float peak;
    char process_name[128];
    char display_name[128];
    char bundle_id[160];
} MacAudioProcessEntry;

// ===================== ATOMIC FLOAT HELPERS =====================
static inline uint32_t f32_to_u32(float f) {
    uint32_t u = 0;
    memcpy(&u, &f, sizeof(u));
    return u;
}

static inline float u32_to_f32(uint32_t u) {
    float f = 0.0f;
    memcpy(&f, &u, sizeof(f));
    return f;
}

// ===================== HAL DEVICE HELPERS =====================
static AudioDeviceID get_default_device(AudioObjectPropertySelector selector) {
    AudioDeviceID dev = kAudioObjectUnknown;
    UInt32 size = sizeof(dev);
    AudioObjectPropertyAddress addr = {
        selector,
        kAudioObjectPropertyScopeGlobal,
        kAudioObjectPropertyElementMain,
    };
    if (AudioObjectGetPropertyData(kAudioObjectSystemObject, &addr, 0, NULL, &size, &dev) != noErr) {
        return kAudioObjectUnknown;
    }
    return dev;
}

static bool set_device_scalar_volume(AudioDeviceID dev, AudioObjectPropertyScope scope, float vol) {
    if (dev == kAudioObjectUnknown) return false;
    Float32 scalar = vol < 0.0f ? 0.0f : (vol > 1.0f ? 1.0f : vol);

    // Prefer VirtualMainVolume (handles stereo/multi-channel devices atomically)
    AudioObjectPropertyAddress vaddr = {
        kAudioHardwareServiceDeviceProperty_VirtualMainVolume,
        scope,
        kAudioObjectPropertyElementMain,
    };
    if (AudioObjectHasProperty(dev, &vaddr)) {
        Boolean settable = false;
        if (AudioObjectIsPropertySettable(dev, &vaddr, &settable) == noErr && settable) {
            return AudioObjectSetPropertyData(dev, &vaddr, 0, NULL, sizeof(scalar), &scalar) == noErr;
        }
    }

    // Fallback to direct channel scalar volume (main element 0, or L/R elements 1 & 2)
    bool ok = false;
    for (UInt32 ch = 0; ch <= 2; ch++) {
        AudioObjectPropertyAddress caddr = {
            kAudioDevicePropertyVolumeScalar,
            scope,
            ch,
        };
        if (AudioObjectHasProperty(dev, &caddr)) {
            Boolean settable = false;
            if (AudioObjectIsPropertySettable(dev, &caddr, &settable) == noErr && settable) {
                if (AudioObjectSetPropertyData(dev, &caddr, 0, NULL, sizeof(scalar), &scalar) == noErr) {
                    ok = true;
                    if (ch == 0) break;
                }
            }
        }
    }
    return ok;
}

static float get_device_scalar_volume(AudioDeviceID dev, AudioObjectPropertyScope scope) {
    if (dev == kAudioObjectUnknown) return 1.0f;
    Float32 scalar = 1.0f;
    UInt32 size = sizeof(scalar);

    AudioObjectPropertyAddress vaddr = {
        kAudioHardwareServiceDeviceProperty_VirtualMainVolume,
        scope,
        kAudioObjectPropertyElementMain,
    };
    if (AudioObjectHasProperty(dev, &vaddr)) {
        if (AudioObjectGetPropertyData(dev, &vaddr, 0, NULL, &size, &scalar) == noErr) {
            return scalar;
        }
    }
    for (UInt32 ch = 0; ch <= 1; ch++) {
        AudioObjectPropertyAddress caddr = {
            kAudioDevicePropertyVolumeScalar,
            scope,
            ch,
        };
        if (AudioObjectHasProperty(dev, &caddr)) {
            if (AudioObjectGetPropertyData(dev, &caddr, 0, NULL, &size, &scalar) == noErr) {
                return scalar;
            }
        }
    }
    return 1.0f;
}

static bool set_device_mute(AudioDeviceID dev, AudioObjectPropertyScope scope, bool muted) {
    if (dev == kAudioObjectUnknown) return false;
    UInt32 val = muted ? 1 : 0;
    AudioObjectPropertyAddress addr = {
        kAudioDevicePropertyMute,
        scope,
        kAudioObjectPropertyElementMain,
    };
    if (AudioObjectHasProperty(dev, &addr)) {
        Boolean settable = false;
        if (AudioObjectIsPropertySettable(dev, &addr, &settable) == noErr && settable) {
            return AudioObjectSetPropertyData(dev, &addr, 0, NULL, sizeof(val), &val) == noErr;
        }
    }
    return false;
}

static bool get_device_mute(AudioDeviceID dev, AudioObjectPropertyScope scope) {
    if (dev == kAudioObjectUnknown) return false;
    UInt32 val = 0;
    UInt32 size = sizeof(val);
    AudioObjectPropertyAddress addr = {
        kAudioDevicePropertyMute,
        scope,
        kAudioObjectPropertyElementMain,
    };
    if (AudioObjectHasProperty(dev, &addr)) {
        if (AudioObjectGetPropertyData(dev, &addr, 0, NULL, &size, &val) == noErr) {
            return val != 0;
        }
    }
    return false;
}

static AudioDeviceID find_device_by_name(const char *target_name, AudioObjectPropertyScope *out_scope) {
    if (!target_name || target_name[0] == '\0') return kAudioObjectUnknown;

    AudioObjectPropertyAddress listAddr = {
        kAudioHardwarePropertyDevices,
        kAudioObjectPropertyScopeGlobal,
        kAudioObjectPropertyElementMain,
    };
    UInt32 dataSize = 0;
    if (AudioObjectGetPropertyDataSize(kAudioObjectSystemObject, &listAddr, 0, NULL, &dataSize) != noErr || dataSize == 0) {
        return kAudioObjectUnknown;
    }

    UInt32 count = dataSize / sizeof(AudioDeviceID);
    AudioDeviceID *devs = (AudioDeviceID *)malloc(dataSize);
    if (!devs) return kAudioObjectUnknown;

    AudioDeviceID found = kAudioObjectUnknown;
    if (AudioObjectGetPropertyData(kAudioObjectSystemObject, &listAddr, 0, NULL, &dataSize, devs) == noErr) {
        @autoreleasepool {
            NSString *needle = [[NSString stringWithUTF8String:target_name] lowercaseString];
            for (UInt32 i = 0; i < count; i++) {
                CFStringRef cfName = NULL;
                UInt32 nameSize = sizeof(cfName);
                AudioObjectPropertyAddress nameAddr = {
                    kAudioObjectPropertyName,
                    kAudioObjectPropertyScopeGlobal,
                    kAudioObjectPropertyElementMain,
                };
                if (AudioObjectGetPropertyData(devs[i], &nameAddr, 0, NULL, &nameSize, &cfName) == noErr && cfName) {
                    NSString *name = (__bridge_transfer NSString *)cfName;
                    if ([[name lowercaseString] isEqualToString:needle]) {
                        found = devs[i];
                        // Detect whether this device has output or input streams
                        UInt32 outStreamSize = 0;
                        AudioObjectPropertyAddress outStreamAddr = {
                            kAudioDevicePropertyStreams,
                            kAudioDevicePropertyScopeOutput,
                            kAudioObjectPropertyElementMain,
                        };
                        if (AudioObjectGetPropertyDataSize(found, &outStreamAddr, 0, NULL, &outStreamSize) == noErr && outStreamSize > 0) {
                            *out_scope = kAudioDevicePropertyScopeOutput;
                        } else {
                            *out_scope = kAudioDevicePropertyScopeInput;
                        }
                        break;
                    }
                }
            }
        }
    }
    free(devs);
    return found;
}

// ===================== COREAUDIO PROCESS TAP POOL (macOS 14.2+) =====================
#define MAX_APP_TAPS 32

typedef struct {
    bool in_use;
    pid_t pid;
    AudioObjectID process_obj_id;
    AudioObjectID tap_id;
    AudioDeviceID agg_device_id;
    AudioDeviceIOProcID io_proc_id;
    _Atomic uint32_t gain_bits;
    _Atomic bool muted;
    _Atomic uint32_t peak_bits;
} AppTapSlot;

static AppTapSlot g_taps[MAX_APP_TAPS];
static dispatch_queue_t g_tap_mgr_queue = NULL;

static void ensure_tap_queue(void) {
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        g_tap_mgr_queue = dispatch_queue_create("io.ctrldeck.macos.tapmgr", DISPATCH_QUEUE_SERIAL);
        memset(g_taps, 0, sizeof(g_taps));
    });
}

// Real-time CoreAudio callback — strictly lock-free, zero allocations, ~nanosecond gain read.
static OSStatus tap_io_proc(
    AudioDeviceID inDevice,
    const AudioTimeStamp *inNow,
    const AudioBufferList *inInputData,
    const AudioTimeStamp *inInputTime,
    AudioBufferList *outOutputData,
    const AudioTimeStamp *inOutputTime,
    void *inClientData
) {
    (void)inDevice;
    (void)inNow;
    (void)inInputTime;
    (void)inOutputTime;

    AppTapSlot *slot = (AppTapSlot *)inClientData;
    if (!slot || !inInputData || !outOutputData) return noErr;

    bool is_muted = atomic_load_explicit(&slot->muted, memory_order_relaxed);
    float gain = is_muted ? 0.0f : u32_to_f32(atomic_load_explicit(&slot->gain_bits, memory_order_relaxed));

    float max_peak = 0.0f;
    UInt32 numBufs = inInputData->mNumberBuffers < outOutputData->mNumberBuffers
                         ? inInputData->mNumberBuffers
                         : outOutputData->mNumberBuffers;

    for (UInt32 b = 0; b < numBufs; b++) {
        const AudioBuffer *inBuf = &inInputData->mBuffers[b];
        AudioBuffer *outBuf = &outOutputData->mBuffers[b];
        if (!inBuf->mData || !outBuf->mData) continue;

        UInt32 bytes = inBuf->mDataByteSize < outBuf->mDataByteSize
                           ? inBuf->mDataByteSize
                           : outBuf->mDataByteSize;
        UInt32 sampleCount = bytes / sizeof(Float32);
        const Float32 *src = (const Float32 *)inBuf->mData;
        Float32 *dst = (Float32 *)outBuf->mData;

        for (UInt32 i = 0; i < sampleCount; i++) {
            Float32 s = src[i] * gain;
            dst[i] = s;
            float a = fabsf(s);
            if (a > max_peak) max_peak = a;
        }
    }

    if (max_peak > 1.0f) max_peak = 1.0f;
    atomic_store_explicit(&slot->peak_bits, f32_to_u32(max_peak), memory_order_relaxed);
    return noErr;
}

static void destroy_tap_slot(AppTapSlot *slot) {
    if (!slot || !slot->in_use) return;
#if CTRLDECK_HAS_PROCESS_TAP
    if (@available(macOS 14.2, *)) {
        if (slot->agg_device_id != kAudioObjectUnknown && slot->io_proc_id != NULL) {
            AudioDeviceStop(slot->agg_device_id, slot->io_proc_id);
            AudioDeviceDestroyIOProcID(slot->agg_device_id, slot->io_proc_id);
        }
        if (slot->agg_device_id != kAudioObjectUnknown) {
            AudioHardwareDestroyAggregateDevice(slot->agg_device_id);
        }
        if (slot->tap_id != kAudioObjectUnknown) {
            AudioHardwareDestroyProcessTap(slot->tap_id);
        }
    }
#endif
    memset(slot, 0, sizeof(*slot));
}

static bool create_tap_for_slot(AppTapSlot *slot, pid_t pid, AudioObjectID procObjId, float gain, bool muted) {
#if CTRLDECK_HAS_PROCESS_TAP
    if (@available(macOS 14.2, *)) {
        @autoreleasepool {
            AudioDeviceID outDev = get_default_device(kAudioHardwarePropertyDefaultOutputDevice);
            if (outDev == kAudioObjectUnknown) return false;

            CFStringRef outUIDRef = NULL;
            UInt32 uidSize = sizeof(outUIDRef);
            AudioObjectPropertyAddress uidAddr = {
                kAudioDevicePropertyDeviceUID,
                kAudioObjectPropertyScopeGlobal,
                kAudioObjectPropertyElementMain,
            };
            if (AudioObjectGetPropertyData(outDev, &uidAddr, 0, NULL, &uidSize, &outUIDRef) != noErr || !outUIDRef) {
                return false;
            }
            NSString *outUID = (__bridge_transfer NSString *)outUIDRef;

            CATapDescription *desc = [[CATapDescription alloc] initStereoMixdownOfProcesses:@[@(procObjId)]];
            desc.name = [NSString stringWithFormat:@"CTRLdeck-Tap-%d", pid];
            desc.privateTap = YES;
            desc.muteBehavior = CATapMutedWhenTapped;

            AudioObjectID tapID = kAudioObjectUnknown;
            if (AudioHardwareCreateProcessTap(desc, &tapID) != noErr || tapID == kAudioObjectUnknown) {
                return false;
            }

            CFStringRef tapUIDRef = NULL;
            UInt32 tapUidSize = sizeof(tapUIDRef);
            AudioObjectPropertyAddress tapUidAddr = {
                kAudioTapPropertyUID,
                kAudioObjectPropertyScopeGlobal,
                kAudioObjectPropertyElementMain,
            };
            if (AudioObjectGetPropertyData(tapID, &tapUidAddr, 0, NULL, &tapUidSize, &tapUIDRef) != noErr || !tapUIDRef) {
                AudioHardwareDestroyProcessTap(tapID);
                return false;
            }
            NSString *tapUID = (__bridge_transfer NSString *)tapUIDRef;

            NSString *aggUID = [NSString stringWithFormat:@"io.ctrldeck.agg.%d.%@", pid, [[NSUUID UUID] UUIDString]];
            NSDictionary *aggDesc = @{
                @kAudioAggregateDeviceNameKey: [NSString stringWithFormat:@"CTRLdeck-%d", pid],
                @kAudioAggregateDeviceUIDKey: aggUID,
                @kAudioAggregateDeviceMainSubDeviceKey: outUID,
                @kAudioAggregateDeviceIsPrivateKey: @YES,
                @kAudioAggregateDeviceIsStackedKey: @NO,
                @kAudioAggregateDeviceTapAutoStartKey: @YES,
                @kAudioAggregateDeviceSubDeviceListKey: @[
                    @{ @kAudioSubDeviceUIDKey: outUID }
                ],
                @kAudioAggregateDeviceTapListKey: @[
                    @{
                        @kAudioSubTapUIDKey: tapUID,
                        @kAudioSubTapDriftCompensationKey: @YES,
                    }
                ],
            };

            AudioDeviceID aggID = kAudioObjectUnknown;
            if (AudioHardwareCreateAggregateDevice((__bridge CFDictionaryRef)aggDesc, &aggID) != noErr || aggID == kAudioObjectUnknown) {
                AudioHardwareDestroyProcessTap(tapID);
                return false;
            }

            slot->in_use = true;
            slot->pid = pid;
            slot->process_obj_id = procObjId;
            slot->tap_id = tapID;
            slot->agg_device_id = aggID;
            slot->io_proc_id = NULL;
            atomic_store_explicit(&slot->gain_bits, f32_to_u32(gain), memory_order_relaxed);
            atomic_store_explicit(&slot->muted, muted, memory_order_relaxed);
            atomic_store_explicit(&slot->peak_bits, 0, memory_order_relaxed);

            AudioDeviceIOProcID procID = NULL;
            if (AudioDeviceCreateIOProcID(aggID, tap_io_proc, slot, &procID) != noErr || !procID) {
                destroy_tap_slot(slot);
                return false;
            }
            slot->io_proc_id = procID;

            if (AudioDeviceStart(aggID, procID) != noErr) {
                destroy_tap_slot(slot);
                return false;
            }
            return true;
        }
    }
#endif
    (void)slot; (void)pid; (void)procObjId; (void)gain; (void)muted;
    return false;
}

// ===================== PUBLIC C FFI CALLED BY RUST =====================

bool ctrldeck_macos_set_master_volume(float vol) {
    AudioDeviceID dev = get_default_device(kAudioHardwarePropertyDefaultOutputDevice);
    return set_device_scalar_volume(dev, kAudioDevicePropertyScopeOutput, vol);
}

float ctrldeck_macos_get_master_volume(void) {
    AudioDeviceID dev = get_default_device(kAudioHardwarePropertyDefaultOutputDevice);
    return get_device_scalar_volume(dev, kAudioDevicePropertyScopeOutput);
}

bool ctrldeck_macos_set_master_mute(bool muted) {
    AudioDeviceID dev = get_default_device(kAudioHardwarePropertyDefaultOutputDevice);
    return set_device_mute(dev, kAudioDevicePropertyScopeOutput, muted);
}

bool ctrldeck_macos_get_master_mute(void) {
    AudioDeviceID dev = get_default_device(kAudioHardwarePropertyDefaultOutputDevice);
    return get_device_mute(dev, kAudioDevicePropertyScopeOutput);
}

bool ctrldeck_macos_set_mic_volume(float vol) {
    AudioDeviceID dev = get_default_device(kAudioHardwarePropertyDefaultInputDevice);
    return set_device_scalar_volume(dev, kAudioDevicePropertyScopeInput, vol);
}

bool ctrldeck_macos_set_mic_mute(bool muted) {
    AudioDeviceID dev = get_default_device(kAudioHardwarePropertyDefaultInputDevice);
    return set_device_mute(dev, kAudioDevicePropertyScopeInput, muted);
}

bool ctrldeck_macos_get_mic_mute(void) {
    AudioDeviceID dev = get_default_device(kAudioHardwarePropertyDefaultInputDevice);
    return get_device_mute(dev, kAudioDevicePropertyScopeInput);
}

bool ctrldeck_macos_set_named_device_volume(const char *name, float vol) {
    AudioObjectPropertyScope scope = kAudioDevicePropertyScopeOutput;
    AudioDeviceID dev = find_device_by_name(name, &scope);
    return set_device_scalar_volume(dev, scope, vol);
}

bool ctrldeck_macos_set_named_device_mute(const char *name, bool muted) {
    AudioObjectPropertyScope scope = kAudioDevicePropertyScopeOutput;
    AudioDeviceID dev = find_device_by_name(name, &scope);
    return set_device_mute(dev, scope, muted);
}

int32_t ctrldeck_macos_frontmost_pid(void) {
    @autoreleasepool {
        NSRunningApplication *app = [[NSWorkspace sharedWorkspace] frontmostApplication];
        return app ? (int32_t)app.processIdentifier : 0;
    }
}

void ctrldeck_macos_set_process_gain(int32_t pid, uint32_t process_obj_id, float gain, bool muted) {
    ensure_tap_queue();
    float clamped = gain < 0.0f ? 0.0f : (gain > 1.0f ? 1.0f : gain);

    // Ultra-fast hot path: if this PID already has a live tap, update atomics directly!
    for (int i = 0; i < MAX_APP_TAPS; i++) {
        if (g_taps[i].in_use && g_taps[i].pid == pid) {
            atomic_store_explicit(&g_taps[i].gain_bits, f32_to_u32(clamped), memory_order_relaxed);
            atomic_store_explicit(&g_taps[i].muted, muted, memory_order_relaxed);
            return;
        }
    }

    // Don't spin up a tap for an untouched 100% unmuted app
    if (!muted && clamped >= 0.995f) return;

    // Lazily create a CoreAudio Process Tap off the HID hot thread
    dispatch_async(g_tap_mgr_queue, ^{
        for (int i = 0; i < MAX_APP_TAPS; i++) {
            if (g_taps[i].in_use && g_taps[i].pid == pid) {
                atomic_store_explicit(&g_taps[i].gain_bits, f32_to_u32(clamped), memory_order_relaxed);
                atomic_store_explicit(&g_taps[i].muted, muted, memory_order_relaxed);
                return;
            }
        }
        // Reclaim dead PIDs first
        int free_idx = -1;
        for (int i = 0; i < MAX_APP_TAPS; i++) {
            if (g_taps[i].in_use && kill(g_taps[i].pid, 0) != 0) {
                destroy_tap_slot(&g_taps[i]);
            }
            if (!g_taps[i].in_use && free_idx < 0) {
                free_idx = i;
            }
        }
        if (free_idx >= 0) {
            create_tap_for_slot(&g_taps[free_idx], (pid_t)pid, (AudioObjectID)process_obj_id, clamped, muted);
        }
    });
}

float ctrldeck_macos_get_process_peak(int32_t pid) {
    for (int i = 0; i < MAX_APP_TAPS; i++) {
        if (g_taps[i].in_use && g_taps[i].pid == pid) {
            return u32_to_f32(atomic_load_explicit(&g_taps[i].peak_bits, memory_order_relaxed));
        }
    }
    return 0.0f;
}

void ctrldeck_macos_cleanup_dead_taps(void) {
    ensure_tap_queue();
    dispatch_async(g_tap_mgr_queue, ^{
        for (int i = 0; i < MAX_APP_TAPS; i++) {
            if (g_taps[i].in_use && kill(g_taps[i].pid, 0) != 0) {
                destroy_tap_slot(&g_taps[i]);
            }
        }
    });
}

uint32_t ctrldeck_macos_list_audio_processes(MacAudioProcessEntry *out_buf, uint32_t max_entries) {
    if (!out_buf || max_entries == 0) return 0;
#if CTRLDECK_HAS_PROCESS_TAP
    if (@available(macOS 14.2, *)) {
        AudioObjectPropertyAddress listAddr = {
            kAudioHardwarePropertyProcessObjectList,
            kAudioObjectPropertyScopeGlobal,
            kAudioObjectPropertyElementMain,
        };
        UInt32 dataSize = 0;
        if (AudioObjectGetPropertyDataSize(kAudioObjectSystemObject, &listAddr, 0, NULL, &dataSize) != noErr || dataSize == 0) {
            return 0;
        }
        UInt32 objCount = dataSize / sizeof(AudioObjectID);
        AudioObjectID *objs = (AudioObjectID *)malloc(dataSize);
        if (!objs) return 0;

        uint32_t written = 0;
        if (AudioObjectGetPropertyData(kAudioObjectSystemObject, &listAddr, 0, NULL, &dataSize, objs) == noErr) {
            @autoreleasepool {
                pid_t selfPid = getpid();
                for (UInt32 i = 0; i < objCount && written < max_entries; i++) {
                    AudioObjectID obj = objs[i];

                    pid_t pid = 0;
                    UInt32 pidSize = sizeof(pid);
                    AudioObjectPropertyAddress pidAddr = {
                        kAudioProcessPropertyPID,
                        kAudioObjectPropertyScopeGlobal,
                        kAudioObjectPropertyElementMain,
                    };
                    if (AudioObjectGetPropertyData(obj, &pidAddr, 0, NULL, &pidSize, &pid) != noErr || pid <= 0 || pid == selfPid) {
                        continue;
                    }

                    UInt32 runningOut = 0;
                    UInt32 runSize = sizeof(runningOut);
                    AudioObjectPropertyAddress runAddr = {
                        kAudioProcessPropertyIsRunningOutput,
                        kAudioObjectPropertyScopeGlobal,
                        kAudioObjectPropertyElementMain,
                    };
                    (void)AudioObjectGetPropertyData(obj, &runAddr, 0, NULL, &runSize, &runningOut);

                    NSString *bundleStr = @"";
                    CFStringRef cfBundle = NULL;
                    UInt32 bSize = sizeof(cfBundle);
                    AudioObjectPropertyAddress bAddr = {
                        kAudioProcessPropertyBundleID,
                        kAudioObjectPropertyScopeGlobal,
                        kAudioObjectPropertyElementMain,
                    };
                    if (AudioObjectGetPropertyData(obj, &bAddr, 0, NULL, &bSize, &cfBundle) == noErr && cfBundle) {
                        bundleStr = (__bridge_transfer NSString *)cfBundle;
                    }

                    NSRunningApplication *app = [NSRunningApplication runningApplicationWithProcessIdentifier:pid];
                    NSString *display = app.localizedName;
                    char procBuf[128] = {0};
                    proc_name(pid, procBuf, sizeof(procBuf));
                    if (!display || display.length == 0) {
                        display = procBuf[0] ? [NSString stringWithUTF8String:procBuf] : bundleStr;
                    }
                    if (!display || display.length == 0) continue;

                    MacAudioProcessEntry *e = &out_buf[written++];
                    memset(e, 0, sizeof(*e));
                    e->pid = (int32_t)pid;
                    e->object_id = (uint32_t)obj;
                    e->active = runningOut ? 1 : 0;
                    e->peak = ctrldeck_macos_get_process_peak((int32_t)pid);
                    strlcpy(e->process_name, procBuf[0] ? procBuf : display.UTF8String, sizeof(e->process_name));
                    strlcpy(e->display_name, display.UTF8String, sizeof(e->display_name));
                    strlcpy(e->bundle_id, bundleStr.UTF8String, sizeof(e->bundle_id));
                }
            }
        }
        free(objs);
        return written;
    }
#endif
    return 0;
}
