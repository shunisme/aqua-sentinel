// Aqua Sentinel node configuration.
//
// Copy this file to config.h (same folder) and fill in your values.
// config.h is gitignored so your Wi-Fi password and Supabase key never get committed.

#pragma once

// ---------- Wi-Fi ----------
#define WIFI_SSID      "your-wifi-name"
#define WIFI_PASSWORD  "your-wifi-password"

// ---------- Supabase ----------
// Project URL and anon (public) key, from Supabase > Project Settings > API.
// The device never writes to the table directly: it calls the
// ingest_sensor_reading RPC, which checks DEVICE_ID + DEVICE_KEY against the
// devices table (see supabase/migrations/).
#define SUPABASE_URL       "https://your-project-ref.supabase.co"
#define SUPABASE_ANON_KEY  "your-anon-key"

// Optional: PEM root certificate to verify Supabase's TLS certificate.
// Leave as nullptr to encrypt without verifying the server (fine for a prototype,
// not for production). See firmware/README.md for how to get the certificate.
#define SUPABASE_ROOT_CA   nullptr

// ---------- Identity ----------
// Must match this board's row in the Supabase devices table. The building is
// set on that row, so the board does not send it.
#define DEVICE_ID    "ESP-001"
#define DEVICE_KEY   "per-device-secret-from-the-devices-table"

// ---------- Sensor wiring ----------
// Digital wet/dry output (the DO pin on most LM393 water/rain sensor boards).
// Set USE_DIGITAL_SENSOR to 0 if your sensor has no digital output.
#define USE_DIGITAL_SENSOR  1
#define WET_PIN             27
// Most LM393 boards pull DO LOW when wet. Set to 0 if yours goes HIGH when wet.
#define WET_ACTIVE_LOW      1

// Analog level output (AO pin). Must be an ADC1 pin (GPIO 32-39) because
// ADC2 pins stop working while Wi-Fi is on. Set USE_ANALOG_SENSOR to 0 to skip.
#define USE_ANALOG_SENSOR   1
#define LEVEL_PIN           34
// Raw ADC readings (0-4095) for a fully dry and a fully wet sensor.
// Open the Serial Monitor at 115200 and read the "raw=" values to calibrate.
// Many sensors read HIGH when dry and LOW when wet; the code handles either order.
#define LEVEL_RAW_DRY       4095
#define LEVEL_RAW_WET       1200
// If there is no digital sensor, the node counts as wet at or above this level (%).
#define WET_LEVEL_THRESHOLD 30

// Status LED (on while wet). Set to -1 to disable. GPIO 2 is the onboard LED on most DevKits.
#define STATUS_LED_PIN      2

// ---------- Timing ----------
#define HEARTBEAT_INTERVAL_MS   (5UL * 60UL * 1000UL)  // heartbeat every 5 minutes
#define WET_DEBOUNCE_MS         2000UL                 // wet/dry must hold this long to count
#define SAMPLE_INTERVAL_MS      200UL                  // how often the sensor is read
#define LEVEL_CHANGE_PCT        10                     // also post when level moves this much...
#define LEVEL_MIN_POST_GAP_MS   30000UL                // ...but at most once every 30 s

#define USB_LIVE_INTERVAL_MS    500                    // reading printed for the website's USB live preview, 0 for off

// ---------- Time ----------
#define NTP_SERVER_1  "pool.ntp.org"
#define NTP_SERVER_2  "time.google.com"
