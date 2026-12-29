-- ============================================================
-- Migration V2: Multi-Device Support (key_devices + max_devices)
-- Paste this into Supabase -> SQL Editor -> Run
-- Safe to run multiple times (idempotent)
-- ============================================================

alter table public.license_keys
  add column if not exists max_devices integer not null default 1;

create table if not exists public.key_devices (
  id uuid primary key default gen_random_uuid(),
  key_id uuid not null references public.license_keys(id) on delete cascade,
  device_hash text not null,
  device_cookie_hash text not null,
  device_label text not null default 'Unknown Device',
  is_active boolean not null default true,
  last_ip text not null default '',
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_key_devices_key_id on public.key_devices (key_id);
create index if not exists idx_key_devices_hash on public.key_devices (key_id, device_hash);

alter table public.key_devices enable row level security;

-- Migrate any previously locked single devices into key_devices
insert into public.key_devices (
  key_id,
  device_hash,
  device_cookie_hash,
  device_label,
  is_active,
  last_ip,
  first_seen_at,
  last_seen_at
)
select
  lk.id,
  coalesce(lk.device_hash, ''),
  coalesce(lk.device_cookie_hash, ''),
  coalesce(lk.device_label, 'Device'),
  true,
  coalesce(lk.last_ip, ''),
  coalesce(lk.device_locked_at, now()),
  coalesce(lk.last_seen_at, now())
from public.license_keys lk
where (lk.device_hash is not null or lk.device_cookie_hash is not null)
  and not exists (
    select 1 from public.key_devices kd where kd.key_id = lk.id
  );
