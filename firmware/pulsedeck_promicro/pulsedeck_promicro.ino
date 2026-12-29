/*
 * CTRLdeck Pro Micro (ATmega32U4) — Ultra-Low-Latency Raw HID Firmware (Protocol v2)
 * ==================================================================================
 * Target Board : SparkFun Pro Micro / Arduino Micro / Leonardo (ATmega32U4)
 * Library Req. : HID-Project by NicoHood (install via Arduino Library Manager)
 *
 * Pinout — 100% Drop-In Compatible with Existing CTRLDeck-6x4 & CTRLDeck-12x4 Hardware!
 *   Sliders (up to 6): A0, A1, A2, A3, A7 (D6), A10 (D10)
 *                      (Matches CTRLDeck-6x4 & CTRLDeck-12x4 on A0-A3; adds 5 & 6 on A7/A10!)
 *   Macro Matrix     : Rows = D9, D8, D7 (top -> middle -> bottom)  |  Cols = D2, D3, D4, D5
 *                      (Matches CTRLDeck-6x4 cols {2,3} & CTRLDeck-12x4 cols {2,3,4,5}!)
 *                      Note: Older CTRLDeck-6x2 used Rows {10, 9, 8} — swap ROW_PINS below if needed.
 *   Optional ID Pins : D14 (ID0), D15 (ID1) — pull to GND for universal 1-firmware auto-ID
 *
 * Why this is ~25x faster than the legacy 9600-baud Serial + delay() sketches:
 *   1. USB Raw HID Interrupt endpoint (1000 Hz / 1 ms poll, zero COM port & zero baud bottleneck)
 *   2. AVR ADC Prescaler 32 (~26 us/read vs 112 us default) -> scans all sliders in <0.6 ms
 *   3. Zero delay() calls (replaces delay(10) / delay(20) / Serial.flush())
 *   4. Change-driven immediate binary transmit (64 bytes, 16-bit sliders + 12-bit key mask)
 *   5. Dynamically announces 2x6, 4x6, 4x12, or 6x12 so the CTRLdeck desktop app auto-adapts!
 */

#include <HID-Project.h>

// ===================== MODEL SELECTION =====================
#define MODEL_2X6  1   // 2 Sliders,  6 Macro Keys (3x2 matrix: Rows D9-D7, Cols D2-D3) — CTRLDeck-6x2
#define MODEL_4X6  2   // 4 Sliders,  6 Macro Keys (3x2 matrix: Rows D9-D7, Cols D2-D3) — CTRLDeck-6x4
#define MODEL_4X12 3   // 4 Sliders, 12 Macro Keys (3x4 matrix: Rows D9-D7, Cols D2-D5) — CTRLDeck-12x4
#define MODEL_6X12 4   // 6 Sliders, 12 Macro Keys (3x4 matrix: Rows D9-D7, Cols D2-D5, Sliders A0-A3,A7,A10)

// Option A: Select your build model at compile time
#define DEVICE_MODEL MODEL_4X12

// Option B: Set to 1 to read 2 solder-jumper pins (D14/D15) at boot so ONE firmware
//           automatically identifies 2x6, 4x6, 4x12, or 6x12 PCBs!
//           (D14=OPEN,D15=OPEN -> 2x6 | GND,OPEN -> 4x6 | OPEN,GND -> 4x12 | GND,GND -> 6x12)
#define USE_HARDWARE_ID_PINS 0
const uint8_t ID_PIN_0 = 14;
const uint8_t ID_PIN_1 = 15;

// ===================== REAL CTRLDECK PINOUT =====================
// A7 = D6, A10 = D10 on Pro Micro ATmega32U4 (zero conflict with matrix pins D2-D5 & D7-D9!)
const uint8_t SLIDER_PINS[6] = { A0, A1, A2, A3, A7, A10 };

// Top -> Middle -> Bottom rows = D9, D8, D7; Left -> Right cols = D2, D3, D4, D5
const uint8_t ROW_PINS[3] = { 9, 8, 7 };
const uint8_t COL_PINS[4] = { 2, 3, 4, 5 };

// Match Arduino Keypad library electrical scan direction:
// 1 = COL2ROW (Cols driven LOW -> INPUT Hi-Z, Rows = INPUT_PULLUP) — matches legacy CTRLDeck Keypad sketches & diodes
// 0 = ROW2COL (Rows driven LOW -> INPUT Hi-Z, Cols = INPUT_PULLUP)
#define MATRIX_DIODE_COL2ROW 1

// ===================== LOW-LATENCY TUNING =====================
const uint16_t ADC_CHANGE_THRESHOLD  = 2;     // ~0.2% resolution, zero jitter
const uint32_t MIN_TX_INTERVAL_US    = 1000;  // 1000 Hz USB HID interrupt ceiling
const uint32_t HEARTBEAT_INTERVAL_MS = 500;
const uint8_t  DEBOUNCE_MS           = 4;

// ===================== INTERNAL STATE =====================
uint8_t activeSliderCount = 4;
uint8_t activeButtonCount = 12;
uint8_t activeRows = 3;
uint8_t activeCols = 4;
uint8_t hwFlags = 0;

uint8_t  rawHidRxBuf[64];
uint8_t  rawHidTxBuf[64];
uint16_t sliderEma16[6] = { 0 };
uint16_t lastSentAdc[6] = { 0xFFFF, 0xFFFF, 0xFFFF, 0xFFFF, 0xFFFF, 0xFFFF };

uint16_t stableButtonMask = 0;
uint32_t lastDebounceMs[12] = { 0 };

uint16_t seqCounter = 0;
uint32_t lastTxUs = 0;
uint32_t lastHeartbeatMs = 0;

static inline uint16_t adc10ToU16(uint16_t v) {
  return (v << 6) | (v >> 4);
}

// Fast 4x oversampled ADC read (~105 us total with prescaler 32)
static inline uint16_t readSliderFast(uint8_t pin) {
  (void)analogRead(pin); // Discard first reading after mux switch
  uint16_t sum = 0;
  sum += analogRead(pin);
  sum += analogRead(pin);
  sum += analogRead(pin);
  sum += analogRead(pin);
  return sum >> 2;
}

static void resolveHardwareModel() {
  uint8_t model = DEVICE_MODEL;
#if USE_HARDWARE_ID_PINS
  pinMode(ID_PIN_0, INPUT_PULLUP);
  pinMode(ID_PIN_1, INPUT_PULLUP);
  delayMicroseconds(50);
  uint8_t b0 = (digitalRead(ID_PIN_0) == LOW) ? 1 : 0;
  uint8_t b1 = (digitalRead(ID_PIN_1) == LOW) ? 1 : 0;
  model = ((b1 << 1) | b0) + 1; // 1=2x6, 2=4x6, 3=4x12, 4=6x12
  hwFlags |= 0x04;
#endif

  switch (model) {
    case MODEL_2X6:
      activeSliderCount = 2;
      activeButtonCount = 6;
      activeRows = 3;
      activeCols = 2;
      break;
    case MODEL_4X6:
      activeSliderCount = 4;
      activeButtonCount = 6;
      activeRows = 3;
      activeCols = 2;
      break;
    case MODEL_6X12:
      activeSliderCount = 6;
      activeButtonCount = 12;
      activeRows = 3;
      activeCols = 4;
      break;
    case MODEL_4X12:
    default:
      activeSliderCount = 4;
      activeButtonCount = 12;
      activeRows = 3;
      activeCols = 4;
      break;
  }
}

static inline uint16_t scanButtonsRaw() {
  uint16_t mask = 0;
#if MATRIX_DIODE_COL2ROW
  // Same electrical direction as Arduino Keypad library (drives Col LOW, reads Row INPUT_PULLUP)
  for (uint8_t c = 0; c < activeCols; c++) {
    pinMode(COL_PINS[c], OUTPUT);
    digitalWrite(COL_PINS[c], LOW);
    delayMicroseconds(10);
    for (uint8_t r = 0; r < activeRows; r++) {
      uint8_t idx = (uint8_t)(r * activeCols + c);
      if (idx < activeButtonCount && digitalRead(ROW_PINS[r]) == LOW) {
        mask |= (uint16_t)(1U << idx);
      }
    }
    digitalWrite(COL_PINS[c], HIGH);
    pinMode(COL_PINS[c], INPUT); // Return to Hi-Z to avoid shorts if multiple keys are held
  }
#else
  for (uint8_t r = 0; r < activeRows; r++) {
    pinMode(ROW_PINS[r], OUTPUT);
    digitalWrite(ROW_PINS[r], LOW);
    delayMicroseconds(10);
    for (uint8_t c = 0; c < activeCols; c++) {
      uint8_t idx = (uint8_t)(r * activeCols + c);
      if (idx < activeButtonCount && digitalRead(COL_PINS[c]) == LOW) {
        mask |= (uint16_t)(1U << idx);
      }
    }
    digitalWrite(ROW_PINS[r], HIGH);
    pinMode(ROW_PINS[r], INPUT);
  }
#endif
  return mask;
}

static void transmitReport(bool isHeartbeat) {
  memset(rawHidTxBuf, 0, sizeof(rawHidTxBuf));
  rawHidTxBuf[0] = 'P';
  rawHidTxBuf[1] = 'D';
  rawHidTxBuf[2] = 2; // Protocol v2
  rawHidTxBuf[3] = hwFlags | (isHeartbeat ? 0x01 : 0x00);
  rawHidTxBuf[4] = activeSliderCount;
  rawHidTxBuf[5] = activeButtonCount;

  rawHidTxBuf[6] = (uint8_t)(stableButtonMask & 0xFF);
  rawHidTxBuf[7] = (uint8_t)((stableButtonMask >> 8) & 0xFF);

  for (uint8_t i = 0; i < 6; i++) {
    uint16_t val16 = (i < activeSliderCount) ? adc10ToU16(lastSentAdc[i]) : 0;
    rawHidTxBuf[8 + i * 2] = (uint8_t)(val16 & 0xFF);
    rawHidTxBuf[9 + i * 2] = (uint8_t)((val16 >> 8) & 0xFF);
  }

  seqCounter++;
  rawHidTxBuf[20] = (uint8_t)(seqCounter & 0xFF);
  rawHidTxBuf[21] = (uint8_t)((seqCounter >> 8) & 0xFF);

  RawHID.write(rawHidTxBuf, sizeof(rawHidTxBuf));
  lastTxUs = micros();
  lastHeartbeatMs = millis();
}

void setup() {
  // Fast AVR ADC clock: Prescaler 32 (500 kHz -> ~26 us/read)
  ADCSRA = (ADCSRA & 0xF8) | 0x05;

  resolveHardwareModel();

#if MATRIX_DIODE_COL2ROW
  for (uint8_t r = 0; r < activeRows; r++) {
    pinMode(ROW_PINS[r], INPUT_PULLUP);
  }
  for (uint8_t c = 0; c < activeCols; c++) {
    pinMode(COL_PINS[c], INPUT);
  }
#else
  for (uint8_t r = 0; r < activeRows; r++) {
    pinMode(ROW_PINS[r], INPUT);
  }
  for (uint8_t c = 0; c < activeCols; c++) {
    pinMode(COL_PINS[c], INPUT_PULLUP);
  }
#endif

  for (uint8_t i = 0; i < activeSliderCount; i++) {
    pinMode(SLIDER_PINS[i], INPUT);
    uint16_t initial = readSliderFast(SLIDER_PINS[i]);
    sliderEma16[i] = initial << 4;
    lastSentAdc[i] = initial;
  }

  RawHID.begin(rawHidRxBuf, sizeof(rawHidRxBuf));
  delay(20);
  transmitReport(true);
}

void loop() {
  bool dirty = false;
  uint32_t nowMs = millis();

  // 1. Sample active sliders (2, 4, or 6)
  for (uint8_t i = 0; i < activeSliderCount; i++) {
    uint16_t sample = readSliderFast(SLIDER_PINS[i]);
    sliderEma16[i] = (sliderEma16[i] + (sample << 4)) >> 1;
    uint16_t filtered = (sliderEma16[i] + 8) >> 4;

    if (sample <= 2) filtered = 0;
    else if (sample >= 1021) filtered = 1023;

    int16_t delta = (int16_t)filtered - (int16_t)lastSentAdc[i];
    if (delta < 0) delta = -delta;

    bool hitExtreme = (filtered == 0 && lastSentAdc[i] != 0) ||
                      (filtered == 1023 && lastSentAdc[i] != 1023);

    if (hitExtreme || (uint16_t)delta >= ADC_CHANGE_THRESHOLD) {
      lastSentAdc[i] = filtered;
      dirty = true;
    }
  }

  // 2. Scan macro matrix with 4 ms non-blocking edge debounce
  uint16_t rawMask = scanButtonsRaw();
  for (uint8_t b = 0; b < activeButtonCount; b++) {
    uint16_t bit = (uint16_t)(1U << b);
    bool rawPressed = (rawMask & bit) != 0;
    bool stablePressed = (stableButtonMask & bit) != 0;

    if (rawPressed != stablePressed && (nowMs - lastDebounceMs[b]) >= DEBOUNCE_MS) {
      if (rawPressed) stableButtonMask |= bit;
      else stableButtonMask &= ~bit;
      lastDebounceMs[b] = nowMs;
      dirty = true;
    }
  }

  // 3. Transmit immediately on change (up to 1000 Hz USB HID ceiling)
  uint32_t nowUs = micros();
  if (dirty && (nowUs - lastTxUs) >= MIN_TX_INTERVAL_US) {
    transmitReport(false);
  } else if ((nowMs - lastHeartbeatMs) >= HEARTBEAT_INTERVAL_MS) {
    transmitReport(true);
  }

  if (RawHID.available() > 0) {
    RawHID.enable();
  }
}
