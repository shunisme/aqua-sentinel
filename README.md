# Aqua Sentinel

**Smart water leak detection and repair for a university campus.**

Aqua Sentinel is a web dashboard with an ESP32 water sensor. It spots leaks early, shows which building needs a plumber first, and checks that the leak really stopped after the repair.

**[Open the live demo](https://aqua-sentinel-pink.vercel.app/)** (no account needed)

## Contents

- [The problem](#the-problem)
- [How it works](#how-it-works)
- [Who uses it](#who-uses-it)
- [Run it on your computer](#run-it-on-your-computer)
- [Connect an ESP32](#connect-an-esp32)
- [How leaks are found](#how-leaks-are-found)
- [Pages](#pages)
- [Project structure](#project-structure)
- [Tech stack](#tech-stack)

## The problem

A cracked underground pipe or a broken toilet tank can leak for weeks. Nobody notices it during the day, and at night the water keeps running while everyone is asleep. By the time the bill arrives, thousands of litres of clean water are gone.

## How it works

1. **Watch.** Hourly water meter readings show how much each building uses. ESP32 sensors report when a floor or pipe is wet.
2. **Alert.** Unusual water use or a wet sensor raises an alert.
3. **Rank.** Every building gets a priority score, so the most urgent leak is at the top.
4. **Repair.** A plumber is sent, records the fix and marks the job as done.
5. **Check.** Water use before and after the repair is compared to confirm that the leak stopped.

The demo uses sample meter readings for 5 buildings, modelled on Universiti Malaya. ESP32 readings are real once you [connect a board](#connect-an-esp32).

## Who uses it

| Role | What they do |
| --- | --- |
| **Facility admin** | Sees water use and open leaks, sends plumbers, and follows each leak until it is closed. |
| **Repair worker** | Visits the building, fixes the problem and records what was replaced. |
| **Resident** | Reports a leaking tap, shower or toilet, and follows the repair. |

You can open the demo as any of the three from the sign-in page.

## Run it on your computer

You need [Node.js](https://nodejs.org/) 18, 20, or 22 and later.

```bash
git clone https://github.com/shunisme/aqua-sentinel.git
cd aqua-sentinel
npm install
npm run dev
```

Then open http://localhost:3000. The demo works without any other setup.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the site for development |
| `npm run build` | Checks the types and builds the site into `dist/` |
| `npm run preview` | Serves the built site |

## Connect an ESP32

There are two ways to connect a board:

| | USB | Wi-Fi |
| --- | --- | --- |
| **Best for** | Trying a sensor quickly | Leaving a sensor in a building |
| **Needs** | Chrome or Edge on a computer | A Supabase project and an account |
| **Firmware** | `firmware/usb_test` | `firmware/aqua_sentinel_node` |

### Option 1: USB

1. Wire the sensor to the ESP32:

   | Sensor | ESP32 |
   | --- | --- |
   | VCC | 3V3 |
   | GND | GND |
   | AO (or S) | GPIO 34 |

2. Upload `firmware/usb_test/usb_test.ino` with the Arduino IDE, then close the Serial Monitor.
3. On the website, open **Live preview**, press **Connect your ESP32** and pick the port.

The 3D model now shows your board's own readings. The full firmware from option 2 works over USB too. No board? Open **Leak demo** instead.

### Option 2: Wi-Fi with Supabase

**1. Create the tables.** Run [`supabase/migrations/20261129000000_sensor_readings.sql`](supabase/migrations/20261129000000_sensor_readings.sql) in the Supabase SQL editor, or use `supabase db push`.

**2. Register the board.** Give each board its own secret. The `building_id` must match a building in the dashboard.

```sql
insert into public.devices (device_id, building_id, label, device_key_hash)
values ('ESP-001', 'BLD-102', 'Block C level 3 washroom',
        encode(extensions.digest('a-long-random-secret', 'sha256'), 'hex'));
```

**3. Set up the board.** Follow the [firmware guide](firmware/README.md) for wiring, Wi-Fi settings and upload.

**4. Connect the website.** Copy `.env.example` to `.env`, fill in your Supabase URL and anon key, and restart `npm run dev`. You can also enter them on the sign-in page.

**5. Sign in with a Supabase account.** The last 24 hours of readings load, and new ones appear live. Demo logins do not show Supabase readings.

<details>
<summary><b>What the board sends</b></summary>

```http
POST {SUPABASE_URL}/rest/v1/rpc/ingest_sensor_reading
apikey: <anon key>
Authorization: Bearer <anon key>
Content-Type: application/json

{"p_device_id":"ESP-001","p_device_key":"a-long-random-secret","p_wet":true,"p_level":1234}
```

- `p_level` is the raw sensor value from 0 to 4095, or `null`.
- `p_timestamp` is optional.

</details>

<details>
<summary><b>Calibration and offline boards</b></summary>

- The raw value is high when dry (4095) and low when covered (1200). The website turns it into 0 to 100%.
- If you calibrate a board, change `LEVEL_RAW_DRY` and `LEVEL_RAW_WET` in both `src/services/sensorFeed.ts` and the board's `config.h`.
- Boards check in every 5 minutes. After 11 minutes of silence, a board shows as offline.

</details>

**Security:** a board can only send readings through one function that checks its secret. It cannot read data or choose its building. Only signed-in users can see readings.

## How leaks are found

### Alerts

| Alert | Raised when |
| --- | --- |
| **Spike** | A building uses at least twice its normal amount in one hour, and at least 150 litres extra |
| **Overnight flow** | At least 80 litres an hour runs for 3 hours or more in a row, in the hours from 1 AM to 5 AM |
| **Repeated night use** | Night use is well above normal two nights in a row |
| **Wet sensor** | An ESP32 sensor reports water. This is always **Critical** |

Wet readings in a row from one sensor count as one alert until it is dry again.

### Priority score

Each building gets a score up to 100. A higher score means more urgent.

| What counts | Weight |
| --- | --- |
| How much extra water is used | 35% |
| How long it has been going on | 25% |
| How serious the alert is | 20% |
| How sure the readings are | 20% |

The list runs from critical to low, with the highest score first in each level. A building is never ranked lower than its worst open alert. Admins can change the weights and alert limits in **Settings**.

## Pages

| Address | What is there |
| --- | --- |
| `/` | Public home page with the **Leak demo** and **Live preview** |
| `/signin` | Sign in with Supabase, or open the demo as any role |
| `/app` | The dashboard. What you see depends on your role |

Main parts of the dashboard:

- **Leaks and repairs** follows each leak from alert to closed.
- **Sensors** shows whether each board is dry, wet or offline, with its last 24 hours.
- **Live preview** shows a real ESP32 on the 3D model.
- **Leak demo** plays a made-up leak on the same model, from dripping pipe to alert.

## Project structure

```text
firmware/              ESP32 sketches and the firmware guide
supabase/migrations/   Database tables and the function boards send to
src/components/        Pages and interface parts
src/services/          Leak detection, priority score, repair check, sensor data
src/context/           Shared app state
scripts/               Standalone check of the leak rules
```

## Tech stack

- **Website:** React, TypeScript, Vite, Tailwind CSS
- **Charts and 3D:** Recharts, three.js
- **Icons:** Lucide
- **Accounts and live data:** Supabase
- **Hardware:** ESP32 with a water sensor, programmed in Arduino
- **Hosting:** Vercel
