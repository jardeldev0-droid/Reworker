create schema gis;
create extension postgis with schema gis;
grant usage on schema gis to reworker_backend;

alter table public.addresses
 add column latitude double precision check(latitude between -90 and 90),
 add column longitude double precision check(longitude between -180 and 180),
 add column geocoded_at timestamptz,
 add column location gis.geography(Point,4326) generated always as
 (gis.st_setsrid(gis.st_makepoint(longitude,latitude),4326)::gis.geography) stored,
 add constraint address_geo_pair check (num_nonnulls(latitude,longitude,geocoded_at) in (0,3));

create table public.professional_service_areas (
 id uuid primary key default gen_random_uuid(),
 professional_id uuid not null references public.professional_profiles(id) on delete cascade,
 city text not null check(length(trim(city)) between 2 and 100),
 state text not null check(state ~ '^[A-Z]{2}$'),
 latitude numeric(5,2) not null check(latitude between -90 and 90),
 longitude numeric(6,2) not null check(longitude between -180 and 180),
 center_location gis.geography(Point,4326) generated always as
 (gis.st_setsrid(gis.st_makepoint(longitude::float8,latitude::float8),4326)::gis.geography) stored,
 radius_km integer not null check(radius_km between 1 and 50),
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(professional_id,latitude,longitude)
);
create index service_centers_gist on public.professional_service_areas using gist(center_location) where is_active;
create trigger area_touch before update on public.professional_service_areas
 for each row execute function public.reworker_touch_updated_at();
alter table public.professional_service_areas enable row level security;
revoke all on public.professional_service_areas from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.professional_service_areas to reworker_backend;
create policy area_backend on public.professional_service_areas for all to reworker_backend using(true) with check(true);
