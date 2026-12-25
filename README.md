Aqua Sentinel
Smart water leak detection and repair for a university campus.

Aqua Sentinel is a web dashboard with an ESP32 water sensor. It spots leaks early, shows which building needs a plumber first, and checks that the leak really stopped after the repair.

live demo: https://aqua-sentinel-pink.vercel.app/

Contents
The problem
How it works
Who uses it
Run it on your computer
Connect an ESP32
Project structure
Tech stack

The problem
A cracked underground pipe or a broken toilet tank can leak for weeks. Nobody notices it during the day, and at night the water keeps running while everyone is asleep. By the time the bill arrives, thousands of litres of clean water are gone.

How it works
Watch. Hourly water meter readings show how much each building uses. ESP32 sensors report when a floor or pipe is wet.
Alert. Unusual water use or a wet sensor raises an alert.
Rank. Every building gets a priority score, so the most urgent leak is at the top.
Repair. A plumber is sent, records the fix and marks the job as done.
Check. Water use before and after the repair is compared to confirm that the leak stopped.
The demo uses sample meter readings for 5 buildings, modelled on Universiti Malaya. ESP32 readings are real once you connect a board.

Who uses it
Role	What they do
Facility admin	Sees water use and open leaks, sends plumbers, and follows each leak until it is closed.
Repair worker	Visits the building, fixes the problem and records what was replaced.
Resident	Reports a leaking tap, shower or toilet, and follows the repair.
You can open the demo as any of the three from the sign-in page.

Run it on your computer
You need Node.js 18, 20, or 22 and later.

git clone https://github.com/shunisme/aqua-sentinel.git
cd aqua-sentinel
npm install
npm run dev
Then open http://localhost:3000. The demo works without any other setup.

Command	What it does
npm run dev	Starts the site for development
npm run build	Checks the types and builds the site into dist/
npm run preview	Serves the built site
Connect an ESP32
There are two ways to connect a board:

USB	Wi-Fi
Best for	Trying a sensor quickly	Leaving a sensor in a building
Needs	Chrome or Edge on a computer	A Supabase project and an account
Firmware	firmware/usb_test	firmware/aqua_sentinel_node
Option 1: USB
Wire the sensor to the ESP32:

Sensor	ESP32
VCC	3V3
GND	GND
AO (or S)	GPIO 34
Upload firmware/usb_test/usb_test.ino with the Arduino IDE, then close the Serial Monitor.

On the website, open Live preview, press Connect your ESP32 and pick the port.

The 3D model now shows your board's own readings. The full firmware from option 2 works over USB too. No board? Open Leak demo instead.

Option 2: Wi-Fi with Supabase
1. Create the tables. Run supabase/migrations/20261129000000_sensor_readings.sql in the Supabase SQL editor, or use supabase db push.

2. Register the board. Give each board its own secret. The building_id must match a building in the dashboard.

insert into public.devices (device_id, building_id, label, device_key_hash)
values ('ESP-001', 'BLD-102', 'Block C level 3 washroom',
        encode(extensions.digest('a-long-random-secret', 'sha256'), 'hex'));
3. Set up the board. Follow the firmware guide for wiring, Wi-Fi settings and upload.

4. Connect the website. Copy .env.example to .env, fill in your Supabase URL and anon key, and restart npm run dev. You can also enter them on the sign-in page.

5. Sign in with a Supabase account. The last 24 hours of readings load, and new ones appear live. Demo logins do not show Supabase readings.

What the board sends

POST {SUPABASE_URL}/rest/v1/rpc/ingest_sensor_reading
apikey: <anon key>
Authorization: Bearer <anon key>
Content-Type: application/json

{"p_device_id":"ESP-001","p_device_key":"a-long-random-secret","p_wet":true,"p_level":1234}
p_level is the raw sensor value from 0 to 4095, or null.
p_timestamp is optional.
Calibration and offline boards

The raw value is high when dry (4095) and low when covered (1200). The website turns it into 0 to 100%.
If you calibrate a board, change LEVEL_RAW_DRY and LEVEL_RAW_WET in both src/services/sensorFeed.ts and the board's config.h.
Boards check in every 5 minutes. After 11 minutes of silence, a board shows as offline.
Security: a board can only send readings through one function that checks its secret. It cannot read data or choose its building. Only signed-in users can see readings.

Project structure
firmware/              ESP32 sketches and the firmware guide
supabase/migrations/   Database tables and the function boards send to
src/components/        Pages and interface parts
src/services/          Leak detection, priority score, repair check, sensor data
src/context/           Shared app state
scripts/               Standalone check of the leak rules
Tech stack
Website: React, TypeScript, Vite, Tailwind CSS
Charts and 3D: Recharts, three.js
Icons: Lucide
Accounts and live data: Supabase
Hardware: ESP32 with a water sensor, programmed in Arduino
Hosting: Vercel
