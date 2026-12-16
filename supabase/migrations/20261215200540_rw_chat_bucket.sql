insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('chat-attachments','chat-attachments',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
do $$begin
 if not exists (select 1 from storage.buckets where id='chat-attachments' and public=false and file_size_limit=5242880 and allowed_mime_types=array['image/jpeg','image/png','image/webp']) then
 raise exception 'Unexpected bucket settings';end if;
end$$;