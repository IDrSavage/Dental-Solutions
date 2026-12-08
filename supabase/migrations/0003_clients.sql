-- =====================================================================
-- منصة جاهزية سباهي — 0003: جهة العميل
--   * العميل يسجّل منشأته بنفسه ويقيّمها (تقييم ذاتي)
--   * البنود اللي ما يقدر يحكم عليها يعلّمها «يحتاج مستشار»
--   * طلبات التواصل والزيارة من الموقع أو من حساب العميل
--   * المكتب (المدراء) يشوف كل شيء؛ العميل يشوف منشأته وتقييمه الذاتي فقط
--   * تقييمات المكتب (زيارات التقييم) مرجع داخلي لا يراها العميل
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) المكتب اللي يستقبل العملاء + قفل إنشاء مكاتب جديدة
-- ---------------------------------------------------------------------
alter table organizations add column if not exists accepts_clients boolean not null default false;
create unique index if not exists organizations_one_home on organizations (accepts_clients) where accepts_clients;

update organizations set accepts_clients = true
where id = (select id from organizations order by created_at limit 1)
  and not exists (select 1 from organizations where accepts_clients);

create or replace function create_organization(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  if auth.uid() is null then raise exception 'يلزم تسجيل الدخول'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'اسم المكتب مطلوب'; end if;
  if exists (select 1 from organizations) then raise exception 'إنشاء مكتب جديد غير متاح'; end if;
  insert into profiles (id, full_name, email)
  select u.id, split_part(u.email, '@', 1), lower(u.email) from auth.users u where u.id = auth.uid()
  on conflict (id) do nothing;
  insert into organizations (name, accepts_clients) values (trim(p_name), true) returning id into v_org;
  insert into org_members (org_id, user_id, role) values (v_org, auth.uid(), 'owner');
  return v_org;
end $$;

-- هل تم إعداد المكتب؟ (لتوجيه أول حساب لصفحة إنشاء المكتب في التركيب الجديد)
create or replace function office_exists() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from organizations);
$$;

-- ---------------------------------------------------------------------
-- 2) حسابات العملاء
-- ---------------------------------------------------------------------
alter table clients add column if not exists source text not null default 'office';
alter table clients drop constraint if exists clients_source_check;
alter table clients add constraint clients_source_check check (source in ('office', 'self'));

create table if not exists client_users (
  user_id     uuid primary key references profiles(id) on delete cascade,
  client_id   uuid not null references clients(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists client_users_client on client_users (client_id);
alter table client_users enable row level security;

create or replace function is_client_of_facility(p_facility uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from facilities f join client_users cu on cu.client_id = f.client_id
                 where f.id = p_facility and cu.user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------
-- 3) التقييم الذاتي
-- ---------------------------------------------------------------------
alter table assessments add column if not exists by_client boolean not null default false;
alter table assessment_responses add column if not exists needs_consultant boolean not null default false;

-- العميل ما يقرأ جدول clients مباشرة (فيه ملاحظات المكتب الداخلية)، يقرأ بياناته من هنا فقط
create or replace function my_client() returns table (client_id uuid, name text, contact_name text, contact_phone text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.contact_name, c.contact_phone
  from client_users cu join clients c on c.id = cu.client_id where cu.user_id = auth.uid();
$$;

-- هل الرد يخص تقييماً ذاتياً لمنشأة هذا العميل؟
create or replace function is_own_self_assessment(p_assessment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from assessments a
                 where a.id = p_assessment and a.by_client and is_client_of_facility(a.facility_id));
$$;

-- ---------------------------------------------------------------------
-- 4) صلاحيات العميل (تُضاف فوق صلاحيات المكتب الموجودة)
-- ---------------------------------------------------------------------
drop policy if exists cu_self     on client_users;
drop policy if exists cu_staff    on client_users;
create policy cu_self  on client_users for select using (user_id = auth.uid());
create policy cu_staff on client_users for select using (
  exists (select 1 from clients c where c.id = client_id and is_org_member(c.org_id)));

drop policy if exists cli_client on clients;

drop policy if exists fac_client on facilities;
create policy fac_client on facilities for select using (is_client_of_facility(id));

drop policy if exists fsvc_client on facility_services;
create policy fsvc_client on facility_services for select using (is_client_of_facility(facility_id));

drop policy if exists asm_client on assessments;
create policy asm_client on assessments for select using (by_client and is_client_of_facility(facility_id));

drop policy if exists asmch_client_r on assessment_chapters;
drop policy if exists asmch_client_u on assessment_chapters;
create policy asmch_client_r on assessment_chapters for select using (is_own_self_assessment(assessment_id));
create policy asmch_client_u on assessment_chapters for update
  using (is_own_self_assessment(assessment_id)) with check (is_own_self_assessment(assessment_id));

drop policy if exists resp_client on assessment_responses;
create policy resp_client on assessment_responses for all
  using (is_own_self_assessment(assessment_id))
  with check (is_own_self_assessment(assessment_id)
              and exists (select 1 from assessments a where a.id = assessment_id
                          and a.facility_id = assessment_responses.facility_id
                          and a.org_id = assessment_responses.org_id));

-- ---------------------------------------------------------------------
-- 5) تسجيل منشأة العميل + بدء التقييم الذاتي
-- ---------------------------------------------------------------------
-- جوال سعودي: يقبل 05xxxxxxxx أو 5xxxxxxxx أو 9665xxxxxxxx، ويرجع 9665xxxxxxxx
create or replace function norm_phone(p text) returns text
language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if d like '00966%' then d := substr(d, 3); end if;
  if d ~ '^05\d{8}$' then d := '966' || substr(d, 2);
  elsif d ~ '^5\d{8}$' then d := '966' || d;
  end if;
  if d !~ '^9665\d{8}$' then raise exception 'رقم الجوال غير صحيح، اكتبه بصيغة 05xxxxxxxx'; end if;
  return d;
end $$;

create or replace function register_client(
  p_client_name text, p_contact_name text, p_phone text,
  p_facility_name text, p_facility_type facility_type, p_city text, p_services service_type[])
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_client uuid; v_fac uuid; v_email text; v_phone text;
begin
  if auth.uid() is null then raise exception 'يلزم تسجيل الدخول'; end if;
  if exists (select 1 from org_members where user_id = auth.uid()) then
    raise exception 'هذا الحساب من فريق المكتب ولا يحتاج تسجيل منشأة';
  end if;
  if exists (select 1 from client_users where user_id = auth.uid()) then
    raise exception 'منشأتك مسجلة مسبقاً';
  end if;
  select id into v_org from organizations where accepts_clients;
  if v_org is null then raise exception 'التسجيل غير متاح حالياً'; end if;
  if length(trim(coalesce(p_client_name, ''))) not between 2 and 150
     or length(trim(coalesce(p_facility_name, ''))) not between 2 and 150
     or length(trim(coalesce(p_contact_name, ''))) not between 2 and 120
     or length(coalesce(p_city, '')) > 80 then
    raise exception 'تأكد من الاسم واسم المنشأة';
  end if;
  v_phone := norm_phone(p_phone);
  select lower(email) into v_email from auth.users where id = auth.uid();

  insert into profiles (id, full_name, email) values (auth.uid(), trim(p_contact_name), v_email)
  on conflict (id) do nothing;
  insert into clients (org_id, name, contact_name, contact_phone, contact_email, source)
  values (v_org, trim(p_client_name), trim(p_contact_name), v_phone, v_email, 'self')
  returning id into v_client;
  insert into client_users (user_id, client_id) values (auth.uid(), v_client);
  insert into facilities (org_id, client_id, name, facility_type, city)
  values (v_org, v_client, trim(p_facility_name), p_facility_type, nullif(trim(coalesce(p_city, '')), ''))
  returning id into v_fac;
  insert into facility_services (facility_id, service)
  select distinct v_fac, s from unnest(coalesce(p_services, '{}'::service_type[])) s where s is not null;
  return v_fac;
end $$;

-- يرجع التقييم الذاتي المفتوح للمنشأة، أو ينشئ واحداً جديداً
create or replace function start_self_assessment(p_facility uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_fac facilities%rowtype; v_prog uuid; v_id uuid;
begin
  if not is_client_of_facility(p_facility) then raise exception 'ليس لك صلاحية على هذه المنشأة'; end if;
  select id into v_id from assessments
  where facility_id = p_facility and by_client and status <> 'archived'
  order by created_at desc limit 1;
  if v_id is not null then return v_id; end if;

  select * into v_fac from facilities where id = p_facility;
  select id into v_prog from standard_programs where facility_type = v_fac.facility_type
  order by effective_date desc nulls last, created_at desc limit 1;
  if v_prog is null then raise exception 'المعايير لهذا النوع غير محمّلة'; end if;

  insert into assessments (org_id, facility_id, program_id, type, status, title, by_client, started_at)
  values (v_fac.org_id, v_fac.id, v_prog, 'baseline', 'in_progress', 'التقييم الذاتي', true, current_date)
  returning id into v_id;

  insert into assessment_chapters (assessment_id, chapter_id, is_applicable)
  select v_id, c.id,
         c.linked_service is null
         or exists (select 1 from facility_services s where s.facility_id = v_fac.id and s.service = c.linked_service)
  from chapters c where c.program_id = v_prog;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 6) طلبات التواصل (زيارة تقييم، الوصول للقبول، استفسار)
-- ---------------------------------------------------------------------
create table if not exists service_requests (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references organizations(id) on delete cascade,
  client_id      uuid references clients(id) on delete set null,
  facility_id    uuid references facilities(id) on delete set null,
  user_id        uuid references profiles(id) on delete set null,
  kind           text not null check (kind in ('visit', 'upgrade', 'consult')),
  name           text not null,
  phone          text not null,
  email          text,
  facility_name  text,
  city           text,
  message        text,
  source         text not null check (source in ('site', 'portal')),
  status         text not null default 'new' check (status in ('new', 'contacted', 'scheduled', 'done', 'closed')),
  staff_note     text,
  handled_by     uuid references profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists service_requests_org on service_requests (org_id, created_at desc);
create index if not exists service_requests_phone on service_requests (phone, created_at desc);
alter table service_requests enable row level security;

drop policy if exists req_staff_r on service_requests;
drop policy if exists req_staff_u on service_requests;
drop policy if exists req_client  on service_requests;
create policy req_staff_r on service_requests for select using (is_org_member(org_id));
create policy req_staff_u on service_requests for update using (is_org_member(org_id)) with check (is_org_member(org_id));

-- العميل يشوف حالة طلباته فقط، بدون ملاحظات المكتب
create or replace function my_requests() returns table (id uuid, kind text, status text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.kind, r.status, r.created_at from service_requests r
  where r.user_id = auth.uid() order by r.created_at desc;
$$;

drop trigger if exists service_requests_audit on service_requests;
create trigger service_requests_audit after insert or update or delete on service_requests
  for each row execute function audit_trigger();

-- الطلب يدخل فقط من هنا (للزائر وللعميل)، مع تحقق وحد بسيط ضد الإغراق
create or replace function submit_request(
  p_kind text, p_name text, p_phone text, p_email text default null, p_facility_name text default null,
  p_city text default null, p_message text default null, p_facility uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_phone text; v_client uuid; v_fac uuid; v_id uuid; v_fname text;
begin
  select id into v_org from organizations where accepts_clients;
  if v_org is null then raise exception 'استقبال الطلبات غير متاح حالياً'; end if;
  if p_kind not in ('visit', 'upgrade', 'consult') then raise exception 'نوع الطلب غير معروف'; end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 120 then raise exception 'اكتب اسمك'; end if;
  if length(coalesce(p_email, '')) > 200 or length(coalesce(p_facility_name, '')) > 150
     or length(coalesce(p_city, '')) > 80 or length(coalesce(p_message, '')) > 2000 then
    raise exception 'النص أطول من المسموح';
  end if;
  if nullif(trim(coalesce(p_email, '')), '') is not null and p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'البريد غير صحيح';
  end if;
  v_phone := norm_phone(p_phone);
  if (select count(*) from service_requests where phone = v_phone and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'وصلتنا طلباتك، بنتواصل معك قريباً';
  end if;
  if (select count(*) from service_requests where created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'حاول بعد دقائق';
  end if;

  v_fname := nullif(trim(coalesce(p_facility_name, '')), '');
  if auth.uid() is not null then
    select client_id into v_client from client_users where user_id = auth.uid();
    if v_client is not null then
      if p_facility is not null and is_client_of_facility(p_facility) then v_fac := p_facility;
      else select id into v_fac from facilities where client_id = v_client order by created_at limit 1;
      end if;
      if v_fname is null then select name into v_fname from facilities where id = v_fac; end if;
    end if;
  end if;

  insert into service_requests (org_id, client_id, facility_id, user_id, kind, name, phone, email,
                                facility_name, city, message, source)
  values (v_org, v_client, v_fac, case when v_client is not null then auth.uid() end, p_kind, trim(p_name), v_phone,
          nullif(lower(trim(coalesce(p_email, ''))), ''), v_fname, nullif(trim(coalesce(p_city, '')), ''),
          nullif(trim(coalesce(p_message, '')), ''), case when v_client is not null then 'portal' else 'site' end)
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 7) صلاحيات الدوال
-- ---------------------------------------------------------------------
revoke execute on function is_client_of_facility(uuid)   from public, anon;
revoke execute on function is_own_self_assessment(uuid)  from public, anon;
revoke execute on function my_client()                    from public, anon;
revoke execute on function office_exists()                from public, anon;
revoke execute on function my_requests()                  from public, anon;
revoke execute on function norm_phone(text)              from public, anon, authenticated;
revoke execute on function create_organization(text)     from public, anon;
revoke execute on function register_client(text, text, text, text, facility_type, text, service_type[]) from public, anon;
revoke execute on function start_self_assessment(uuid)   from public, anon;
revoke execute on function submit_request(text, text, text, text, text, text, text, uuid) from public;
grant  execute on function is_client_of_facility(uuid), is_own_self_assessment(uuid), my_client(), my_requests(), office_exists(), create_organization(text),
                           register_client(text, text, text, text, facility_type, text, service_type[]),
                           start_self_assessment(uuid) to authenticated;
grant  execute on function submit_request(text, text, text, text, text, text, text, uuid) to anon, authenticated;

revoke all on client_users, service_requests from anon;
