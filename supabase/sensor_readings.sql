-- Tables read by the Sensors dashboard (src/services/sensorFeed.ts).
-- Run once in the Supabase SQL editor.

-- One row per heartbeat. Each ESP sensor inserts a row every 30 seconds.
-- A sensor with no row for 2 minutes shows as offline.
create table if not exists public.sensor_readings (
  id          bigint generated always as identity primary key,
  device_id   text        not null,              -- e.g. esp-3c61a8, from the board's MAC
  building_id text        not null,              -- matches the building IDs in the app, e.g. BLD-102
  wet         boolean     not null,              -- firmware's own wet/dry decision
  level       real        not null check (level between 0 and 100), -- sensor reading scaled to 0-100
  rssi        integer,                           -- Wi-Fi signal in dBm, optional
  timestamp   timestamptz not null default now()
);

create index if not exists sensor_readings_device_time on public.sensor_readings (device_id, timestamp desc);
create index if not exists sensor_readings_time on public.sensor_readings (timestamp desc);

-- Optional: human labels for each sensor, shown instead of the device ID.
create table if not exists public.sensor_devices (
  device_id   text primary key,
  building_id text not null,
  label       text                               -- e.g. 'Riser cupboard, level 3'
);

-- The dashboard reads with the anon key, and the boards insert with it.
alter table public.sensor_readings enable row level security;
alter table public.sensor_devices  enable row level security;

create policy "dashboard reads readings" on public.sensor_readings for select using (true);
create policy "sensors insert readings"  on public.sensor_readings for insert with check (true);
create policy "dashboard reads devices"  on public.sensor_devices  for select using (true);

-- Live updates on the dashboard.
alter publication supabase_realtime add table public.sensor_readings;
