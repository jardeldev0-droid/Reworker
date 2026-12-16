create schema rw_chat;
revoke all on schema rw_chat from public, anon, authenticated;
grant usage on schema rw_chat to reworker_backend;
set local search_path = rw_chat,public;

-- Provisionamento exclusivo pelo administrador em ambiente isolado.
create table synthetic_users(user_id uuid primary key references public.users);
create table approved_images(sha256 text primary key check(length(sha256)=64));
create table request_links(
 id uuid primary key, client_id uuid not null references synthetic_users,
 professional_id uuid not null references synthetic_users, service text not null,
 check(client_id<>professional_id));
create table conversations(
 id uuid primary key default gen_random_uuid(), request_id uuid not null unique references request_links,
 type text not null default 'SERVICE_REQUEST' check(type='SERVICE_REQUEST'),
 status text not null default 'ACTIVE' check(status in ('ACTIVE','CLOSED')),
 created_at timestamptz default now(),updated_at timestamptz default now(),last_message_at timestamptz,closed_at timestamptz);
create table conversation_participants(
 conversation_id uuid references conversations,user_id uuid references synthetic_users,
 joined_at timestamptz default now(), archived_at timestamptz, muted_until timestamptz,
 read_seq bigint not null default 0, delivered_seq bigint not null default 0,
 primary key(conversation_id,user_id));
create index participant_inbox on conversation_participants(user_id, archived_at);
create function check_pair() returns trigger language plpgsql set search_path=rw_chat,pg_catalog as $$
begin
 if not exists(select 1 from conversations c join request_links r on r.id=c.request_id where c.id=new.conversation_id and new.user_id in (r.client_id,r.professional_id)) then raise exception 'invalid participant'; end if;
 return new;
end $$;
create trigger enforce_pair before insert or update of user_id,conversation_id on conversation_participants for each row execute function check_pair();
create table messages(
 id uuid primary key default gen_random_uuid(), seq bigint generated always as identity unique,
 conversation_id uuid not null references conversations, sender_id uuid, client_message_id uuid not null,
 type text not null check(type in ('TEXT','IMAGE','SYSTEM')),content text not null check(length(content)<=4000 and (type='IMAGE' or length(trim(content))>0)),
 reply_id uuid, created_at timestamptz not null default clock_timestamp(), updated_at timestamptz default now(),edited_at timestamptz,deleted_at timestamptz,
 constraint system_sender check((type='SYSTEM')=(sender_id is null)),
 unique nulls not distinct(conversation_id,sender_id,client_message_id),
 unique(conversation_id,id), foreign key(conversation_id,reply_id) references messages(conversation_id,id),
 foreign key(conversation_id,sender_id) references conversation_participants);
create index history on messages(conversation_id,seq desc);
create index history_date on messages(conversation_id,created_at desc);
create table message_attachments(
 id uuid primary key default gen_random_uuid(),message_id uuid not null references messages,
 uploaded_by uuid not null references synthetic_users,object_path text unique not null,
 mime_type text not null check(mime_type='image/webp'),file_size int check(file_size between 1 and 5242880), created_at timestamptz default now());
create table orphan_queue(path text primary key, due timestamptz default now()+interval '1 hour');
create table user_blocks(blocker_id uuid references synthetic_users,blocked_id uuid references synthetic_users,created_at timestamptz default now(),primary key(blocker_id,blocked_id),check(blocker_id<>blocked_id));
create table message_reports(
 id uuid primary key default gen_random_uuid(),message_id uuid not null references messages,reporter_id uuid not null references synthetic_users,
 reason text not null,description text,evidence text not null,status text default 'OPEN',created_at timestamptz default now(),resolved_at timestamptz,unique(message_id,reporter_id));
create table notifications(
 id uuid primary key default gen_random_uuid(),seq bigint generated always as identity unique,
 user_id uuid not null references synthetic_users,type text not null,title text not null,body text not null,
 resource_id uuid not null references conversations,deduplication_key text not null,
 created_at timestamptz default now(),read_at timestamptz,archived_at timestamptz,unique(user_id,deduplication_key));
create index inbox on notifications(user_id,seq desc);
create index unread on notifications(user_id) where read_at is null and archived_at is null;
create table notification_outbox(
 id uuid primary key default gen_random_uuid(),event_type text not null,aggregate_id uuid not null references conversations,
 recipient uuid not null references synthetic_users,deduplication_key text not null, attempts int default 0,
 available_at timestamptz default now(),processed_at timestamptz,last_error text,created_at timestamptz default now(),
 unique(recipient,deduplication_key));
create index pending on notification_outbox(available_at) where processed_at is null and attempts<8;
create function stamp() returns trigger language plpgsql set search_path=pg_catalog as $$begin new.updated_at=clock_timestamp();return new;end$$;
create trigger stamp_message before update on messages for each row execute function stamp();
create trigger stamp_conversation before update on conversations for each row execute function stamp();
alter table public.user_preferences add column chat_options jsonb not null default '{}'::jsonb;
revoke all on all tables in schema rw_chat from public,anon,authenticated,reworker_backend;
revoke execute on all functions in schema rw_chat from public,anon,authenticated;
do $$declare t text;begin
 for t in select tablename from pg_tables where schemaname='rw_chat' loop
 execute format('alter table rw_chat.%I enable row level security',t);
 execute format('create policy backend_only on rw_chat.%I to reworker_backend using(true) with check(true)',t);
 end loop;
end$$;
grant select on all tables in schema rw_chat to reworker_backend;
grant insert on conversations,conversation_participants,messages,message_attachments,user_blocks,message_reports,notifications,notification_outbox,orphan_queue to reworker_backend;
grant update on conversations,notifications,notification_outbox to reworker_backend;
grant update(archived_at,muted_until,read_seq,delivered_seq) on conversation_participants to reworker_backend;
grant update(content,edited_at,deleted_at) on messages to reworker_backend;
grant delete on user_blocks,orphan_queue to reworker_backend;
grant usage on all sequences in schema rw_chat to reworker_backend;
create function rw_chat.dispatch(target uuid, event_id uuid) returns void language sql security definer set search_path=pg_catalog as $$
 select realtime.send(jsonb_build_object('user',target,'id',event_id),'sync','rw06:internal',true);
$$;
revoke all on function rw_chat.dispatch(uuid,uuid) from public,anon,authenticated;
grant execute on function rw_chat.dispatch(uuid,uuid) to reworker_backend;
