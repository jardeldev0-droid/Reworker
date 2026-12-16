import { Prisma } from '@prisma/client'
const { sql, empty } = Prisma
const visible = sql`p.is_published and p.verification_status='VERIFIED' and p.safety_approved_at is not null and p.disabled_at is null
 and p.display_name is not null and nullif(trim(p.bio),'') is not null and p.experience_years is not null
 and nullif(trim(s.description),'') is not null and (s.base_price is not null or s.pricing='QUOTE')
 and exists(select 1 from professional_availability w where w.professional_id=p.id)
 and exists(select 1 from professional_services x join service_categories k on k.id=x.category_id where x.professional_id=p.id and x.category_id=p.primary_category_id and x.is_active and k.is_active) and u.is_active and u.role='PROFESSIONAL' and s.is_active and c.is_active`
const joins = sql`from professional_profiles p join users u on u.id=p.user_id
 join professional_services s on s.professional_id=p.id join service_categories c on c.id=s.category_id`
const name = sql`coalesce(nullif(trim(p.display_name),''),split_part(trim(u.name),' ',1))`

export function nearbyQuery(f) {
  const point = sql`gis.st_setsrid(gis.st_makepoint(${f.longitude}::float8,${f.latitude}::float8),4326)::gis.geography`
  return sql`with matches as (
 select distinct on(p.id) p.id,${name} as name,p.availability_status as availability,
 p.experience_years as experience, min(s.base_price)::float8 as "startingPrice",
 array_agg(c.name order by c.name) categories,
 a.city,a.state,a.latitude::float8 latitude,a.longitude::float8 longitude,a.radius_km as "radiusKm",
 gis.st_distance(a.center_location,${point}) as meters
 ${joins} join professional_service_areas a on a.professional_id=p.id
 where ${visible} and a.is_active
 and gis.st_dwithin(a.center_location,${point},${f.radiusKm * 1000}::float8)
 and gis.st_dwithin(a.center_location,${point},a.radius_km*1000)
 ${f.category ? sql`and c.id=${f.category}::uuid` : empty}
 ${f.city ? sql`and lower(a.city)=lower(${f.city})` : empty}
 ${f.state ? sql`and a.state=${f.state}` : empty}
 ${f.availability ? sql`and p.availability_status=${f.availability}` : empty}
 ${f.minPrice != null ? sql`and s.base_price>=${f.minPrice}::numeric` : empty}
 ${f.maxPrice != null ? sql`and s.base_price<=${f.maxPrice}::numeric` : empty}
 ${f.experience != null ? sql`and p.experience_years>=${f.experience}` : empty}
 group by p.id,u.id,a.id order by p.id,meters,a.id)
 select id,name,availability,experience,"startingPrice",categories,city,state,round(latitude::numeric,2)::float8 as latitude,round(longitude::numeric,2)::float8 as longitude,"radiusKm",
 round(meters/100)*100 as "distanceMeters" from matches order by meters,id
 limit ${f.limit + 1} offset ${(f.page - 1) * f.limit}`
}

const fields = sql`id,city,state,latitude::float8 latitude,longitude::float8 longitude,radius_km as "radiusKm",is_active as "isActive"`
export function areas(db, owner) {
  return {
    list: () =>
      db.$queryRaw`select ${fields} from professional_service_areas where professional_id=${owner}::uuid order by created_at`,
    add: (
      v,
    ) => db.$queryRaw`insert into professional_service_areas(professional_id,city,state,latitude,longitude,radius_km,is_active)
 values(${owner}::uuid,${v.city},${v.state},${v.latitude},${v.longitude},${v.radiusKm},${v.isActive ?? true}) returning ${fields}`,
    edit: (id, v) => db.$queryRaw`update professional_service_areas set
 city=coalesce(${v.city ?? null},city),state=coalesce(${v.state ?? null},state),
 latitude=coalesce(${v.latitude ?? null}::numeric,latitude),longitude=coalesce(${v.longitude ?? null}::numeric,longitude),
 radius_km=coalesce(${v.radiusKm ?? null}::int,radius_km),is_active=coalesce(${v.isActive ?? null}::boolean,is_active)
 where id=${id}::uuid and professional_id=${owner}::uuid returning ${fields}`,
    remove: (id) =>
      db.$queryRaw`delete from professional_service_areas where id=${id}::uuid and professional_id=${owner}::uuid returning id`,
  }
}
