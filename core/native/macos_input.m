// Native macOS CoreGraphics + AppKit input injection bridge for CTRLdeck macros.
// Compiled exclusively on macOS targets via `core/build.rs` with ARC (`-fobjc-arc`).
//
// Requires macOS Accessibility permission once (System Settings -> Privacy & Security -> Accessibility).

#import <AppKit/AppKit.h>
#import <CoreGraphics/CoreGraphics.h>
#import <Foundation/Foundation.h>
#include <stddef.h>
#include <stdint.h>

void ctrldeck_macos_send_key_combo(const uint16_t *keycodes, size_t count, uint64_t flags) {
    if (!keycodes || count == 0) return;

    CGEventSourceRef src = CGEventSourceCreate(kCGEventSourceStateHIDSystemState);
    CGEventFlags cgFlags = (CGEventFlags)flags;

    for (size_t i = 0; i < count; i++) {
        CGEventRef down = CGEventCreateKeyboardEvent(src, (CGKeyCode)keycodes[i], true);
        if (down) {
            CGEventSetFlags(down, cgFlags);
            CGEventPost(kCGHIDEventTap, down);
            CFRelease(down);
        }
    }

    for (size_t i = count; i > 0; i--) {
        CGEventRef up = CGEventCreateKeyboardEvent(src, (CGKeyCode)keycodes[i - 1], false);
        if (up) {
            CGEventSetFlags(up, cgFlags);
            CGEventPost(kCGHIDEventTap, up);
            CFRelease(up);
        }
    }

    if (src) CFRelease(src);
}

void ctrldeck_macos_send_unicode_text(const uint16_t *utf16, size_t len) {
    if (!utf16 || len == 0) return;

    CGEventSourceRef src = CGEventSourceCreate(kCGEventSourceStateHIDSystemState);
    // macOS CGEventKeyboardSetUnicodeString supports up to 20 UTF-16 code units per event
    const size_t chunkMax = 16;
    size_t offset = 0;

    while (offset < len) {
        size_t chunk = (len - offset > chunkMax) ? chunkMax : (len - offset);
        CGEventRef down = CGEventCreateKeyboardEvent(src, 0, true);
        CGEventRef up = CGEventCreateKeyboardEvent(src, 0, false);
        if (down) {
            CGEventKeyboardSetUnicodeString(down, (UniCharCount)chunk, (const UniChar *)(utf16 + offset));
            CGEventPost(kCGHIDEventTap, down);
            CFRelease(down);
        }
        if (up) {
            CGEventKeyboardSetUnicodeString(up, (UniCharCount)chunk, (const UniChar *)(utf16 + offset));
            CGEventPost(kCGHIDEventTap, up);
            CFRelease(up);
        }
        offset += chunk;
    }

    if (src) CFRelease(src);
}

// Sends macOS hardware media keys (Play/Pause = 16, Next = 17, Prev = 18, VolUp = 0, VolDown = 1, Mute = 7)
void ctrldeck_macos_send_media_key(int32_t nx_key_type) {
    @autoreleasepool {
        NSInteger downData1 = ((NSInteger)nx_key_type << 16) | (0x0A << 8);
        NSEvent *downEv = [NSEvent otherEventWithType:NSEventTypeSystemDefined
                                             location:NSZeroPoint
                                        modifierFlags:0x0A00
                                            timestamp:0
                                         windowNumber:0
                                              context:nil
                                              subtype:8
                                                data1:downData1
                                                data2:-1];
        if (downEv && downEv.CGEvent) {
            CGEventPost(kCGHIDEventTap, downEv.CGEvent);
        }

        NSInteger upData1 = ((NSInteger)nx_key_type << 16) | (0x0B << 8);
        NSEvent *upEv = [NSEvent otherEventWithType:NSEventTypeSystemDefined
                                           location:NSZeroPoint
                                      modifierFlags:0x0B00
                                          timestamp:0
                                       windowNumber:0
                                            context:nil
                                            subtype:8
                                              data1:upData1
                                              data2:-1];
        if (upEv && upEv.CGEvent) {
            CGEventPost(kCGHIDEventTap, upEv.CGEvent);
        }
    }
}
