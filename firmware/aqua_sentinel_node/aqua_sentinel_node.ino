// Aqua Sentinel leak sensor node (ESP32, Arduino core)
//
// Reads a water sensor (digital wet/dry and/or analog level) and sends readings
// over HTTPS to Supabase through the ingest_sensor_reading RPC:
//   - once on boot
//   - whenever wet/dry changes (debounced)
//   - when the analog level moves by LEVEL_CHANGE_PCT or more (rate limited)
//   - a heartbeat every HEARTBEAT_INTERVAL_MS so the dashboard knows the node is alive
//
// Each call: { p_device_id, p_device_key, p_wet, p_level, p_timestamp? }
// p_level is the raw ADC value (0-4095) or null. The server looks up the
// building from the device's registration row.
// Readings are queued in RAM, so a short Wi-Fi drop does not lose a wet alert.
//
// Setup: copy config.example.h to config.h and fill it in. See firmware/README.md.

#if __has_include("config.h")
#include "config.h"
#else
#error "Missing config.h: copy config.example.h to config.h in this folder and fill in your Wi-Fi and Supabase details."
#endif

#if !USE_DIGITAL_SENSOR && !USE_ANALOG_SENSOR
#error "Enable USE_DIGITAL_SENSOR, USE_ANALOG_SENSOR or both in config.h."
#endif

// Older config.h files do not have this one.
#ifndef USB_LIVE_INTERVAL_MS
#define USB_LIVE_INTERVAL_MS 500UL
#endif

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <time.h>

// ---------------------------------------------------------------------------
// Reading queue
// ---------------------------------------------------------------------------

struct Reading {
  bool wet;
  int levelRaw;           // raw ADC 0-4095, or -1 when there is no analog sensor
  const char* event;      // "boot", "change", "level", "heartbeat" (for the serial log)
  uint32_t capturedMs;    // millis() when the reading was taken
};

static const uint8_t QUEUE_SIZE = 16;
static Reading queueBuf[QUEUE_SIZE];
static uint8_t queueHead = 0;   // oldest item
static uint8_t queueCount = 0;

static void enqueue(const Reading& r) {
  if (queueCount == QUEUE_SIZE) {
    // Full: drop the oldest so the newest state always gets through.
    queueHead = (queueHead + 1) % QUEUE_SIZE;
    queueCount--;
    Serial.println("[queue] full, dropped oldest reading");
  }
  queueBuf[(queueHead + queueCount) % QUEUE_SIZE] = r;
  queueCount++;
}

static void dequeue() {
  if (queueCount == 0) return;
  queueHead = (queueHead + 1) % QUEUE_SIZE;
  queueCount--;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

static const char* ROOT_CA = SUPABASE_ROOT_CA;

static bool stableWet = false;        // debounced wet state
static bool candidateWet = false;     // latest raw wet state
static uint32_t candidateSinceMs = 0;
static int currentLevel = -1;         // 0-100 %, used for change detection
static int currentRaw = -1;           // raw ADC, what gets sent

static int lastPostedLevel = -1;
static uint32_t lastLevelPostMs = 0;
static uint32_t lastEnqueueMs = 0;
static uint32_t lastSampleMs = 0;
static uint32_t lastUsbLiveMs = 0;

static uint32_t lastWifiAttemptMs = 0;
static bool ntpStarted = false;

static uint32_t sendBackoffMs = 0;
static uint32_t nextSendAllowedMs = 0;

// ---------------------------------------------------------------------------
// Sensor
// ---------------------------------------------------------------------------

// Returns the level as 0-100 % and stores the averaged raw ADC value in rawOut.
static int readLevel(int& rawOut) {
#if USE_ANALOG_SENSOR
  long sum = 0;
  const int samples = 8;
  for (int i = 0; i < samples; i++) {
    sum += analogRead(LEVEL_PIN);
  }
  long raw = sum / samples;
  rawOut = (int)raw;
  long span = (long)LEVEL_RAW_WET - (long)LEVEL_RAW_DRY;   // may be negative
  if (span == 0) return 0;
  long pct = (raw - (long)LEVEL_RAW_DRY) * 100L / span;
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  return (int)pct;
#else
  rawOut = -1;
  return -1;
#endif
}

static bool readWetRaw(int levelPct) {
#if USE_DIGITAL_SENSOR
  (void)levelPct;
  int v = digitalRead(WET_PIN);
  return WET_ACTIVE_LOW ? (v == LOW) : (v == HIGH);
#else
  return levelPct >= WET_LEVEL_THRESHOLD;
#endif
}

static void setLed(bool on) {
#if STATUS_LED_PIN >= 0
  digitalWrite(STATUS_LED_PIN, on ? HIGH : LOW);
#else
  (void)on;
#endif
}

static void queueReading(const char* event) {
  Reading r;
  r.wet = stableWet;
  r.levelRaw = currentRaw;
  r.event = event;
  r.capturedMs = millis();
  enqueue(r);
  lastEnqueueMs = r.capturedMs;
  if (currentLevel >= 0) {
    lastPostedLevel = currentLevel;
  }
  Serial.printf("[reading] %s wet=%s level=%d%% raw=%d\n", event, stableWet ? "true" : "false", currentLevel, currentRaw);
}

static void sampleSensor() {
  uint32_t now = millis();
  currentLevel = readLevel(currentRaw);
  bool rawWet = readWetRaw(currentLevel);

  if (rawWet != candidateWet) {
    candidateWet = rawWet;
    candidateSinceMs = now;
  }

  // Wet/dry change, once it has held for the debounce window.
  if (candidateWet != stableWet && (now - candidateSinceMs) >= WET_DEBOUNCE_MS) {
    stableWet = candidateWet;
    setLed(stableWet);
    Serial.printf("[sensor] now %s\n", stableWet ? "WET" : "DRY");
    queueReading("change");
    lastLevelPostMs = now;
    return;
  }

  // Significant level change, rate limited.
  if (currentLevel >= 0 && lastPostedLevel >= 0 &&
      abs(currentLevel - lastPostedLevel) >= LEVEL_CHANGE_PCT &&
      (now - lastLevelPostMs) >= LEVEL_MIN_POST_GAP_MS) {
    lastLevelPostMs = now;
    queueReading("level");
  }
}

// ---------------------------------------------------------------------------
// Wi-Fi and time
// ---------------------------------------------------------------------------

static void ensureWifi() {
  if (WiFi.status() == WL_CONNECTED) {
    if (!ntpStarted) {
      configTime(0, 0, NTP_SERVER_1, NTP_SERVER_2);   // UTC
      ntpStarted = true;
      Serial.printf("[wifi] connected, ip=%s rssi=%d\n",
                    WiFi.localIP().toString().c_str(), WiFi.RSSI());
    }
    return;
  }
  uint32_t now = millis();
  if (lastWifiAttemptMs != 0 && (now - lastWifiAttemptMs) < 15000UL) return;
  lastWifiAttemptMs = now;
  Serial.println("[wifi] connecting...");
  WiFi.disconnect();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

static bool timeIsSynced() {
  return time(nullptr) > 1700000000;   // any time after Nov 2023 means NTP has answered
}

// Writes an ISO 8601 UTC timestamp for when the reading was captured,
// or an empty string if the clock has not synced yet (the server then uses now()).
static void formatTimestamp(const Reading& r, char* out, size_t outLen) {
  if (!timeIsSynced()) {
    out[0] = '\0';
    return;
  }
  time_t nowSec = time(nullptr);
  uint32_t ageSec = (millis() - r.capturedMs) / 1000UL;
  time_t captured = nowSec - (time_t)ageSec;
  struct tm t;
  gmtime_r(&captured, &t);
  char iso[32];
  strftime(iso, sizeof(iso), "%Y-%m-%dT%H:%M:%SZ", &t);
  snprintf(out, outLen, ",\"p_timestamp\":\"%s\"", iso);
}

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------

// Returns the HTTP status code, or a negative value on a connection error.
static int postReading(const Reading& r) {
  char ts[48];
  formatTimestamp(r, ts, sizeof(ts));

  char level[8];
  if (r.levelRaw >= 0) {
    snprintf(level, sizeof(level), "%d", r.levelRaw);
  } else {
    snprintf(level, sizeof(level), "null");
  }

  char body[320];
  snprintf(body, sizeof(body),
           "{\"p_device_id\":\"%s\",\"p_device_key\":\"%s\",\"p_wet\":%s,"
           "\"p_level\":%s%s}",
           DEVICE_ID, DEVICE_KEY, r.wet ? "true" : "false", level, ts);

  WiFiClientSecure client;
  if (ROOT_CA) {
    client.setCACert(ROOT_CA);
  } else {
    client.setInsecure();   // encrypted, but the server certificate is not verified
  }

  HTTPClient http;
  String url = String(SUPABASE_URL) + "/rest/v1/rpc/ingest_sensor_reading";
  if (!http.begin(client, url)) {
    Serial.println("[http] begin failed");
    return -1;
  }
  http.setTimeout(8000);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("apikey", SUPABASE_ANON_KEY);
  http.addHeader("Authorization", String("Bearer ") + SUPABASE_ANON_KEY);

  int code = http.POST((uint8_t*)body, strlen(body));
  if (code >= 200 && code < 300) {
    // Log without the device key.
    Serial.printf("[http] %d sent %s wet=%s raw=%s row=%s\n", code, r.event,
                  r.wet ? "true" : "false", level, http.getString().c_str());
  } else {
    Serial.printf("[http] %d failed: %s\n", code, code > 0 ? http.getString().c_str() : http.errorToString(code).c_str());
  }
  http.end();
  return code;
}

static void flushQueue() {
  if (queueCount == 0) return;
  if (WiFi.status() != WL_CONNECTED) return;
  if ((int32_t)(millis() - nextSendAllowedMs) < 0) return;

  int code = postReading(queueBuf[queueHead]);

  if (code >= 200 && code < 300) {
    dequeue();
    sendBackoffMs = 0;
    nextSendAllowedMs = millis();
    return;
  }

  bool retryable = (code < 0) || code == 408 || code == 429 || code >= 500;
  if (!retryable) {
    // 4xx such as "invalid device credentials" or a missing RPC: retrying will not help.
    Serial.println("[http] dropping reading; check SUPABASE_URL, anon key, DEVICE_ID and DEVICE_KEY");
    dequeue();
    return;
  }

  sendBackoffMs = sendBackoffMs == 0 ? 2000UL : min(sendBackoffMs * 2UL, 60000UL);
  nextSendAllowedMs = millis() + sendBackoffMs;
  Serial.printf("[http] will retry in %lu ms\n", (unsigned long)sendBackoffMs);
}

// ---------------------------------------------------------------------------
// Arduino entry points
// ---------------------------------------------------------------------------

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.printf("\nAqua Sentinel node %s\n", DEVICE_ID);

#if USE_DIGITAL_SENSOR
  pinMode(WET_PIN, INPUT);
#endif
#if USE_ANALOG_SENSOR
  analogReadResolution(12);
#endif
#if STATUS_LED_PIN >= 0
  pinMode(STATUS_LED_PIN, OUTPUT);
#endif

  // Take the initial state straight away, without waiting for the debounce.
  currentLevel = readLevel(currentRaw);
  stableWet = candidateWet = readWetRaw(currentLevel);
  candidateSinceMs = millis();
  setLed(stableWet);

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  ensureWifi();

  queueReading("boot");
}

void loop() {
  uint32_t now = millis();

  if (now - lastSampleMs >= SAMPLE_INTERVAL_MS) {
    lastSampleMs = now;
    sampleSensor();
  }

#if USB_LIVE_INTERVAL_MS > 0
  // Read by the website's live preview when the board is connected by USB.
  if (now - lastUsbLiveMs >= USB_LIVE_INTERVAL_MS) {
    lastUsbLiveMs = now;
    Serial.printf("[live] wet=%s level=%d%% raw=%d\n", stableWet ? "true" : "false", currentLevel, currentRaw);
  }
#endif

  if (now - lastEnqueueMs >= HEARTBEAT_INTERVAL_MS) {
    queueReading("heartbeat");
  }

  ensureWifi();
  flushQueue();

  delay(10);
}
