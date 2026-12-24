# Aqua Sentinel ESP32 firmware

An Arduino sketch for an ESP32 with a water sensor. It sends a reading to
Supabase when the sensor turns wet or dry, when the water level changes a lot,
and a heartbeat every 5 minutes so the dashboard can tell the node is online.

## What you need

- An ESP32 DevKit (any ESP32 board supported by the Arduino ESP32 core 2.x or 3.x)
- A water / rain sensor board with an LM393 comparator (pins VCC, GND, DO, AO),
  or any sensor with a digital wet/dry output and/or an analog output
- Arduino IDE 2 with the "esp32 by Espressif Systems" board package installed.
  No extra libraries are needed.

## Wiring

| Sensor pin | ESP32 pin            | Notes                                         |
|------------|----------------------|-----------------------------------------------|
| VCC        | 3V3                  | Use 3.3 V, not 5 V, so AO never exceeds 3.3 V |
| GND        | GND                  |                                               |
| DO         | GPIO 27 (`WET_PIN`)  | Digital wet/dry                               |
| AO         | GPIO 34 (`LEVEL_PIN`)| Must be GPIO 32-39 (ADC1 works with Wi-Fi on)  |

Turn the blue potentiometer on the sensor board to set how wet it must be
before DO switches. The onboard LED (GPIO 2) lights while the sensor is wet.

You can use just DO or just AO: set `USE_DIGITAL_SENSOR` or `USE_ANALOG_SENSOR`
to `0` in `config.h`. With only AO, the node counts as wet at
`WET_LEVEL_THRESHOLD` percent.

## Setup

1. Register the board in the Supabase `devices` table (device id, its secret
   key, and the building it is in). See `supabase/migrations/`.
2. Copy `aqua_sentinel_node/config.example.h` to `aqua_sentinel_node/config.h`.
   `config.h` is gitignored, so your secrets stay on your computer.
3. Fill in `WIFI_SSID`, `WIFI_PASSWORD`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
   `DEVICE_ID` and `DEVICE_KEY`.
4. Open `aqua_sentinel_node/aqua_sentinel_node.ino` in Arduino IDE, choose your
   ESP32 board and port, and upload.
5. Open the Serial Monitor at 115200 baud. You should see the Wi-Fi connect and
   `[http] 200 sent boot ...`.

### Seeing the board in the website over USB

The sketch also prints `[live] wet=... level=... raw=...` twice a second
(`USB_LIVE_INTERVAL_MS`). With the board plugged in and the Serial Monitor
closed, open Live preview on the website and press "Connect your ESP32".
To try a sensor without any Wi-Fi or Supabase setup, upload
`usb_test/usb_test.ino` instead.

### Calibrating the analog level

Each reading prints `raw=` in the Serial Monitor. Note the value with the sensor
dry and fully wet, and put them in `LEVEL_RAW_DRY` and `LEVEL_RAW_WET`. These
are only used on the board to decide when the level has changed enough to send;
the server always gets the raw value.

## What gets sent

`POST {SUPABASE_URL}/rest/v1/rpc/ingest_sensor_reading`

```json
{"p_device_id":"ESP-001","p_device_key":"...","p_wet":true,"p_level":1500,"p_timestamp":"2026-11-29T14:30:00Z"}
```

- `p_level` is the raw ADC reading (0-4095), or `null` without an analog sensor.
- `p_timestamp` is left out until the board has synced its clock over NTP; the
  server then uses its own time.
- The building comes from the device's row in the `devices` table.

When it sends:

| When                                        | How often                       |
|---------------------------------------------|---------------------------------|
| Boot                                        | Once                            |
| Wet/dry changes and holds for 2 s            | Every change                    |
| Level moves 10 % or more                     | At most every 30 s              |
| Heartbeat                                   | 5 min after the last send       |

If Wi-Fi or Supabase is down, readings wait in a 16-slot queue and are retried
with backoff (2 s doubling to 60 s), oldest first, with their original capture
time. A 4xx answer such as `invalid device credentials` is not retried; check
the serial log.

## Security notes

- The anon key is public by design. The device can only call the RPC, which
  checks the per-device key, so a leaked key affects one board and can be
  revoked in the `devices` table.
- By default the HTTPS connection is encrypted but does not verify Supabase's
  certificate (`SUPABASE_ROOT_CA nullptr`). For production, paste the root CA
  PEM for your Supabase domain into `SUPABASE_ROOT_CA` (export it from your
  browser's certificate viewer, or `openssl s_client -showcerts -connect
  your-project-ref.supabase.co:443`).
