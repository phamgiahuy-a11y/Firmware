#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>

// ===================== CAU HINH WIFI & CLOUD API =====================
const char* WIFI_SSID = "TEN_WIFI_CUA_BAN";
const char* WIFI_PASS = "MAT_KHAU_WIFI";

// Khi test tren may tinh: "http://192.168.1.12:3000"
// Khi deploy len Render: "https://ten-app-cua-ban.onrender.com"
String CLOUD_API_URL = "http://192.168.1.12:3000";
String DEVICE_ID = "esp32-living-room";

// ===================== CHAN CAM BIEN & DEN =====================
const int PIR_PIN = 13;          // Chan OUT cua cam bien PIR
const int LED_PIN = 4;           // Chan dieu khien LED ngoai qua dien tro 220 Ohm
const int ONBOARD_LED_PIN = 2;   // LED xanh co san tren mach ESP32 (dung test khi chua co LED roi)

// ===================== TRANG THAI NOI BO =====================
String currentMode = "auto";  // "auto", "on", "off"
int holdSeconds = 10;

bool lastPirState = false;
bool ledState = false;
unsigned long lastMotionMillis = 0;
unsigned long lastSyncMillis = 0;
unsigned long simulatedMotionUntil = 0;
const unsigned long SYNC_INTERVAL_MS = 1000;

// Ham tach gia tri don gian tu JSON (khong can cai thu vien ngoai)
String extractJsonString(const String& json, const String& key, const String& fallback) {
  String pattern = "\"" + key + "\":\"";
  int start = json.indexOf(pattern);
  if (start < 0) return fallback;
  start += pattern.length();
  int end = json.indexOf("\"", start);
  if (end < 0) return fallback;
  return json.substring(start, end);
}

int extractJsonInt(const String& json, const String& key, int fallback) {
  String pattern = "\"" + key + "\":";
  int start = json.indexOf(pattern);
  if (start < 0) return fallback;
  start += pattern.length();
  int end = start;
  while (end < (int)json.length() && isDigit(json[end])) {
    end++;
  }
  if (end == start) return fallback;
  return json.substring(start, end).toInt();
}

void applyLedOutput(bool on) {
  digitalWrite(LED_PIN, on ? HIGH : LOW);
  digitalWrite(ONBOARD_LED_PIN, on ? HIGH : LOW);
}

void updateLedLogic(bool pirHigh) {
  bool nextLed = false;

  if (currentMode == "on") {
    nextLed = true;
  } else if (currentMode == "off") {
    nextLed = false;
  } else {
    // Che do "auto"
    if (pirHigh) {
      lastMotionMillis = millis();
      nextLed = true;
    } else if (lastMotionMillis > 0 &&
               (millis() - lastMotionMillis < (unsigned long)holdSeconds * 1000UL)) {
      nextLed = true;
    } else {
      nextLed = false;
    }
  }

  if (nextLed != ledState) {
    ledState = nextLed;
    applyLedOutput(ledState);
    Serial.println(ledState ? "Den: SANG" : "Den: TAT");
  }
}

void sendTelemetryToCloud(bool pirHigh, bool isNewMotionEvent) {
  if (WiFi.status() != WL_CONNECTED) return;

  String endpoint = CLOUD_API_URL + "/api/devices/" + DEVICE_ID + "/telemetry";
  String payload = "{";
  payload += "\"motionDetected\":" + String(pirHigh ? "true" : "false") + ",";
  payload += "\"ledOn\":" + String(ledState ? "true" : "false") + ",";
  payload += "\"newMotionEvent\":" + String(isNewMotionEvent ? "true" : "false") + ",";
  payload += "\"ip\":\"" + WiFi.localIP().toString() + "\"";
  payload += "}";

  HTTPClient http;
  http.setTimeout(4000);
  int httpCode = -1;

  if (endpoint.startsWith("https://")) {
    WiFiClientSecure secureClient;
    secureClient.setInsecure();
    if (http.begin(secureClient, endpoint)) {
      http.addHeader("Content-Type", "application/json");
      httpCode = http.POST(payload);
    }
  } else {
    WiFiClient plainClient;
    if (http.begin(plainClient, endpoint)) {
      http.addHeader("Content-Type", "application/json");
      httpCode = http.POST(payload);
    }
  }

  if (httpCode >= 200 && httpCode < 300) {
    String resp = http.getString();
    currentMode = extractJsonString(resp, "mode", currentMode);
    holdSeconds = extractJsonInt(resp, "holdSeconds", holdSeconds);
    updateLedLogic(pirHigh);
  } else if (httpCode > 0) {
    Serial.printf("Cloud API tra ve ma HTTP %d\n", httpCode);
  } else {
    Serial.printf("Loi gui Cloud API: %s\n", http.errorToString(httpCode).c_str());
  }

  http.end();
}

void connectWiFi() {
  Serial.print("Dang ket noi WiFi: ");
  Serial.println(WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  int tries = 0;
  while (WiFi.status() != WL_CONNECTED && tries < 30) {
    delay(500);
    Serial.print(".");
    tries++;
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("Da ket noi WiFi! IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("Chua ket noi duoc WiFi, se thu lai trong loop.");
  }
}

void handleSerialTestCommand() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == 't' || c == 'T') {
      Serial.println("[TEST] Gia lap phat hien chuyen dong!");
      simulatedMotionUntil = millis() + 1000;
    }
  }
}

void setup() {
  Serial.begin(115200);
  // INPUT_PULLDOWN giup chan 13 khong bi nhieu bao ao khi chua cam cam bien PIR
  pinMode(PIR_PIN, INPUT_PULLDOWN);
  pinMode(LED_PIN, OUTPUT);
  pinMode(ONBOARD_LED_PIN, OUTPUT);
  applyLedOutput(false);

  Serial.println("Dang khoi dong cam bien PIR...");
  delay(2000);
  connectWiFi();
  Serial.println("San sang! (Go 't' roi Enter trong Serial Monitor de test chuyen dong)");
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    static unsigned long lastReconnect = 0;
    if (millis() - lastReconnect > 10000) {
      lastReconnect = millis();
      WiFi.reconnect();
    }
  }

  handleSerialTestCommand();

  bool pirHigh = (digitalRead(PIR_PIN) == HIGH) || (millis() < simulatedMotionUntil);
  bool isNewMotionEvent = (pirHigh && !lastPirState);

  if (pirHigh != lastPirState) {
    Serial.println(pirHigh ? "Phat hien chuyen dong!" : "Het chuyen dong.");
    lastPirState = pirHigh;
    updateLedLogic(pirHigh);
    sendTelemetryToCloud(pirHigh, isNewMotionEvent);
    lastSyncMillis = millis();
  } else {
    updateLedLogic(pirHigh);
    if (millis() - lastSyncMillis >= SYNC_INTERVAL_MS) {
      lastSyncMillis = millis();
      sendTelemetryToCloud(pirHigh, false);
    }
  }

  delay(50);
}
