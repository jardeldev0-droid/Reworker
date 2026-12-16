-- Aplicar somente após validação em homologação. Nenhum login recebe o papel automaticamente.
create role reworker_reviewer nologin;
grant usage on schema rw_pro to reworker_reviewer;
alter table public.professional_profiles add column suspended_at timestamptz;

create table rw_pro.review_events (
  id bigint generated always as identity primary key,
  profile_id uuid not null,
  decision text not null check(decision in ('approve','reject','suspend')),
  reviewer text not null default session_user,
  reason text not null check(length(trim(reason)) between 5 and 400),
  decided_at timestamptz not null default now()
);
alter table rw_pro.review_events enable row level security;
revoke all on rw_pro.review_events from public,anon,authenticated,reworker_backend;

create function rw_pro.review(target uuid, action text, reason text)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare p public.professional_profiles%rowtype;
begin
  select * into strict p from public.professional_profiles where id=target for update;
  if action='approve' then
    -- Verificação e autorização de segurança são decisões separadas da revisão editorial.
    if p.review_requested_at is null or p.disabled_at is not null or p.suspended_at is not null
       or p.verification_status is distinct from 'VERIFIED' or p.safety_approved_at is null
       or nullif(trim(p.display_name),'') is null or nullif(trim(p.bio),'') is null
       or p.experience_years is null
       or not exists(select from public.users where id=p.user_id and is_active and role='PROFESSIONAL')
       or not exists(select from public.professional_services s join public.service_categories c on c.id=s.category_id
         where s.professional_id=target and s.category_id=p.primary_category_id and s.is_active and c.is_active
         and nullif(trim(s.description),'') is not null and (s.pricing='QUOTE' or s.base_price is not null))
       or not exists(select from public.professional_availability where professional_id=target)
       or not exists(select from public.professional_service_areas where professional_id=target and is_active)
    then raise exception 'Perfil sem os requisitos de aprovação'; end if;
    update public.professional_profiles set is_published=true,review_requested_at=null where id=target;
  elsif action in ('reject','suspend') then
    update public.professional_profiles set verification_status='REJECTED',safety_approved_at=null,
      suspended_at=case when action='suspend' then now() else suspended_at end,
      review_requested_at=null,is_published=false where id=target;
  else raise exception 'Decisão inválida'; end if;
  insert into rw_pro.review_events(profile_id,decision,reason) values(target,action,reason);
end $$;
revoke all on function rw_pro.review(uuid,text,text) from public,anon,authenticated,reworker_backend;
grant execute on function rw_pro.review(uuid,text,text) to reworker_reviewer;

create table rw_pro.privacy_requests (
 user_id uuid references public.users(id) on delete cascade,
 kind text check(kind in ('correction','deletion')),
 requested_at timestamptz not null default now(),
 primary key(user_id,kind)
);
alter table rw_pro.privacy_requests enable row level security;
revoke all on rw_pro.privacy_requests from public,anon,authenticated;
grant insert on rw_pro.privacy_requests to reworker_backend;
create policy request_insert on rw_pro.privacy_requests for insert to reworker_backend with check(true);
