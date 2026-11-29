-- Aqua Sentinel: live ESP water-sensor readings
--
-- Devices never write to sensor_readings directly. Each ESP board is registered
-- in public.devices with a secret key, and posts readings through the
-- ingest_sensor_reading() RPC using the public anon key plus that secret.
-- The building a reading belongs to comes from the device registration, so a
-- board cannot claim to be in another building.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Devices
-- ---------------------------------------------------------------------------
create table if not exists public.devices (
  device_id       text primary key check (char_length(device_id) between 1 and 64),
  building_id     text not null check (char_length(building_id) between 1 and 64),
  label           text,
  device_key_hash text not null,           -- sha256 hex of the device secret
  last_seen_at    timestamptz,
  created_at      timestamptz not null default now()
);

alter table public.devices enable row level security;

-- Signed-in dashboard users can list devices, but never see the key hash.
revoke all on public.devices from anon, authenticated;
grant select (device_id, building_id, label, last_seen_at, created_at)
  on public.devices to authenticated;

drop policy if exists "devices readable by signed-in users" on public.devices;
create policy "devices readable by signed-in users"
  on public.devices for select
  to authenticated
  using (true);

-- ---------------------------------------------------------------------------
-- Sensor readings
-- ---------------------------------------------------------------------------
create table if not exists public.sensor_readings (
  id          bigint generated always as identity primary key,
  device_id   text not null references public.devices (device_id) on delete cascade,
  building_id text not null,
  wet         boolean not null,
  level       integer check (level is null or level >= 0),  -- raw analog value (ESP32 ADC 0-4095), null for digital-only sensors
  "timestamp" timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

create index if not exists sensor_readings_building_ts_idx
  on public.sensor_readings (building_id, "timestamp" desc);
create index if not exists sensor_readings_device_ts_idx
  on public.sensor_readings (device_id, "timestamp" desc);

alter table public.sensor_readings enable row level security;

-- Read-only for signed-in users. No insert/update/delete policies: writes only
-- happen through ingest_sensor_reading() below (or the service role).
revoke all on public.sensor_readings from anon, authenticated;
grant select on public.sensor_readings to authenticated;

drop policy if exists "sensor readings readable by signed-in users" on public.sensor_readings;
create policy "sensor readings readable by signed-in users"
  on public.sensor_readings for select
  to authenticated
  using (true);

-- ---------------------------------------------------------------------------
-- Ingest RPC (called by the ESP firmware)
--   POST /rest/v1/rpc/ingest_sensor_reading
--   {"p_device_id":"ESP-001","p_device_key":"...","p_wet":true,"p_level":1234}
-- ---------------------------------------------------------------------------
create or replace function public.ingest_sensor_reading(
  p_device_id  text,
  p_device_key text,
  p_wet        boolean,
  p_level      integer default null,
  p_timestamp  timestamptz default null
)
returns bigint
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_building_id text;
  v_ts          timestamptz;
  v_id          bigint;
begin
  select d.building_id
    into v_building_id
    from public.devices d
   where d.device_id = p_device_id
     and d.device_key_hash = encode(extensions.digest(coalesce(p_device_key, ''), 'sha256'), 'hex');

  if v_building_id is null then
    raise exception 'invalid device credentials' using errcode = '28000';
  end if;

  if p_wet is null then
    raise exception 'p_wet is required' using errcode = '22004';
  end if;

  -- Trust the device clock only if it is plausible (no NTP gives 1970 dates).
  v_ts := coalesce(p_timestamp, now());
  if v_ts > now() + interval '5 minutes' or v_ts < now() - interval '7 days' then
    v_ts := now();
  end if;

  insert into public.sensor_readings (device_id, building_id, wet, level, "timestamp")
  values (p_device_id, v_building_id, p_wet, p_level, v_ts)
  returning id into v_id;

  update public.devices set last_seen_at = now() where device_id = p_device_id;

  return v_id;
end;
$$;

revoke all on function public.ingest_sensor_reading(text, text, boolean, integer, timestamptz) from public;
grant execute on function public.ingest_sensor_reading(text, text, boolean, integer, timestamptz) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: stream new rows to the dashboard
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'sensor_readings'
  ) then
    alter publication supabase_realtime add table public.sensor_readings;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Registering a device (run in the SQL editor; pick your own secret):
--
--   insert into public.devices (device_id, building_id, label, device_key_hash)
--   values ('ESP-001', 'BLD-102', 'Block C level 3 washroom',
--           encode(extensions.digest('change-me-long-random-secret', 'sha256'), 'hex'));
-- ---------------------------------------------------------------------------
