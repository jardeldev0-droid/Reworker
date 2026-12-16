import { ensure } from "./stateMachine.js";
import { Prisma } from "@prisma/client";
const sql = Prisma.sql;
// Candidate intervals must fit a work period and avoid every block.
const fits = sql`(select range_agg(tsrange(x.local_start::date+w.a,x.local_start::date+w.b,'[)')) @> tsrange(x.local_start,x.local_end,'[)') from (
 select start_time a,end_time b from professional_availability w
 where w.professional_id=x.profile_id and w.weekday=extract(dow from x.local_start)
 union all
 select coalesce(e.start_time,'00:00'),coalesce(e.end_time,'24:00') from professional_availability_exceptions e
 where e.professional_id=x.profile_id and e.day=x.local_start::date and e.type='EXTRA_AVAILABILITY'
 ) w
) and not exists(select 1 from professional_availability_exceptions e
 where e.professional_id=x.profile_id and e.day=x.local_start::date and e.type='UNAVAILABLE'
 and x.local_start<e.day+coalesce(e.end_time,'24:00') and x.local_end>e.day+coalesce(e.start_time,'00:00'))`;
export async function protectCalendar(tx, id) {
  const conflicts =
    await tx.$queryRaw(sql`select 1 from (select profile_id,starts_at at time zone 'America/Recife' local_start,ends_at at time zone 'America/Recife' local_end
 from rw_booking.service_bookings where profile_id=${id}::uuid and status in ('CONFIRMED','IN_PROGRESS','AWAITING_CONFIRMATION') and ends_at>now()) x where (${fits}) is not true limit 1`);
  ensure(
    !conflicts.length,
    409,
    "Há uma reserva nesse período. Reagende antes de alterar a disponibilidade.",
  );
}
export async function slots(tx, r, day, duration, days = 1) {
  return tx.$queryRaw(sql`with candidates as (
 select ${r.profile_id}::uuid profile_id,t local_start,t+make_interval(mins=>${duration}::int) local_end
 from generate_series(${day}::date::timestamp,${day}::date::timestamp+make_interval(days=>${days}::int)-interval '15 minutes',interval '15 minutes') t
 ), times as (select *,local_start at time zone 'America/Recife' as starts_at,local_end at time zone 'America/Recife' as ends_at from candidates)
 select starts_at,ends_at from times x where starts_at>clock_timestamp() and starts_at<now()+interval '180 days' and ${fits}
 and not exists(select 1 from rw_booking.service_bookings b where b.profile_id=x.profile_id and b.request_id<>${r.id}::uuid
 and b.status in ('CONFIRMED','IN_PROGRESS','AWAITING_CONFIRMATION') and b.starts_at<x.ends_at and b.ends_at>x.starts_at)
 order by starts_at`);
}
