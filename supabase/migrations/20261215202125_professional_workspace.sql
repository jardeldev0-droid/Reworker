create extension if not exists btree_gist with schema extensions;
set local search_path=public,extensions,pg_catalog;
alter table public.professional_profiles
 add column primary_category_id uuid references public.service_categories(id),
 add column onboarding_step smallint not null default 1 check(onboarding_step between 1 and 7),
 add column review_requested_at timestamptz,
 add column disabled_at timestamptz,
 add column safety_approved_at timestamptz;
alter table public.professional_services add column pricing text not null default 'STARTING'
 check(pricing in ('STARTING','HOURLY','FIXED','QUOTE'));
alter table public.professional_availability add constraint weekly_no_overlap
 exclude using gist(professional_id with =, weekday with =,
 tsrange(date '2000-01-01'+start_time,date '2000-01-01'+end_time,'[)') with &&);
create table public.professional_availability_exceptions(
 id uuid primary key default gen_random_uuid(),
 professional_id uuid not null references public.professional_profiles(id) on delete cascade,
 day date not null, start_time time not null, end_time time not null,
 type text not null check(type in ('UNAVAILABLE','EXTRA_AVAILABILITY')),
 reason text check(length(reason)<=200),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(start_time<end_time),
 exclude using gist(professional_id with =,tsrange(day+start_time,day+end_time,'[)') with &&));
create index professional_exceptions_day on public.professional_availability_exceptions(professional_id,day);
create index professional_catalog_order on public.professional_profiles(display_name,id) where is_published and safety_approved_at is not null;
create index professional_primary_category on public.professional_profiles(primary_category_id);
create index portfolio_position on public.professional_portfolios(professional_id,sort_order);
create trigger exception_stamp before update on public.professional_availability_exceptions for each row execute function public.reworker_touch_updated_at();
alter table public.professional_availability_exceptions enable row level security;
revoke all on public.professional_availability_exceptions from public,anon,authenticated;
grant select,insert,delete,update(day,start_time,end_time,type,reason) on public.professional_availability_exceptions to reworker_backend;
create policy exceptions_backend on public.professional_availability_exceptions to reworker_backend using(true) with check(true);
revoke insert on public.professional_profiles from reworker_backend;
grant insert(user_id,display_name,bio,experience_years,hourly_rate,service_city,service_state,availability_status) on public.professional_profiles to reworker_backend;
grant update(primary_category_id,onboarding_step,review_requested_at,disabled_at) on public.professional_profiles to reworker_backend;
create schema rw_pro;
revoke all on schema rw_pro from public,anon,authenticated;
grant usage on schema rw_pro to reworker_backend;
create table rw_pro.media_cleanup(bucket text check(bucket in ('professional-portfolios','account-avatars')),path text,due timestamptz not null default now()+interval '1 hour',primary key(bucket,path));
create index media_cleanup_due on rw_pro.media_cleanup(due);
alter table rw_pro.media_cleanup enable row level security;
create policy media_backend on rw_pro.media_cleanup to reworker_backend using(true) with check(true);
grant select,insert,delete on rw_pro.media_cleanup to reworker_backend;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('account-avatars','account-avatars',false,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
