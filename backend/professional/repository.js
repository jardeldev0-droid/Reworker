import { summary } from "../bookings/repository.js";
import { fail, progress } from "./validation.js";
import { portfolio, avatars } from "./media.js";
import { allowed } from "../chat/routes.js";
export const services = (db, id) =>
  db.$queryRaw`select s.id,s.category_id,s.description,s.base_price::text,s.pricing,s.is_active,c.name from professional_services s join service_categories c on c.id=s.category_id where s.professional_id=${id}::uuid and c.is_active order by c.name`;
export const weekly = (db, id) =>
  db.$queryRaw`select weekday,left(start_time::text,5) as start,left(end_time::text,5) as end from professional_availability where professional_id=${id}::uuid order by weekday,start_time`;
export const exceptions = (db, id) =>
  db.$queryRaw`select id,day::text,left(start_time::text,5) as start,left(end_time::text,5) as end,type,reason from professional_availability_exceptions where professional_id=${id}::uuid order by day,start_time`;
export const areas = (db, id) =>
  db.$queryRaw`select id,city,state,latitude::float8 latitude,longitude::float8 longitude,radius_km as "radiusKm",is_active as "isActive" from professional_service_areas where professional_id=${id}::uuid order by created_at`;
export async function gallery(db, id, files) {
  const rows =
    await db.$queryRaw`select id,title,description,object_path from professional_portfolios where professional_id=${id}::uuid order by sort_order,id`;
  const urls = files
    ? await files.urls(
        portfolio,
        rows.map((r) => r.object_path),
      )
    : {};
  return rows.map(({ object_path, ...r }) => ({
    ...r,
    url: urls[object_path] ?? null,
  }));
}
export async function dashboard(db, id, files) {
  const [p] =
    await db.$queryRaw`select p.id,p.display_name,p.bio,p.experience_years,p.hourly_rate::text,p.primary_category_id,p.availability_status,p.verification_status,p.is_published,p.onboarding_step,to_jsonb(p)->>'suspended_at' as suspended_at,p.review_requested_at,p.disabled_at,p.safety_approved_at is not null and p.verification_status='VERIFIED' as eligible,u.avatar_url is not null as photo from professional_profiles p join users u on u.id=p.user_id where p.id=${id}::uuid`;
  if (!p) fail();
  const [s, w, e, a, g] = await Promise.all([
    services(db, id),
    weekly(db, id),
    exceptions(db, id),
    areas(db, id),
    gallery(db, id, files),
  ]);
  const activeArea = a.find((row) => row.isActive);
  const result = {
    service_city: activeArea?.city ?? null,
    service_state: activeArea?.state ?? null,
    ...p,
    services: s,
    week: w,
    exceptions: e,
    areas: a,
    portfolio: g,
  };
  return { ...result, progress: progress(result) };
}
export async function statistics(db, user, days) {
  let unread = null;
  if (await allowed(db, user)) {
    const [row] =
      await db.$queryRaw`select count(*)::int unread from rw_chat.conversation_participants a join rw_chat.messages m on m.conversation_id=a.conversation_id where a.user_id=${user}::uuid and m.seq>a.read_seq and m.sender_id is distinct from a.user_id and m.deleted_at is null`;
    unread = row.unread;
  }
  return { unread, ...(await summary(db, user, days)) };
}
export async function catalog(db, files, f, id = null) {
  const rows =
    await db.$queryRaw`select p.id,p.display_name,p.bio,p.availability_status,p.verification_status,p.experience_years,p.hourly_rate::text,p.primary_category_id,
 case when u.avatar_url like u.id::text||'/%' then u.avatar_url end as avatar,
 json_build_object('name',p.display_name) users,
 (select json_agg(json_build_object('city',a.city,'state',a.state) order by a.created_at) from professional_service_areas a where a.professional_id=p.id and a.is_active) as regions,
 json_agg(json_build_object('category_id',s.category_id,'description',s.description,'base_price',s.base_price::text,'pricing',s.pricing,'name',c.name) order by c.name) as professional_services
 from professional_profiles p join users u on u.id=p.user_id join professional_services s on s.professional_id=p.id join service_categories c on c.id=s.category_id
 where p.is_published and p.verification_status='VERIFIED' and p.safety_approved_at is not null and p.disabled_at is null and u.is_active and u.role='PROFESSIONAL' and p.display_name is not null and nullif(trim(p.bio),'') is not null and p.experience_years is not null
 and s.is_active and c.is_active and nullif(trim(s.description),'') is not null and (s.base_price is not null or s.pricing='QUOTE')
 and exists(select 1 from professional_availability w where w.professional_id=p.id)
 and exists(select 1 from professional_services x join service_categories k on k.id=x.category_id where x.professional_id=p.id and x.category_id=p.primary_category_id and x.is_active and k.is_active)
 and exists(select 1 from professional_service_areas a where a.professional_id=p.id and a.is_active and (${f.city ?? null}::text is null or lower(a.city)=lower(${f.city ?? null})) and (${f.state ?? null}::text is null or a.state=${f.state ?? null}))
 and (${id}::uuid is null or p.id=${id}::uuid)
 and (${f.category ?? null}::uuid is null or c.id=${f.category ?? null}::uuid)
 and (${f.availability ?? null}::text is null or p.availability_status=${f.availability ?? null})
 and p.experience_years>=${f.experience ?? 0}::int
 and (${f.minPrice ?? null}::numeric is null or s.base_price>=${f.minPrice ?? null}::numeric)
 and (${f.maxPrice ?? null}::numeric is null or s.base_price<=${f.maxPrice ?? null}::numeric)
 and strpos(lower(p.display_name||' '||c.name||' '||coalesce(s.description,'')),lower(${f.q ?? ""}))>0
 group by p.id,u.id order by case when ${f.sort ?? "name"}='price' then min(s.base_price) end asc nulls last,
 case when ${f.sort ?? "name"}='experience' then p.experience_years end desc,p.display_name,p.id
 limit ${f.limit}::int offset ${(f.page - 1) * f.limit}::int`;
  const signed = await files.urls(
    avatars,
    rows.map((r) => r.avatar).filter(Boolean),
  );
  return rows.map(({ avatar, ...r }) => ({
    ...r,
    photo: signed[avatar] ?? null,
  }));
}
