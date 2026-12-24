## Aqua Sentinel, a Smart Water Leak Detection & Repair Platform

Live demo: https://aqua-sentinel-pink.vercel.app/

Welcome to **Aqua Sentinel**! This is a simple and smart web dashboard that helps a university campus (like Universiti Malaya) track water usage, spot hidden leaks and send plumbers to fix pipes before a huge amount of water is wasted

---

## What Problem Does This Solve?

Think about an underground pipe crack or a broken toilet tank that constantly trickles water.
- No one sees it during the day.
- At night, when everyone is asleep, water is still gushing away.
- By the end of the month, the school gets a massive water bill, and thousands of litres of clean water are wasted.

**Aqua Sentinel fixes this!** It reads smart water meters across 20 campus buildings every hour. If water usage is abnormal (like lots of water running at 3:00 AM), it sends data and tells the maintenance crew which building needs help first and checks if the leak really stopped after it is fixed.

---

## Roles

You can switch between 3 different perspectives anytime:

1.  **Facility Admin 
   - Oversee the buildings, total water used today and active leak alerts.
   - Looks at a list of buildings sorted from critical to low so they know where to send plumbers first.
   - Follows each leak on one page, **Leaks and repairs**: needs a plumber, plumber sent, needs repair, closed.

2.  **Repair Worker 
   - Visits the building and fix the problem.
   - Record what was replaced and marks the job as done.

3.  **Hostel Resident 
   - Sees if their hostel's water is healthy or has an ongoing repair.
   - Reports a leaking tap, shower, or toilet right from their phone.
   - Tracks whether their report was received and when a worker is coming.

---

## How Does It Spot Leaks?

### 1. The Spike
- **What it means:** A building suddenly uses 2x or 3x more water in an hour than it usually does.
- **Example:** A cooling tower valve gets stuck wide open and floods 1,300 litres in one hour!

### 2. The Priority Score (1 to 100)
If 5 different buildings have leaks, which one should the plumber visit first?
Aqua Sentinel gives each issue a score from **1 (Minor)** to **100 (Emergency)** based on:
- **How much water is being wasted** (40% weight — bigger leak = higher priority)
- **How long it has been leaking** (25% weight — continuous leaks damage walls)
- **How dangerous it is** (20% weight — Critical vs Low)
- **How sure the data is** (15% weight — multiple meter checks)

The list runs from critical to low, and the highest score comes first within each level. A building is never ranked lower than its worst open alert.

### 3. The Wet Sensor (live ESP readings)
- **What it means:** An ESP water sensor on the floor or under a pipe reports **wet**.
- **What happens:** That is physical proof of water, so it becomes a **Critical** alert immediately and the building is ranked Critical, no litres needed. Consecutive wet readings from one sensor count as one alert until it reports dry again.

---

## Try Your Own ESP32 in the Live Preview (USB)

No Wi-Fi or account needed. Works in browsers that can read USB serial ports, such as Chrome and Edge on a computer.

1. Wire the sensor: VCC to 3V3, GND to GND, AO (or S) to GPIO 34.
2. Upload `firmware/usb_test/usb_test.ino`, or use the full firmware.
3. Open **Live preview**, press **Connect your ESP32** and pick the port. Close the Serial Monitor first.

The 3D model then shows the board's own readings: wet or dry, water level, raw value and last message. Without a board, use **Leak demo**. A wet sensor also shows up under Sensors and Leaks and repairs in that browser.

---

## Live Sensor Setup (Supabase)

1. Run `supabase/migrations/20261129000000_sensor_readings.sql` in your Supabase project (SQL editor, or `supabase db push`). It creates `devices` and `sensor_readings`, turns on row level security, adds the table to Realtime, and creates the `ingest_sensor_reading` function.
2. Register each ESP board with its own secret (the `building_id` must match a building id in the dashboard, e.g. `BLD-102`):
   ```sql
   insert into public.devices (device_id, building_id, label, device_key_hash)
   values ('ESP-001', 'BLD-102', 'Block C level 3 washroom',
           encode(extensions.digest('a-long-random-secret', 'sha256'), 'hex'));
   ```
3. The board posts readings with the public anon key plus its secret:
   ```
   POST {SUPABASE_URL}/rest/v1/rpc/ingest_sensor_reading
   apikey: <anon key>
   Authorization: Bearer <anon key>
   {"p_device_id":"ESP-001","p_device_key":"a-long-random-secret","p_wet":true,"p_level":1234}
   ```
   `p_level` is the raw analog value (0-4095) or null; `p_timestamp` is optional.
4. Sign in to the dashboard with a Supabase account. Readings from the last 24 hours load, new ones stream in live, and a wet reading raises a Critical alert. Guest/demo logins keep using demo data.

Security: devices can only write through the function (they cannot read anything or pick their building), and only signed-in users can read readings.

---

## Pages

- `/` is the public site. It has a **Leak demo**, a 3D model of the under-sink prototype: a pipe joint leaks, water reaches the sensor, the ESP32 posts the reading and the dashboard raises the alert. The demo uses the firmware's own numbers (200 ms sampling, 2 s settle time, raw 4095 when dry and 1200 when covered). Only the water is sped up. Next to it, **Live preview** shows an ESP32 connected by USB on the same model.
- `/signin` signs in with Supabase or opens the demo as any role.
- `/app` is the dashboard. **Sensors** shows every board: dry, wet or offline, its level, a 24 hour trace and state changes. **Live preview** shows a real board on the 3D model, by USB or, once you are signed in, by Wi-Fi. **Leak demo** is the made-up leak.

The dashboard converts raw sensor values to 0 to 100% with `LEVEL_RAW_DRY` and `LEVEL_RAW_WET` in `src/services/sensorFeed.ts`. They match `firmware/aqua_sentinel_node/config.example.h`, so if you calibrate a board, change both. A board shows as offline after 11 minutes, which is two missed 5 minute heartbeats.

---

## Tech Stack

- **React & Vite**
- **TypeScript**
- **Tailwind CSS**
- **Recharts**
- **three.js** (live preview)
- **Lucide Icons**
- **Supabase**

