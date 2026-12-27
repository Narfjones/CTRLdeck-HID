import { DEVICE_MODEL_SPECS, type DeviceModel } from "./types";

const MODEL_MACRO: Record<DeviceModel, string> = {
  "2x4": "MODEL_2X4",
  "4x6": "MODEL_4X6",
  "4x12": "MODEL_4X12",
  "6x12": "MODEL_6X12",
};

export function generateProMicroSketch(
  model: DeviceModel,
  useHardwareIdPins: boolean
): string {
  const spec = DEVICE_MODEL_SPECS[model];
  const macro = MODEL_MACRO[model];
  const rows = model === "2x4" ? 2 : 3;
  const cols = spec.buttons <= 6 ? 2 : 4;

  return `/*
 * CTRLdeck Pro Micro (ATmega32U4) — Ultra-Low-Latency Raw HID Firmware (Protocol v2)
 * Generated for: CTRLdeck ${model} (${spec.sliders} Sliders, ${spec.buttons} Macro Keys)
 * Pinout matches existing CTRLDeck-6x4 & CTRLDeck-12x4 soldered boards 100%!
 *   Sliders : A0, A1, A2, A3, A9 (D9), A10 (D10)
 *   Matrix  : Rows = D6, D7, D8 | Cols = D2, D3, D4, D5
 * Required Library: HID-Project by NicoHood (Arduino Library Manager)
 */

#include <HID-Project.h>

#define MODEL_2X4  1
#define MODEL_4X6  2
#define MODEL_4X12 3
#define MODEL_6X12 4

#define DEVICE_MODEL         ${macro}
#define USE_HARDWARE_ID_PINS ${useHardwareIdPins ? 1 : 0}   // 1 = read D14/D15 solder jumpers for universal auto-ID

const uint8_t ID_PIN_0 = 14;
const uint8_t ID_PIN_1 = 15;

// Real CTRLdeck soldered pinout (A9 = D9, A10 = D10 for 6-slider expansion)
const uint8_t SLIDER_PINS[6] = { A0, A1, A2, A3, A9, A10 };
const uint8_t ROW_PINS[3]    = { 6, 7, 8 };       // CTRLDeck-6x2 legacy: { 10, 9, 8 }
const uint8_t COL_PINS[4]    = { 2, 3, 4, 5 };

// 1 = COL2ROW (matches Arduino Keypad library & CTRLDeck diodes), 0 = ROW2COL
#define MATRIX_DIODE_COL2ROW 1

const uint16_t ADC_CHANGE_THRESHOLD  = 2;
const uint32_t MIN_TX_INTERVAL_US    = 1000; // 1000 Hz USB HID interrupt ceiling
const uint32_t HEARTBEAT_INTERVAL_MS = 500;
const uint8_t  DEBOUNCE_MS           = 4;

uint8_t  activeSliderCount = ${spec.sliders};
uint8_t  activeButtonCount = ${spec.buttons};
uint8_t  activeRows = ${rows}, activeCols = ${cols};
uint8_t  hwFlags = 0;
uint8_t  rawHidRxBuf[64], rawHidTxBuf[64];
uint16_t sliderEma16[6] = { 0 };
uint16_t lastSentAdc[6] = { 0xFFFF, 0xFFFF, 0xFFFF, 0xFFFF, 0xFFFF, 0xFFFF };
uint16_t stableButtonMask = 0;
uint32_t lastDebounceMs[12] = { 0 };
uint16_t seqCounter = 0;
uint32_t lastTxUs = 0, lastHeartbeatMs = 0;

static inline uint16_t adc10ToU16(uint16_t v) { return (v << 6) | (v >> 4); }

static inline uint16_t readSliderFast(uint8_t pin) {
  (void)analogRead(pin);
  return (analogRead(pin) + analogRead(pin) + analogRead(pin) + analogRead(pin)) >> 2;
}

static void resolveHardwareModel() {
  uint8_t m = DEVICE_MODEL;
#if USE_HARDWARE_ID_PINS
  pinMode(ID_PIN_0, INPUT_PULLUP);
  pinMode(ID_PIN_1, INPUT_PULLUP);
  delayMicroseconds(50);
  m = (((digitalRead(ID_PIN_1) == LOW) << 1) | (digitalRead(ID_PIN_0) == LOW)) + 1;
  hwFlags |= 0x04;
#endif
  if (m == MODEL_2X4)       { activeSliderCount = 2; activeButtonCount = 4;  activeRows = 2; activeCols = 2; }
  else if (m == MODEL_4X6)  { activeSliderCount = 4; activeButtonCount = 6;  activeRows = 3; activeCols = 2; }
  else if (m == MODEL_6X12) { activeSliderCount = 6; activeButtonCount = 12; activeRows = 3; activeCols = 4; }
  else                      { activeSliderCount = 4; activeButtonCount = 12; activeRows = 3; activeCols = 4; }
}

static inline uint16_t scanButtonsRaw() {
  uint16_t mask = 0;
#if MATRIX_DIODE_COL2ROW
  for (uint8_t c = 0; c < activeCols; c++) {
    pinMode(COL_PINS[c], OUTPUT);
    digitalWrite(COL_PINS[c], LOW);
    delayMicroseconds(10);
    for (uint8_t r = 0; r < activeRows; r++) {
      uint8_t idx = (uint8_t)(r * activeCols + c);
      if (idx < activeButtonCount && digitalRead(ROW_PINS[r]) == LOW) mask |= (1U << idx);
    }
    digitalWrite(COL_PINS[c], HIGH);
    pinMode(COL_PINS[c], INPUT);
  }
#else
  for (uint8_t r = 0; r < activeRows; r++) {
    pinMode(ROW_PINS[r], OUTPUT);
    digitalWrite(ROW_PINS[r], LOW);
    delayMicroseconds(10);
    for (uint8_t c = 0; c < activeCols; c++) {
      uint8_t idx = (uint8_t)(r * activeCols + c);
      if (idx < activeButtonCount && digitalRead(COL_PINS[c]) == LOW) mask |= (1U << idx);
    }
    digitalWrite(ROW_PINS[r], HIGH);
    pinMode(ROW_PINS[r], INPUT);
  }
#endif
  return mask;
}

static void transmitReport(bool isHeartbeat) {
  memset(rawHidTxBuf, 0, sizeof(rawHidTxBuf));
  rawHidTxBuf[0] = 'P'; rawHidTxBuf[1] = 'D'; rawHidTxBuf[2] = 2;
  rawHidTxBuf[3] = hwFlags | (isHeartbeat ? 0x01 : 0x00);
  rawHidTxBuf[4] = activeSliderCount;
  rawHidTxBuf[5] = activeButtonCount;
  rawHidTxBuf[6] = (uint8_t)(stableButtonMask & 0xFF);
  rawHidTxBuf[7] = (uint8_t)((stableButtonMask >> 8) & 0xFF);
  for (uint8_t i = 0; i < 6; i++) {
    uint16_t v = (i < activeSliderCount) ? adc10ToU16(lastSentAdc[i]) : 0;
    rawHidTxBuf[8 + i * 2] = (uint8_t)(v & 0xFF);
    rawHidTxBuf[9 + i * 2] = (uint8_t)((v >> 8) & 0xFF);
  }
  seqCounter++;
  rawHidTxBuf[20] = (uint8_t)(seqCounter & 0xFF);
  rawHidTxBuf[21] = (uint8_t)((seqCounter >> 8) & 0xFF);
  RawHID.write(rawHidTxBuf, sizeof(rawHidTxBuf));
  lastTxUs = micros(); lastHeartbeatMs = millis();
}

void setup() {
  ADCSRA = (ADCSRA & 0xF8) | 0x05; // Fast ADC Prescaler 32 (~26 us/read)
  resolveHardwareModel();
#if MATRIX_DIODE_COL2ROW
  for (uint8_t r = 0; r < activeRows; r++) pinMode(ROW_PINS[r], INPUT_PULLUP);
  for (uint8_t c = 0; c < activeCols; c++) pinMode(COL_PINS[c], INPUT);
#else
  for (uint8_t r = 0; r < activeRows; r++) pinMode(ROW_PINS[r], INPUT);
  for (uint8_t c = 0; c < activeCols; c++) pinMode(COL_PINS[c], INPUT_PULLUP);
#endif
  for (uint8_t i = 0; i < activeSliderCount; i++) {
    pinMode(SLIDER_PINS[i], INPUT);
    uint16_t init = readSliderFast(SLIDER_PINS[i]);
    sliderEma16[i] = init << 4; lastSentAdc[i] = init;
  }
  RawHID.begin(rawHidRxBuf, sizeof(rawHidRxBuf));
  delay(20);
  transmitReport(true);
}

void loop() {
  bool dirty = false;
  uint32_t nowMs = millis();
  for (uint8_t i = 0; i < activeSliderCount; i++) {
    uint16_t s = readSliderFast(SLIDER_PINS[i]);
    sliderEma16[i] = (sliderEma16[i] + (s << 4)) >> 1;
    uint16_t f = (sliderEma16[i] + 8) >> 4;
    if (s <= 2) f = 0; else if (s >= 1021) f = 1023;
    int16_t d = (int16_t)f - (int16_t)lastSentAdc[i];
    if (d < 0) d = -d;
    if ((f == 0 && lastSentAdc[i] != 0) || (f == 1023 && lastSentAdc[i] != 1023) || (uint16_t)d >= ADC_CHANGE_THRESHOLD) {
      lastSentAdc[i] = f; dirty = true;
    }
  }
  uint16_t rawMask = scanButtonsRaw();
  for (uint8_t b = 0; b < activeButtonCount; b++) {
    uint16_t bit = (1U << b);
    if (((rawMask & bit) != 0) != ((stableButtonMask & bit) != 0) && (nowMs - lastDebounceMs[b]) >= DEBOUNCE_MS) {
      if (rawMask & bit) stableButtonMask |= bit; else stableButtonMask &= ~bit;
      lastDebounceMs[b] = nowMs; dirty = true;
    }
  }
  if (dirty && (micros() - lastTxUs) >= MIN_TX_INTERVAL_US) transmitReport(false);
  else if ((nowMs - lastHeartbeatMs) >= HEARTBEAT_INTERVAL_MS) transmitReport(true);
  if (RawHID.available() > 0) RawHID.enable();
}
`;
}
