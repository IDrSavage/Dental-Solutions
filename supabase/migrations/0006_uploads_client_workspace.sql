-- =====================================================================
-- منصة جاهزية سباهي — 0006
--   1) مشاركة خطة العمل والوثائق مع العميل: يفعّلها مدير المكتب لكل منشأة، والأصل أنها متوقفة.
--   2) رفع ملفات الوثائق المطلوبة ومراجعتها + تاريخ الاعتماد وموعد المراجعة لكل وثيقة.
--   3) العميل يحدّد المسؤول والموعد والحالة في بنود خطة العمل، ولا يغيّر غيرها.
--   آمن للتكرار.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) المشاركة مع العميل
-- ---------------------------------------------------------------------
alter table facilities add column if not exists client_shared boolean not null default false;

-- المستخدم من حسابات عميل هذه المنشأة، والمكتب فعّل المشاركة
create or replace function is_shared_client_facility(p_facility uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from facilities f join client_users cu on cu.client_id = f.client_id
                 where f.id = p_facility and f.client_shared and cu.user_id = auth.uid());
$$;
revoke execute on function is_shared_client_facility(uuid) from public, anon, authenticated;
grant  execute on function is_shared_client_facility(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2) الوثائق: التواريخ والمراجعة والملفات
-- ---------------------------------------------------------------------
alter table facility_documents add column if not exists approved_on    date;
alter table facility_documents add column if not exists next_review_on date;
alter table facility_documents add column if not exists pending_review boolean not null default false;  -- رفع العميل ملفاً ولم يراجعه المكتب بعد
alter table facility_documents add column if not exists review_note    text;                            -- ملاحظة المكتب للعميل

drop policy if exists fdoc_client on facility_documents;
create policy fdoc_client on facility_documents for select using (is_shared_client_facility(facility_id));

create table if not exists facility_document_files (
  id                    uuid primary key default gen_random_uuid(),
  org_id                uuid not null references organizations(id) on delete cascade,
  facility_id           uuid not null references facilities(id) on delete cascade,
  required_document_id  uuid not null references required_documents(id) on delete cascade,
  storage_path          text not null unique,     -- {facility_id}/{required_document_id}/{uuid}.{ext} في مخزن facility-docs
  file_name             text not null,
  mime_type             text,
  size_bytes            bigint,
  uploaded_by           uuid references profiles(id) on delete set null,
  by_client             boolean not null default false,
  created_at            timestamptz not null default now()
);
create index if not exists facility_document_files_doc on facility_document_files (facility_id, required_document_id);
alter table facility_document_files enable row level security;
revoke all on facility_document_files from anon;

drop policy if exists fdf_read       on facility_document_files;
drop policy if exists fdf_staff      on facility_document_files;
drop policy if exists fdf_client_ins on facility_document_files;
drop policy if exists fdf_client_del on facility_document_files;
create policy fdf_read on facility_document_files for select
  using (can_access_facility(facility_id) or is_shared_client_facility(facility_id));
create policy fdf_staff on facility_document_files for all
  using (can_edit_facility(facility_id)) with check (can_edit_facility(facility_id));
-- العميل يرفع لمنشأته فقط، ويحذف ما رفعه هو فقط
create policy fdf_client_ins on facility_document_files for insert
  with check (is_shared_client_facility(facility_id) and by_client and uploaded_by = auth.uid()
              and exists (select 1 from facilities f where f.id = facility_id and f.org_id = facility_document_files.org_id)
              and storage_path like facility_id::text || '/' || required_document_id::text || '/%');
create policy fdf_client_del on facility_document_files for delete
  using (is_shared_client_facility(facility_id) and by_client and uploaded_by = auth.uid());

drop trigger if exists facility_document_files_audit on facility_document_files;
create trigger facility_document_files_audit after insert or update or delete on facility_document_files
  for each row execute function audit_trigger();

-- ملف جديد من العميل يضع الوثيقة في انتظار مراجعة المكتب
create or replace function fdoc_file_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into facility_documents (facility_id, org_id, required_document_id, status, pending_review, updated_by, updated_at)
  values (new.facility_id, new.org_id, new.required_document_id, 'missing', new.by_client, new.uploaded_by, now())
  on conflict (facility_id, required_document_id) do update
    set pending_review = facility_documents.pending_review or new.by_client, updated_at = now();
  return new;
end $$;
revoke execute on function fdoc_file_added() from public, anon, authenticated;
drop trigger if exists facility_document_files_added on facility_document_files;
create trigger facility_document_files_added after insert on facility_document_files
  for each row execute function fdoc_file_added();

-- العميل يسجّل تاريخ اعتماد وثيقته وموعد مراجعتها
create or replace function client_set_document_dates(p_facility uuid, p_doc uuid, p_approved date, p_review date) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  if not is_shared_client_facility(p_facility) then raise exception 'ليست لديك صلاحية على هذه المنشأة'; end if;
  select org_id into v_org from facilities where id = p_facility;
  if not exists (select 1 from required_documents where id = p_doc) then raise exception 'الوثيقة غير موجودة'; end if;
  insert into facility_documents (facility_id, org_id, required_document_id, status, approved_on, next_review_on, updated_by, updated_at)
  values (p_facility, v_org, p_doc, 'missing', p_approved, p_review, auth.uid(), now())
  on conflict (facility_id, required_document_id) do update
    set approved_on = excluded.approved_on, next_review_on = excluded.next_review_on, updated_by = auth.uid(), updated_at = now();
end $$;
revoke execute on function client_set_document_dates(uuid, uuid, date, date) from public, anon, authenticated;
grant  execute on function client_set_document_dates(uuid, uuid, date, date) to authenticated;

-- ---------------------------------------------------------------------
-- 3) خطة العمل للعميل
-- ---------------------------------------------------------------------
drop policy if exists act_client on action_items;
create policy act_client on action_items for select
  using (status <> 'cancelled' and is_shared_client_facility(facility_id));

-- العميل يغيّر المسؤول والموعد والحالة فقط. «تم التحقق» و«ملغى» للمكتب.
create or replace function client_update_action(p_id uuid, p_owner_name text, p_owner_role text, p_due_date date, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare v action_items%rowtype;
begin
  select * into v from action_items where id = p_id;
  if v.id is null or not is_shared_client_facility(v.facility_id) then raise exception 'ليست لديك صلاحية على هذا البند'; end if;
  if v.status in ('verified', 'cancelled') then raise exception 'هذا البند مغلق من المكتب'; end if;
  if p_status is not null and p_status not in ('open', 'in_progress', 'done') then raise exception 'الحالة غير متاحة'; end if;
  if length(coalesce(p_owner_name, '')) > 120 or length(coalesce(p_owner_role, '')) > 120 then raise exception 'النص أطول من المسموح'; end if;
  update action_items set
    owner_name = nullif(trim(coalesce(p_owner_name, '')), ''),
    owner_role = nullif(trim(coalesce(p_owner_role, '')), ''),
    due_date   = p_due_date,
    status     = coalesce(p_status::action_status, status),
    closed_at  = case when coalesce(p_status::action_status, status) = 'done' then coalesce(closed_at, now()) else null end
  where id = p_id;
end $$;
revoke execute on function client_update_action(uuid, text, text, date, text) from public, anon, authenticated;
grant  execute on function client_update_action(uuid, text, text, date, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4) مخزن الملفات (خاص، 15 ميغابايت للملف، أنواع الوثائق المعتادة فقط)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('facility-docs', 'facility-docs', false, 15728640, array[
  'application/pdf', 'image/jpeg', 'image/png',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- أول جزء من مسار الملف هو رقم المنشأة
create or replace function storage_facility(p_name text) returns uuid
language sql immutable set search_path = public as $$
  select case when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/' then substr(p_name, 1, 36)::uuid end;
$$;
revoke execute on function storage_facility(text) from public, anon, authenticated;
grant  execute on function storage_facility(text) to authenticated;

drop policy if exists facdocs_read   on storage.objects;
drop policy if exists facdocs_insert on storage.objects;
drop policy if exists facdocs_delete on storage.objects;
create policy facdocs_read on storage.objects for select to authenticated
  using (bucket_id = 'facility-docs'
         and (public.can_access_facility(public.storage_facility(name)) or public.is_shared_client_facility(public.storage_facility(name))));
create policy facdocs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'facility-docs'
              and (public.can_edit_facility(public.storage_facility(name)) or public.is_shared_client_facility(public.storage_facility(name))));
create policy facdocs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'facility-docs'
         and (public.can_edit_facility(public.storage_facility(name))
              or (public.is_shared_client_facility(public.storage_facility(name)) and owner_id = auth.uid()::text)));

select (select count(*) from storage.buckets where id = 'facility-docs') as bucket,
       (select count(*) from pg_policies where schemaname = 'storage' and policyname like 'facdocs_%') as storage_policies,
       (select count(*) from pg_policies where tablename = 'facility_document_files') as file_policies,
       (select count(*) from information_schema.columns where table_name = 'facility_documents' and column_name in ('approved_on', 'next_review_on', 'pending_review', 'review_note')) as doc_columns,
       (select count(*) from facilities where client_shared) as shared_facilities;
