#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <DHT.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include "weather_model.h"

// ===================== CAU HINH CHUNG =====================
#define ENABLE_CLOUD         1   // Da bat Cloud API de ket noi App Mobile & Backend
#define BUZZER_USE_TONE      1
#define LDR_DARK_WHEN_HIGH   1
#define OVERHEAT_CUTS_LIGHT  0
#define PIR_WARMUP_MS        30000  // bo qua PIR trong 30s dau (khong chan chuong trinh)
#define PIR_STABLE_MS        200    // tin hieu PIR phai giu on dinh moi duoc tinh

// LCD
#define LCD_ADDR             0x27
#define LCD_COLS             20
#define LCD_ROWS             4

// ===================== WIFI & CLOUD =====================
const char* WIFI_SSID     = "Wifi Free";
const char* WIFI_PASS     = "0382637217";
const char* CLOUD_API_URL = "http://192.168.1.12:3000";
const char* DEVICE_ID     = "esp32-living-room";

// ===================== CHAN KET NOI =====================
// PIR
constexpr int PIR_PIN = 36;  // chan VP; nen gan them 10k xuong GND

// LED
constexpr int LED_LIGHT_PIN = 25;  // LED 1: den chieu sang
constexpr int LED_MOTION_PIN = 26; // LED 2: chuyen dong
constexpr int LED_FIRE_PIN = 27;   // LED do: chay (sang) / qua nhiet (chop)

// Buzzer
constexpr int BUZZER_PIN = 23;
constexpr int BUZZER_LEDC_FREQ = 2000;
constexpr int BUZZER_LEDC_RES = 8;

// LED tren board ESP32
constexpr int ONBOARD_LED_PIN = 2;

// DHT11
constexpr int DHT_PIN = 4;
#define DHT_TYPE DHT11

// Nut nhan
constexpr int BUTTON_PIN = 16;

// LDR
constexpr int LDR_PIN = 34;

// Cam bien lua (Bo sung so voi so do mach: VCC -> 3.3V, GND -> GND, DO -> GPIO 33)
constexpr int FLAME_PIN = 33;
#define FLAME_ACTIVE_LOW 1   // module bao LOW khi co lua; neu nguoc thi doi thanh 0
#define FLAME_DEBUG      0   // 1 = in trang thai chan DO moi giay ra Serial Monitor

// LCD I2C
constexpr int LCD_SDA_PIN = 21;
constexpr int LCD_SCL_PIN = 22;

// Ban phim 4x4: chan 1-4 = hang (R), chan 5-8 = cot (C)
const uint8_t KP_ROWS[4] = {19, 32, 5, 15};
const uint8_t KP_COLS[4] = {13, 14, 17, 18};
const char KP_MAP[4][4] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'}
};
const char* PASSWORD = "1234";

// ===================== NGUONG & THOI GIAN =====================
constexpr int LDR_RAW_BRIGHT = 270;
constexpr int LDR_RAW_DARK   = 2500;
constexpr int LDR_THRESHOLD  = (LDR_RAW_BRIGHT + LDR_RAW_DARK) / 2;
constexpr int LDR_HYST       = 150;

constexpr float TEMP_HIGH_C = 45.0f;
constexpr float TEMP_OK_C = 43.0f;

constexpr unsigned long BEEP_MS = 150;
constexpr int PIR_BEEP_HZ = 2000;
constexpr int LIGHT_BEEP_HZ = 1500;
constexpr int HEAT_BEEP_HZ = 2500;

constexpr int FIRE_BEEP_HZ = 3000;
constexpr unsigned long FIRE_PERIOD_MS = 1000;
constexpr unsigned long FIRE_HOLD_MS = 2000;  // giu bao them 2s sau khi het lua

constexpr unsigned long HEAT_PERIOD_MS = 2000;
constexpr unsigned long LIGHT_DELAY_MS = BEEP_MS + 100;

constexpr unsigned long MOTION_SIM_MS = 1500;   // giam 1/2 tu 3000ms
constexpr unsigned long MOTION_HOLD_MS = 1500;  // tuy chinh theo 1/2 thoi gian giu thuc te

constexpr unsigned long SYNC_INTERVAL_MS = 1000;
constexpr unsigned long DHT_INTERVAL_MS = 2500;
constexpr unsigned long LDR_INTERVAL_MS = 50;
constexpr unsigned long DEBOUNCE_MS = 40;
constexpr unsigned long LCD_INTERVAL_MS = 300;
constexpr unsigned long LIGHT_MSG_MS = 3000;  // thoi gian hien trang thai den
constexpr unsigned long PIN_SHOW_MS = 300;    // giu du 4 dau * truoc khi kiem tra

// ===================== TRANG THAI CHUNG =====================
enum Mode : uint8_t {
  MODE_AUTO,
  MODE_ON,
  MODE_OFF
};

struct Shared {
  Mode mode = MODE_AUTO;
  bool buzzerEnabled = true;
  bool cloudOk = false;
  bool pir = false;
  bool led = false;
  bool buzzerOn = false;
  bool newMotion = false;
  bool urgent = false;
  bool modeChangedLocal = false;
  bool isDark = false;
  bool overheat = false;
  bool fire = false;
  int ldrValue = 0;
  int lightPercent = 0;
  float temperature = NAN;
  float humidity = NAN;
} S;

portMUX_TYPE stateMux = portMUX_INITIALIZER_UNLOCKED;

struct Lock {
  Lock() {
    portENTER_CRITICAL(&stateMux);
  }

  ~Lock() {
    portEXIT_CRITICAL(&stateMux);
  }
};

DHT dht(DHT_PIN, DHT_TYPE);
LiquidCrystal_I2C lcd(LCD_ADDR, LCD_COLS, LCD_ROWS);

// ===================== BIEN LOOP =====================
bool ledState = false;

bool locked = true;
char pinEntry[5] = "";
uint8_t pinLen = 0;
unsigned long wrongUntil = 0;
bool lastPirState = false;

unsigned long simulatedMotionUntil = 0;
unsigned long motionHoldUntil = 0;
unsigned long lightHoldUntil = 0;

float ldrAvg = 0.0f;
bool isDark = false;
bool overheat = false;

bool fireAlarm = false;
unsigned long lastFireSeen = 0;
unsigned long lastFireBeep = 0;

uint8_t dhtFailCount = 0;

unsigned long lastDhtRead = 0;
unsigned long lastLdrRead = 0;
unsigned long lastLcdUpdate = 0;

bool btnLastRaw = HIGH;
bool btnStable = HIGH;
unsigned long btnChangedAt = 0;

uint8_t beepSteps = 0;
int beepFreq = PIR_BEEP_HZ;
bool buzzerPhysOn = false;

unsigned long beepLast = 0;
unsigned long lastHeatBeep = 0;

// ===================== TEN CHE DO =====================
const char* modeName(Mode m) {
  return (m == MODE_AUTO) ? "auto" :
         (m == MODE_ON) ? "on" : "off";
}

// ===================== JSON =====================
int findJsonValueStart(const String& json, const char* key) {
  String pattern = String("\"") + key + "\":";
  int start = json.indexOf(pattern);

  if (start < 0) return -1;

  start += pattern.length();

  while (start < (int)json.length() &&
         (json[start] == ' ' || json[start] == '\t')) {
    start++;
  }

  return start;
}

String extractJsonString(const String& json, const char* key,
                         const String& fallback) {
  int start = findJsonValueStart(json, key);

  if (start < 0 || start >= (int)json.length() || json[start] != '"') {
    return fallback;
  }

  start++;

  int end = json.indexOf('"', start);

  if (end < 0) return fallback;

  return json.substring(start, end);
}

bool extractJsonBool(const String& json, const char* key, bool fallback) {
  int start = findJsonValueStart(json, key);

  if (start < 0) return fallback;

  if (json.startsWith("true", start)) return true;
  if (json.startsWith("false", start)) return false;

  return fallback;
}

// ===================== LCD =====================
char lcdCache[LCD_ROWS][LCD_COLS + 1] = {};

void lcdCacheReset() {
  memset(lcdCache, 0, sizeof lcdCache);
}

void lcdLine(uint8_t row, const char* text) {
  if (row >= LCD_ROWS) return;

  char buf[LCD_COLS + 1];
  size_t i = 0;

  for (; i < LCD_COLS && text[i] != '\0'; i++) buf[i] = text[i];
  for (; i < LCD_COLS; i++) buf[i] = ' ';

  buf[LCD_COLS] = '\0';

  if (strcmp(lcdCache[row], buf) == 0) return;
  strcpy(lcdCache[row], buf);

  lcd.setCursor(0, row);
  lcd.print(buf);
}

void updateLcd(bool pirHigh) {
  // Theo doi den doi trang thai de hien thong bao trong 3s
  static bool lastLed = false;
  static unsigned long lightMsgAt = 0;
  static bool showLightMsg = false;

  if (ledState != lastLed) {
    lastLed = ledState;
    lightMsgAt = millis();
    showLightMsg = true;
  }
  if (showLightMsg && millis() - lightMsgAt >= LIGHT_MSG_MS) {
    showLightMsg = false;
  }

  if (fireAlarm) {
    lcdLine(0, "********************");
    lcdLine(1, "   PHAT HIEN LUA!");
    lcdLine(2, "  NGUY HIEM CHAY!");
    lcdLine(3, "********************");
    return;
  }

  if (locked) {
    const char* heat = overheat ? "!! NHIET DO CAO !!" : "";

    if (pinLen > 0) {
      // Dang nhap: chi hien dau *
      char stars[21] = "      ";
      for (uint8_t i = 0; i < pinLen; i++) strcat(stars, "* ");

      lcdLine(0, "");
      lcdLine(1, stars);
      lcdLine(2, "");
      lcdLine(3, heat);
    } else if (millis() < wrongUntil) {
      lcdLine(0, "");
      lcdLine(1, "   Sai mat khau!");
      lcdLine(2, "");
      lcdLine(3, heat);
    } else {
      lcdLine(0, "");
      lcdLine(1, "   NHAP MAT KHAU");
      lcdLine(2, "");
      lcdLine(3, heat);
    }
    return;
  }

  Mode mode;
  float t, h;

  {
    Lock l;
    mode = S.mode;
    t = S.temperature;
    h = S.humidity;
  }

  char line[48];

  // Dong 0: nhiet do, do am
  if (isnan(t) || isnan(h)) {
    snprintf(line, sizeof line, "T:--.-C  H:--%%");
  } else {
    snprintf(line, sizeof line, "T:%.1fC  H:%.0f%%", t, h);
  }
  lcdLine(0, line);

  // Dong 1: binh thuong hien du doan, den vua bat/tat thi hien 3s
  if (showLightMsg) {
    if (mode == MODE_AUTO) {
      lcdLine(1, ledState ? "Troi toi-Bat den" : "Troi sang-Tat den");
    } else {
      lcdLine(1, ledState ? "Thu cong: DEN BAT" : "Thu cong: DEN TAT");
    }
  } else {
    const char* w = (isnan(t) || isnan(h)) ? "--" : predictWeather(t, h);
    snprintf(line, sizeof line, "Du bao: %s", w);
    lcdLine(1, line);
  }

  // Dong 2: chuyen dong
  lcdLine(2, pirHigh ? "CO CHUYEN DONG" : "Khong co chuyen dong");

  // Dong 3: canh bao nhiet hoac che do
  if (overheat) {
    lcdLine(3, "!! NHIET DO CAO !!");
  } else {
    snprintf(line, sizeof line, "Che do: %s",
             mode == MODE_AUTO ? "AUTO" :
             (mode == MODE_ON ? "ON" : "OFF"));
    lcdLine(3, line);
  }
}

bool lcdOk = true;
unsigned long lastLcdCheck = 0;
unsigned long lastLcdForce = 0;

void lcdWatchdog(unsigned long now) {
  if (now - lastLcdCheck >= 1000) {
    lastLcdCheck = now;

    Wire.beginTransmission(LCD_ADDR);
    bool present = (Wire.endTransmission() == 0);

    if (present && !lcdOk) {
      lcd.init();
      lcd.backlight();
      lcd.clear();
      lcdCacheReset();
      Serial.println("[LCD] Phuc hoi LCD");
    }

    if (!present && lcdOk) {
      Serial.println("[LCD] Mat ket noi LCD (kiem tra day SDA/SCL va nguon)");
    }

    lcdOk = present;
  }

  if (now - lastLcdForce >= 3000) {
    lastLcdForce = now;
    lcdCacheReset();
  }
}

// ===================== BUZZER =====================
void initBuzzer() {
#if BUZZER_USE_TONE
  ledcAttach(BUZZER_PIN, BUZZER_LEDC_FREQ, BUZZER_LEDC_RES);
  ledcWriteTone(BUZZER_PIN, 0);
#else
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
#endif
}

void buzzerWrite(bool on) {
  buzzerPhysOn = on;

  {
    Lock l;
    S.buzzerOn = on;
  }

#if BUZZER_USE_TONE
  ledcWriteTone(BUZZER_PIN, on ? beepFreq : 0);
#else
  digitalWrite(BUZZER_PIN, on ? HIGH : LOW);
#endif
}

void startBeep(uint8_t count, int freq) {
  beepFreq = freq;
  beepSteps = count * 2 - 1;
  beepLast = millis();

  buzzerWrite(true);
}

void stopBeep() {
  if (beepSteps > 0 || buzzerPhysOn) {
    beepSteps = 0;
    buzzerWrite(false);
  }
}

void updateBeep(unsigned long now) {
  if (beepSteps > 0 && now - beepLast >= BEEP_MS) {
    beepLast = now;
    buzzerWrite(!buzzerPhysOn);
    beepSteps--;
  }
}

// ===================== NUT BAM =====================
void cycleModeLocal(const char* source) {
  Mode next;

  {
    Lock l;

    next = (Mode)((S.mode + 1) % 3);

    S.mode = next;
    S.modeChangedLocal = true;
    S.urgent = true;
  }

  lightHoldUntil = 0;

  Serial.printf("[%s] Che do -> %s\n", source, modeName(next));
}

void updateButton(unsigned long now) {
  bool raw = digitalRead(BUTTON_PIN);

  if (raw != btnLastRaw) {
    btnLastRaw = raw;
    btnChangedAt = now;
  }

  if (now - btnChangedAt >= DEBOUNCE_MS && raw != btnStable) {
    btnStable = raw;

    if (btnStable == LOW && !locked) {
      cycleModeLocal("NUT BAM");
    }
  }
}

// ===================== CAM BIEN ANH SANG =====================
bool updateLdr(bool initCall = false) {
  int raw = analogRead(LDR_PIN);

  ldrAvg = initCall ? (float)raw : (ldrAvg * 0.8f + raw * 0.2f);

  int avgInt = (int)(ldrAvg + 0.5f);
  int darkness = LDR_DARK_WHEN_HIGH ? avgInt : (4095 - avgInt);
  int lightPct = constrain(100 - darkness * 100 / 4095, 0, 100);

  bool changed = false;

  if (initCall) {
    isDark = (darkness >= LDR_THRESHOLD);
  } else if (!isDark && darkness > LDR_THRESHOLD + LDR_HYST) {
    isDark = changed = true;
  } else if (isDark && darkness < LDR_THRESHOLD - LDR_HYST) {
    isDark = false;
    changed = true;
  }

  {
    Lock l;

    S.isDark = isDark;
    S.ldrValue = avgInt;
    S.lightPercent = lightPct;

    if (changed) S.urgent = true;
  }

  if (changed) {
    Serial.printf("[LDR] Troi %s (raw=%d, sang=%d%%)\n",
                  isDark ? "TOI" : "SANG", raw, lightPct);
  }

  return changed;
}

void onLightChange(unsigned long now) {
  bool buzzEn;

  {
    Lock l;
    buzzEn = S.buzzerEnabled;
  }

  if (buzzEn && !overheat && !fireAlarm) {
    startBeep(1, LIGHT_BEEP_HZ);
    lightHoldUntil = now + LIGHT_DELAY_MS;
  }
}

// ===================== DHT11 =====================
void setOverheat(bool on) {
  overheat = on;

  {
    Lock l;

    S.overheat = on;
    S.urgent = true;
  }

  if (on) {
    lastHeatBeep = 0;
    Serial.println("[NHIET] NHIET DO CAO (>=45C) -> LED do chop, coi pit");
  } else {
    if (!fireAlarm) stopBeep();
    Serial.println("[NHIET] Nhiet do binh thuong");
  }
}

void updateDht() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();

  bool ok = !isnan(t) && !isnan(h);

  int ldrVal, lightPct;

  {
    Lock l;

    if (ok) {
      dhtFailCount = 0;
      S.temperature = t;
      S.humidity = h;
    } else if (++dhtFailCount >= 3) {
      S.temperature = NAN;
      S.humidity = NAN;
    }

    ldrVal = S.ldrValue;
    lightPct = S.lightPercent;
  }

  if (!ok) {
    Serial.println("[DHT] Loi doc cam bien");
    return;
  }

  Serial.printf("[CAM BIEN] %.1fC | %.1f%% | LDR: %d (%d%% - %s)%s%s\n",
                t, h, ldrVal, lightPct,
                isDark ? "TOI" : "SANG",
                overheat ? " | NHIET CAO" : "",
                fireAlarm ? " | CO LUA" : "");

  Serial.printf("[AI] Du doan: %s\n", predictWeather(t, h));

  if (!overheat && t >= TEMP_HIGH_C) {
    setOverheat(true);
  } else if (overheat && t <= TEMP_OK_C) {
    setOverheat(false);
  }
}

void updateHeatAlarm(unsigned long now) {
  if (!overheat || fireAlarm) return;

  bool buzzEn;

  {
    Lock l;
    buzzEn = S.buzzerEnabled;
  }

  if (buzzEn && beepSteps == 0 && now - lastHeatBeep >= HEAT_PERIOD_MS) {
    lastHeatBeep = now;
    startBeep(1, HEAT_BEEP_HZ);
  }
}

// ===================== CAM BIEN LUA =====================
void updateFire(unsigned long now) {
  static uint8_t fireCount = 0;
  static unsigned long lastDbg = 0;

  int raw = digitalRead(FLAME_PIN);
  bool active = (raw == (FLAME_ACTIVE_LOW ? LOW : HIGH));

  if (active) {
    if (fireCount < 255) fireCount++;
  } else {
    fireCount = 0;
  }

  bool detected = (fireCount >= 30);

#if FLAME_DEBUG
  if (now - lastDbg >= 1000) {
    lastDbg = now;
    Serial.printf("[LUA-DEBUG] chan DO = %d (%s)\n", raw,
                  active ? "DANG BAO LUA" : "binh thuong");
  }
#endif

  if (detected) lastFireSeen = now;

  bool next = detected || (fireAlarm && now - lastFireSeen < FIRE_HOLD_MS);

  if (next != fireAlarm) {
    fireAlarm = next;
    stopBeep();

    {
      Lock l;
      S.fire = fireAlarm;
      S.urgent = true;
    }

    if (fireAlarm) {
      lastFireBeep = 0;
      Serial.println("[LUA] PHAT HIEN LUA -> LED do sang, coi keu!");
    } else {
      Serial.println("[LUA] Het lua -> tat canh bao");
    }
  }

  if (fireAlarm && beepSteps == 0 && now - lastFireBeep >= FIRE_PERIOD_MS) {
    lastFireBeep = now;
    startBeep(2, FIRE_BEEP_HZ);
  }
}

// ===================== DIEU KHIEN LED =====================
void updateMainLed(unsigned long now) {
  if (now < lightHoldUntil) return;

  Mode mode;

  {
    Lock l;
    mode = S.mode;
  }

  bool next;

#if OVERHEAT_CUTS_LIGHT
  if (overheat) {
    next = false;
  } else
#endif
  if (mode == MODE_ON) {
    next = true;
  } else if (mode == MODE_OFF) {
    next = false;
  } else {
    next = isDark;
  }

  if (next != ledState) {
    ledState = next;

    digitalWrite(LED_LIGHT_PIN, ledState);
    digitalWrite(ONBOARD_LED_PIN, ledState);

    {
      Lock l;

      S.led = ledState;
      S.urgent = true;
    }

    Serial.println(ledState ? "[LED 1] DEN BAT" : "[LED 1] DEN TAT");
  }
}

void updateWarningLeds(bool pirHigh, unsigned long now) {
  bool blink = (now / 250) % 2;

  digitalWrite(LED_MOTION_PIN, pirHigh ? HIGH : LOW);
  digitalWrite(LED_FIRE_PIN, fireAlarm || (overheat && blink));
}

// ===================== CLOUD =====================
#if ENABLE_CLOUD

void fmtFloat(char* buf, size_t n, float v) {
  if (isnan(v)) {
    snprintf(buf, n, "null");
  } else {
    snprintf(buf, n, "%.1f", v);
  }
}

void cloudTask(void*) {
  WiFiClient plainClient;
  WiFiClientSecure secureClient;

  secureClient.setInsecure();

  HTTPClient http;

  http.setReuse(true);
  http.setConnectTimeout(1500);
  http.setTimeout(3000);

  const bool useHttps = String(CLOUD_API_URL).startsWith("https://");

  const String endpoint =
    String(CLOUD_API_URL) + "/api/devices/" + DEVICE_ID + "/telemetry";

  Mode lastCloudMode = MODE_AUTO;

  unsigned long lastSync = 0;
  unsigned long lastReconnect = 0;
  unsigned long lastErrLog = 0;

  char payload[420];

  for (;;) {
    if (WiFi.status() != WL_CONNECTED) {
      {
        Lock l;
        S.cloudOk = false;
      }

      if (millis() - lastReconnect > 10000) {
        lastReconnect = millis();
        WiFi.reconnect();
      }

      vTaskDelay(pdMS_TO_TICKS(500));
      continue;
    }

    bool urgentNow;

    {
      Lock l;
      urgentNow = S.urgent;
    }

    if (urgentNow || millis() - lastSync >= SYNC_INTERVAL_MS) {
      lastSync = millis();

      Shared snap;

      {
        Lock l;

        S.urgent = false;
        snap = S;
        S.newMotion = false;
        S.modeChangedLocal = false;
      }

      char tBuf[12], hBuf[12];

      fmtFloat(tBuf, sizeof tBuf, snap.temperature);
      fmtFloat(hBuf, sizeof hBuf, snap.humidity);

      const char* weatherStr =
        (isnan(snap.temperature) || isnan(snap.humidity))
          ? "Unknown"
          : predictWeather(snap.temperature, snap.humidity);

      snprintf(
        payload,
        sizeof payload,
        "{\"motionDetected\":%s,\"ledOn\":%s,\"buzzerOn\":%s,\"newMotionEvent\":%s,"
        "\"mode\":\"%s\",\"modeChanged\":%s,\"temperature\":%s,\"humidity\":%s,"
        "\"ldrValue\":%d,\"lightPercent\":%d,\"isDark\":%s,\"overheat\":%s,"
        "\"fire\":%s,\"weather\":\"%s\",\"ip\":\"%s\"}",
        snap.pir ? "true" : "false",
        snap.led ? "true" : "false",
        snap.buzzerOn ? "true" : "false",
        snap.newMotion ? "true" : "false",
        modeName(snap.mode),
        snap.modeChangedLocal ? "true" : "false",
        tBuf, hBuf,
        snap.ldrValue,
        snap.lightPercent,
        snap.isDark ? "true" : "false",
        snap.overheat ? "true" : "false",
        snap.fire ? "true" : "false",
        weatherStr,
        WiFi.localIP().toString().c_str()
      );

      bool began = useHttps ?
        http.begin(secureClient, endpoint) :
        http.begin(plainClient, endpoint);

      int code = -1;

      if (began) {
        http.addHeader("Content-Type", "application/json");
        code = http.POST((uint8_t*)payload, strlen(payload));
      }

      if (code >= 200 && code < 300) {
        String resp = http.getString();
        String m = extractJsonString(resp, "mode", "");
        bool newBuzz = extractJsonBool(resp, "buzzerEnabled",
                                       snap.buzzerEnabled);

        Mode cloudMode =
          (m == "on") ? MODE_ON :
          (m == "off") ? MODE_OFF :
          MODE_AUTO;

        bool applyMode = false;

        {
          Lock l;

          S.buzzerEnabled = newBuzz;
          S.cloudOk = true;

          if (m.length() > 0 && cloudMode != lastCloudMode) {
            lastCloudMode = cloudMode;

            if (!S.modeChangedLocal && S.mode == snap.mode) {
              S.mode = cloudMode;
              applyMode = true;
            }
          }
        }

        if (applyMode) {
          Serial.printf("[CLOUD] Doi che do -> %s\n", modeName(cloudMode));
        }
      } else {
        {
          Lock l;

          S.cloudOk = false;

          if (snap.newMotion) S.newMotion = true;
          if (snap.modeChangedLocal) S.modeChangedLocal = true;
        }

        if (millis() - lastErrLog >= 10000) {
          lastErrLog = millis();

          if (code > 0) {
            Serial.printf("[CLOUD] HTTP %d\n", code);
          } else {
            Serial.printf("[CLOUD] Loi ket noi: %s\n",
                          http.errorToString(code).c_str());
          }
        }

        vTaskDelay(pdMS_TO_TICKS(1500));
      }

      http.end();
    }

    vTaskDelay(pdMS_TO_TICKS(50));
  }
}

#endif

// ===================== TEST SERIAL =====================
void handleSerialTestCommand() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();

    if (c == 't' || c == 'T') {
      Serial.println("[TEST] Gia lap phat hien chuyen dong!");
      simulatedMotionUntil = millis() + MOTION_SIM_MS;
    } else if (c == 'm' || c == 'M') {
      cycleModeLocal("SERIAL");
    }
  }
}

// ===================== CAM BIEN PIR =====================
bool readPir(unsigned long now) {
  static bool lastRaw = false;
  static bool stable = false;
  static unsigned long changedAt = 0;

  if (now < PIR_WARMUP_MS) return false;

  bool raw = (digitalRead(PIR_PIN) == HIGH);

  if (raw != lastRaw) {
    lastRaw = raw;
    changedAt = now;
  }

  if (now - changedAt >= PIR_STABLE_MS) stable = raw;

  return stable;
}

// ===================== BAN PHIM 4x4 =====================
void initKeypad() {
  for (uint8_t r = 0; r < 4; r++) pinMode(KP_ROWS[r], INPUT_PULLUP);
  for (uint8_t c = 0; c < 4; c++) pinMode(KP_COLS[c], INPUT);
}

char scanKeypad() {
  char found = 0;

  for (uint8_t c = 0; c < 4; c++) {
    pinMode(KP_COLS[c], OUTPUT);
    digitalWrite(KP_COLS[c], LOW);
    delayMicroseconds(50);

    for (uint8_t r = 0; r < 4; r++) {
      if (digitalRead(KP_ROWS[r]) == LOW) found = KP_MAP[r][c];
    }

    pinMode(KP_COLS[c], INPUT);
  }

  return found;
}

char readKey(unsigned long now) {
  static char lastRaw = 0;
  static char stable = 0;
  static unsigned long changedAt = 0;

  char raw = scanKeypad();

  if (raw != lastRaw) {
    lastRaw = raw;
    changedAt = now;
  }

  if (now - changedAt >= DEBOUNCE_MS && raw != stable) {
    stable = raw;
    return stable;
  }

  return 0;
}

void keyBeep(uint8_t count) {
  if (!fireAlarm && !overheat) startBeep(count, PIR_BEEP_HZ);
}

void updateKeypad(unsigned long now) {
  char key = readKey(now);

  if (!key) return;

  Serial.printf("[KEY] %c\n", locked ? '*' : key);

  if (!locked) return;

  if (key == '*') {
    pinLen = 0;
    pinEntry[0] = '\0';
    wrongUntil = 0;
    keyBeep(1);
  } else if (key >= '0' && key <= '9') {
    wrongUntil = 0;
    pinEntry[pinLen++] = key;
    pinEntry[pinLen] = '\0';

    if (pinLen < 4) {
      keyBeep(1);
    } else {
      updateLcd(lastPirState);  // hien du 4 dau *
      delay(PIN_SHOW_MS);

      if (strcmp(pinEntry, PASSWORD) == 0) {
        locked = false;
        keyBeep(2);
        Serial.println("[KHOA] Da mo khoa");
      } else {
        wrongUntil = millis() + 1500;
        keyBeep(3);
        Serial.println("[KHOA] Sai mat khau");
      }

      pinLen = 0;
      pinEntry[0] = '\0';
    }
  }

  updateLcd(lastPirState);
}

// ===================== SETUP =====================
void setup() {
  Serial.begin(115200);

  pinMode(PIR_PIN, INPUT);

  pinMode(LED_LIGHT_PIN, OUTPUT);
  pinMode(LED_MOTION_PIN, OUTPUT);
  pinMode(LED_FIRE_PIN, OUTPUT);
  pinMode(ONBOARD_LED_PIN, OUTPUT);

  pinMode(BUTTON_PIN, INPUT_PULLUP);
  initKeypad();

  pinMode(FLAME_PIN, FLAME_ACTIVE_LOW ? INPUT_PULLUP : INPUT_PULLDOWN);

  digitalWrite(LED_LIGHT_PIN, LOW);
  digitalWrite(LED_MOTION_PIN, LOW);
  digitalWrite(LED_FIRE_PIN, LOW);
  digitalWrite(ONBOARD_LED_PIN, LOW);

  initBuzzer();
  buzzerWrite(false);

  analogReadResolution(12);

  dht.begin();

  Wire.begin(LCD_SDA_PIN, LCD_SCL_PIN);

  lcd.init();
  lcd.backlight();
  lcd.clear();

  lcdLine(0, "Dang khoi dong...");

  Serial.println("Dang khoi dong cam bien...");

  updateLdr(true);

#if ENABLE_CLOUD
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  xTaskCreatePinnedToCore(cloudTask, "cloudTask", 10240,
                          nullptr, 1, nullptr, 0);
#endif

  updateLcd(false);

  Serial.println("San sang! (Go 't' test chuyen dong | 'm' doi che do)");
}

// ===================== LOOP =====================
void loop() {
  const unsigned long now = millis();

  handleSerialTestCommand();

  updateButton(now);
  updateKeypad(now);

  if (now - lastLdrRead >= LDR_INTERVAL_MS) {
    lastLdrRead = now;

    if (updateLdr(false)) {
      onLightChange(now);
    }
  }

  if (now - lastDhtRead >= DHT_INTERVAL_MS) {
    lastDhtRead = now;
    updateDht();
  }

  const bool pirSensor = readPir(now);
  if (pirSensor) {
    motionHoldUntil = now + MOTION_HOLD_MS;
  }
  const bool pirHigh = pirSensor || (now < motionHoldUntil) || (now < simulatedMotionUntil);

  if (pirHigh != lastPirState) {
    lastPirState = pirHigh;

    if (pirHigh && !fireAlarm && !overheat) {
      startBeep(1, PIR_BEEP_HZ);
      Serial.println("[PIR] Bat den 26, keu 1 tieng");
    }

    Serial.println(pirHigh ?
                   ">>> Phat hien chuyen dong!" :
                   "--- Het chuyen dong.");

    {
      Lock l;

      S.pir = pirHigh;
      if (pirHigh) S.newMotion = true;
      S.urgent = true;
    }
  }

  updateMainLed(now);
  updateFire(now);
  updateWarningLeds(pirHigh, now);
  updateHeatAlarm(now);
  updateBeep(millis());

  static bool lastFire = false;
  if (fireAlarm != lastFire) {
    lastFire = fireAlarm;
    updateLcd(pirHigh);
  }

  if (now - lastLcdUpdate >= LCD_INTERVAL_MS) {
    lastLcdUpdate = now;

    lcdWatchdog(now);
    updateLcd(pirHigh);
  }

  delay(10);
}