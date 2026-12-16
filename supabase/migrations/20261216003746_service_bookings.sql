create schema rw_booking;
revoke all on schema rw_booking from public, anon, authenticated;
grant usage on schema rw_booking to reworker_backend;
set local search_path=rw_booking,public,extensions,pg_catalog;

create table service_requests(
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references rw_chat.synthetic_users,
 professional_id uuid not null references rw_chat.synthetic_users,
 profile_id uuid not null references public.professional_profiles,
 service_id uuid not null references public.professional_services,
 category_id uuid not null references public.service_categories,
 address_id uuid not null references public.addresses,
 title text not null, description text not null, snapshot jsonb not null,
 preferred_date date, preferred_period text,
 status text not null default 'PENDING' check(status in
 ('PENDING','ACCEPTED','REJECTED','QUOTE_SENT','QUOTE_ACCEPTED','SCHEDULED','IN_PROGRESS','AWAITING_CONFIRMATION','COMPLETED','CANCELLED','EXPIRED')),
 idempotency_key uuid not null, fingerprint text not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '72 hours',
 check(client_id<>professional_id), unique(client_id,idempotency_key),
 unique(id,client_id,professional_id), unique(id,profile_id)
);
create index client_requests on service_requests(client_id,created_at desc);
create index pro_requests on service_requests(professional_id,created_at desc);
create index pending_expiry on service_requests(expires_at) where status='PENDING';

-- The backend can add only links whose pair is derived from a request.
alter table rw_chat.request_links add constraint booking_participants
 foreign key(id,client_id,professional_id) references service_requests(id,client_id,professional_id) not valid;
do $$begin
 if not exists(select 1 from rw_chat.request_links) then
  alter table rw_chat.request_links validate constraint booking_participants;
 end if;
end$$;
grant insert on rw_chat.request_links to reworker_backend;

create table service_quotes(
 id uuid primary key default gen_random_uuid(),request_id uuid not null references service_requests,
 version int not null check(version>0),description text not null,
 labor numeric(12,2) not null check(labor>=0),materials numeric(12,2) not null check(materials>=0),
 extra numeric(12,2) not null check(extra>=0),
 total numeric(13,2) generated always as (labor+materials+extra) stored,
 duration int not null check(duration between 15 and 720),
 valid_until timestamptz not null,status text not null default 'PENDING'
 check(status in ('PENDING','ACCEPTED','REJECTED','SUPERSEDED','EXPIRED')),
 created_at timestamptz not null default now(),decided_at timestamptz,
 unique(request_id,version),unique(id,request_id,status)
);
create unique index current_quote on service_quotes(request_id) where status in ('ACCEPTED','PENDING');
create index quote_expiry on service_quotes(valid_until) where status='PENDING';
create table service_bookings(
 id uuid primary key default gen_random_uuid(),request_id uuid not null,profile_id uuid not null,
 quote_id uuid not null,quote_status text not null default 'ACCEPTED' check(quote_status='ACCEPTED'),
 foreign key(quote_id,request_id,quote_status) references service_quotes(id,request_id,status),
 foreign key(request_id,profile_id) references service_requests(id,profile_id),
 starts_at timestamptz not null,ends_at timestamptz not null,check(ends_at>starts_at),
 status text not null default 'CONFIRMED' check(status in ('CONFIRMED','IN_PROGRESS','AWAITING_CONFIRMATION','CANCELLED','COMPLETED','RESCHEDULED')),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 exclude using gist(profile_id with =,tstzrange(starts_at,ends_at,'[)') with &&)
 where (status in ('CONFIRMED','IN_PROGRESS','AWAITING_CONFIRMATION'))
);
create unique index one_active_booking on service_bookings(request_id) where status in ('CONFIRMED','IN_PROGRESS','AWAITING_CONFIRMATION');
create index request_bookings on service_bookings(request_id,created_at);
create table reschedules(
 id uuid primary key default gen_random_uuid(),booking_id uuid not null references service_bookings,
 actor uuid not null references public.users,starts_at timestamptz not null,
 status text not null default 'PENDING' check(status in ('PENDING','ACCEPTED','REJECTED','CANCELLED')),
 created_at timestamptz not null default now()
);
create unique index one_proposal on reschedules(booking_id) where status='PENDING';
create table service_status_history(
 event_id uuid primary key default gen_random_uuid(),request_id uuid not null references service_requests,
 previous_status text,new_status text not null,actor uuid references public.users,
 action text not null,reason text,created_at timestamptz not null default now()
);
create index history_by_request on service_status_history(request_id,created_at);
create table service_cancellations(
 request_id uuid primary key references service_requests, booking_id uuid references service_bookings,
 actor uuid not null references public.users, reason text not null,previous_status text not null,created_at timestamptz not null default now()
);
create table service_attachments(
 id uuid primary key default gen_random_uuid(),request_id uuid not null references service_requests,
 uploaded_by uuid not null references public.users,object_path text unique not null,
 file_size int not null check(file_size between 1 and 5242880), created_at timestamptz not null default now()
);
create index request_files on service_attachments(request_id);
create function rw_booking.validate_request() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if not exists(select 1 from public.professional_services s
 join public.professional_profiles p on p.id=s.professional_id
 join public.users u on u.id=new.client_id and u.role='CLIENT' and u.is_active
 join public.addresses a on a.user_id=u.id and a.id=new.address_id
 where s.id=new.service_id and s.category_id=new.category_id and s.is_active
 and p.id=new.profile_id and p.user_id=new.professional_id and p.is_published
 and p.disabled_at is null and p.safety_approved_at is not null and p.verification_status='VERIFIED')
 then raise exception 'invalid request participants' using errcode='23503'; end if;
 return new;
end$$;
create trigger check_request before insert on service_requests for each row execute function rw_booking.validate_request();
create function rw_booking.quote_final() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if old.status<>'PENDING' or new.status='PENDING' then
 raise exception 'quote already decided' using errcode='23514'; end if;
 return new;
end$$;
create trigger quote_final before update of status on service_quotes for each row execute function rw_booking.quote_final();
revoke execute on all functions in schema rw_booking from public,anon,authenticated;
create trigger touch_request before update on service_requests for each row execute function public.reworker_touch_updated_at();
create trigger touch_booking before update on service_bookings for each row execute function public.reworker_touch_updated_at();
revoke all on all tables in schema rw_booking from public,anon,authenticated,reworker_backend;
do $$declare t text;begin
 for t in select tablename from pg_tables where schemaname='rw_booking' loop
 execute format('alter table rw_booking.%I enable row level security',t);
 execute format('create policy backend_only on rw_booking.%I to reworker_backend using(true) with check(true)',t);
 end loop;
end$$;
grant select,insert on all tables in schema rw_booking to reworker_backend;
grant update(status) on service_requests,service_bookings,reschedules to reworker_backend;
grant update(status,decided_at) on service_quotes to reworker_backend;
grant delete on service_attachments to reworker_backend;
alter table rw_pro.media_cleanup drop constraint media_cleanup_bucket_check,
 add constraint media_cleanup_bucket_check check(bucket in ('professional-portfolios','account-avatars','service-request-attachments'));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('service-request-attachments','service-request-attachments',false,5242880,array['image/webp']);
