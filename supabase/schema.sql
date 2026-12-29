-- ============================================================
-- ConanStore Protected E-book Reader (dawra-digital)
-- Paste this into Supabase -> SQL Editor -> Run
-- ============================================================

create extension if not exists "pgcrypto";

-- 1) License Keys table (supports 1 or multiple devices via max_devices)
create table if not exists public.license_keys (
  id uuid primary key default gen_random_uuid(),
  license_key text not null unique,
  buyer_name text not null,
  buyer_phone text not null default '',
  notes text not null default '',
  max_devices integer not null default 1,
  is_active boolean not null default true,
  device_hash text,
  device_cookie_hash text,
  device_label text,
  device_locked_at timestamptz,
  last_seen_at timestamptz,
  last_ip text,
  created_at timestamptz not null default now()
);

-- 1b) Authorized devices per key (multi-device tracking + per-device block/kick)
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

-- 2) Pending Device Transfer Requests
create table if not exists public.device_requests (
  id uuid primary key default gen_random_uuid(),
  key_id uuid not null references public.license_keys(id) on delete cascade,
  new_device_hash text not null,
  new_device_cookie_hash text not null,
  new_device_label text not null default 'Unknown Device',
  request_ip text not null default '',
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- 3) Active Book Metadata (singleton row id = 1)
create table if not exists public.book_settings (
  id integer primary key default 1 check (id = 1),
  title text not null default 'الدليل الشامل لتجارة المنتجات الرقمية في الجزائر',
  subtitle text not null default 'الإصدار الاحترافي V2 PRO — قراءة محمية مع تحديثات مستمرة',
  version text not null default 'v1',
  storage_path text not null default 'guide-latest.pdf',
  updated_at timestamptz not null default now()
);

insert into public.book_settings (id, title, subtitle, version, storage_path)
values (
  1,
  'الدليل الشامل لتجارة المنتجات الرقمية في الجزائر',
  'الإصدار الاحترافي V2 PRO — قراءة محمية مع تحديثات مستمرة',
  'v1',
  'guide-latest.pdf'
)
on conflict (id) do nothing;

-- 4) Access & Security Audit Logs
create table if not exists public.access_logs (
  id uuid primary key default gen_random_uuid(),
  key_id uuid references public.license_keys(id) on delete set null,
  event text not null,
  ip text not null default '',
  device_label text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_license_keys_key on public.license_keys (license_key);
create index if not exists idx_device_requests_status on public.device_requests (status, created_at desc);
create index if not exists idx_access_logs_key on public.access_logs (key_id, created_at desc);

-- Lock down all tables from anonymous client access (API routes use SUPABASE_SERVICE_ROLE_KEY)
alter table public.license_keys enable row level security;
alter table public.key_devices enable row level security;
alter table public.device_requests enable row level security;
alter table public.book_settings enable row level security;
alter table public.access_logs enable row level security;

-- Create a PRIVATE Storage bucket named "books" (no public access!)
insert into storage.buckets (id, name, public)
values ('books', 'books', false)
on conflict (id) do update set public = false;
