import { Prisma } from "@prisma/client";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readFileSync } from "node:fs";
export async function database() {
  const pg = await PGlite.create({ extensions: { btree_gist } });
  await pg.exec(baseSchema);
  await pg.exec(
    "begin;" +
      readFileSync(
        new URL(
          "../../supabase/migrations/20261215202125_professional_workspace.sql",
          import.meta.url,
        ),
        "utf8",
      ) +
      "commit;",
  );
  await pg.exec(readFileSync(new URL("../../supabase/migrations/20261216180000_review_privacy.sql",import.meta.url),"utf8"))
  function adapt(conn) {
    const query = (s, ...args) => {
      const stmt = Array.isArray(s) ? Prisma.sql(s, ...args) : s;
      return conn.query(stmt.text, stmt.values);
    };
    return {
      $queryRaw: async (...args) => (await query(...args)).rows,
      $executeRaw: async (...args) => (await query(...args)).affectedRows,
      $transaction: (fn) => pg.transaction((tx) => fn(adapt(tx))),
    };
  }
  return { pg, db: adapt(pg) };
}

export const baseSchema = `
 create role reworker_backend;create role anon;create role authenticated;create schema extensions;create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create function reworker_touch_updated_at() returns trigger language plpgsql as $$begin new.updated_at=now();return new;end$$;
 create table users(id uuid primary key,name text,avatar_url text,role text,is_active boolean default true);
 create table service_categories(id uuid primary key,name text,is_active boolean default true);
 create table professional_profiles(id uuid primary key default gen_random_uuid(),user_id uuid unique,display_name text,bio text,experience_years int,hourly_rate numeric(12,2),service_city text,service_state text,is_published boolean default false,verification_status text default 'PENDING',availability_status text default 'OFFLINE');
 create table professional_services(id uuid primary key default gen_random_uuid(),professional_id uuid,category_id uuid,description text,base_price numeric(12,2),is_active boolean default true,unique(professional_id,category_id));
 create table professional_availability(id uuid primary key default gen_random_uuid(),professional_id uuid,weekday smallint,start_time time,end_time time,check(start_time<end_time));
 create table professional_portfolios(id uuid primary key default gen_random_uuid(),professional_id uuid,title text,description text,object_path text unique,sort_order int default 0);
 create table professional_service_areas(id uuid primary key default gen_random_uuid(),professional_id uuid,city text,state text,latitude numeric,longitude numeric,radius_km int,is_active boolean default true,created_at timestamptz default now());
 grant select,insert,delete on all tables in schema public to reworker_backend;
 grant update(display_name,bio,experience_years,hourly_rate,availability_status,service_city,service_state,is_published) on professional_profiles to reworker_backend;
 grant update on professional_services,professional_portfolios,professional_service_areas to reworker_backend;
 grant update(avatar_url) on users to reworker_backend;
 `;
