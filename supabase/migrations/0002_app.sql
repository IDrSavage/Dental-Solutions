-- =====================================================================
-- منصة جاهزية سباهي — 0002: ما يحتاجه التطبيق فوق 0001
--   * إنشاء ملف المستخدم تلقائياً عند التسجيل
--   * إنشاء مكتب وإضافة أعضاء (RPC)
--   * قائمة الوثائق المطلوبة لكل منشأة
--   * بدء تقييم جديد مع تحديد الفصول المنطبقة تلقائياً
--   * صلاحيات الدوال: لا شيء متاح لـ anon
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) الملف الشخصي: البريد + إنشاء تلقائي عند التسجيل
-- ---------------------------------------------------------------------
alter table profiles add column if not exists email text;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, email)
  values (new.id,
          coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(new.email, '@', 1)),
          lower(new.email))
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- للمستخدمين الموجودين قبل هذا الملف
insert into profiles (id, full_name, email)
select u.id, coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), split_part(u.email, '@', 1)), lower(u.email)
from auth.users u
on conflict (id) do update set email = excluded.email;

-- ---------------------------------------------------------------------
-- 2) المكتب والأعضاء
-- ---------------------------------------------------------------------
create or replace function create_organization(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  if auth.uid() is null then raise exception 'يلزم تسجيل الدخول'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'اسم المكتب مطلوب'; end if;
  if exists (select 1 from org_members where user_id = auth.uid()) then
    raise exception 'حسابك مرتبط بمكتب مسبقاً';
  end if;
  insert into profiles (id, full_name, email)
  select u.id, split_part(u.email, '@', 1), lower(u.email) from auth.users u where u.id = auth.uid()
  on conflict (id) do nothing;
  insert into organizations (name) values (trim(p_name)) returning id into v_org;
  insert into org_members (org_id, user_id, role) values (v_org, auth.uid(), 'owner');
  return v_org;
end $$;

-- المالك يضيف مستشاراً بالبريد (لازم يكون المستشار سجّل حساباً قبلها)
create or replace function add_org_member(p_org uuid, p_email text, p_role org_role default 'consultant')
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if not is_org_owner(p_org) then raise exception 'هذا الإجراء للمدير فقط'; end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then
    raise exception 'لا يوجد حساب بهذا البريد. اطلب من الشخص يسجّل في المنصة أولاً';
  end if;
  insert into profiles (id, full_name, email)
  select u.id, split_part(u.email, '@', 1), lower(u.email) from auth.users u where u.id = v_user
  on conflict (id) do nothing;
  insert into org_members (org_id, user_id, role) values (p_org, v_user, p_role)
  on conflict (org_id, user_id) do update set role = excluded.role;
  return v_user;
end $$;

-- ---------------------------------------------------------------------
-- 3) الوثائق المطلوبة: مصدرها + المعايير الفرعية المرتبطة + حالتها لكل منشأة
-- ---------------------------------------------------------------------
alter table required_documents add column if not exists source text;        -- offsite / binder1 / binder2
alter table required_documents add column if not exists related_refs text;  -- 'LD.1.1, LD.1.2'

create table if not exists facility_documents (
  facility_id           uuid not null references facilities(id) on delete cascade,
  org_id                uuid not null references organizations(id) on delete cascade,
  required_document_id  uuid not null references required_documents(id) on delete cascade,
  status                document_status not null default 'missing',
  location              text,
  note                  text,
  updated_by            uuid references profiles(id),
  updated_at            timestamptz not null default now(),
  primary key (facility_id, required_document_id)
);
alter table facility_documents enable row level security;
drop policy if exists fdoc_all on facility_documents;
create policy fdoc_all on facility_documents for all
  using (can_access_facility(facility_id)) with check (can_access_facility(facility_id));
drop trigger if exists facility_documents_audit on facility_documents;
create trigger facility_documents_audit after insert or update or delete on facility_documents
  for each row execute function audit_trigger();
create index if not exists facility_documents_org on facility_documents (org_id);

-- ---------------------------------------------------------------------
-- 4) بدء تقييم: يحدد الفصول المنطبقة من خدمات المنشأة
--    security invoker: صلاحيات RLS تنطبق على المستخدم نفسه
-- ---------------------------------------------------------------------
create or replace function create_assessment(p_facility uuid, p_type assessment_type default 'baseline',
                                             p_title text default null)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare v_fac facilities%rowtype; v_prog uuid; v_id uuid;
begin
  select * into v_fac from facilities where id = p_facility;
  if v_fac.id is null then raise exception 'المنشأة غير موجودة أو ليس لك صلاحية عليها'; end if;
  select id into v_prog from standard_programs where facility_type = v_fac.facility_type
  order by effective_date desc nulls last, created_at desc limit 1;
  if v_prog is null then raise exception 'مكتبة المعايير لهذا النوع غير محمّلة'; end if;

  insert into assessments (org_id, facility_id, program_id, type, status, title, lead_consultant_id, started_at)
  values (v_fac.org_id, v_fac.id, v_prog, p_type, 'in_progress',
          coalesce(nullif(trim(p_title), ''), 'تقييم ' || to_char(now(), 'YYYY-MM-DD')),
          auth.uid(), current_date)
  returning id into v_id;

  insert into assessment_chapters (assessment_id, chapter_id, is_applicable)
  select v_id, c.id,
         c.linked_service is null
         or exists (select 1 from facility_services s where s.facility_id = v_fac.id and s.service = c.linked_service)
  from chapters c where c.program_id = v_prog;

  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 5) صلاحيات الدوال: Supabase يعطي PUBLIC و anon تنفيذ الدوال افتراضياً
-- ---------------------------------------------------------------------
revoke execute on function handle_new_user()                                   from public, anon, authenticated;
revoke execute on function audit_trigger()                                     from public, anon, authenticated;
revoke execute on function is_org_owner(uuid)                                  from public, anon;
revoke execute on function is_org_member(uuid)                                 from public, anon;
revoke execute on function can_access_facility(uuid)                           from public, anon;
revoke execute on function create_organization(text)                           from public, anon;
revoke execute on function add_org_member(uuid, text, org_role)                from public, anon;
revoke execute on function create_assessment(uuid, assessment_type, text)      from public, anon;
grant  execute on function is_org_owner(uuid), is_org_member(uuid), can_access_facility(uuid),
                           create_organization(text), add_org_member(uuid, text, org_role),
                           create_assessment(uuid, assessment_type, text)      to authenticated;

-- الزائر بدون تسجيل ما يقرأ أي شيء من الجداول أو العروض
revoke all on all tables in schema public from anon;
