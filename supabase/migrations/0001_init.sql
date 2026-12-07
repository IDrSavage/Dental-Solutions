-- =====================================================================
-- منصة جاهزية سباهي — المرحلة 1: قاعدة البيانات
-- Postgres / Supabase. أداة للمستشارين فقط في المرحلة الأولى.
-- لا توجد بيانات مرضى في أي جدول.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- الأنواع (Enums)
-- ---------------------------------------------------------------------
create type org_role            as enum ('owner', 'consultant', 'viewer');
create type facility_type       as enum ('dental_center', 'ambulatory_center');
create type service_type        as enum ('dental', 'dermatology', 'laboratory', 'radiology',
                                         'pharmacy', 'day_procedure', 'dental_lab');
create type evidence_method     as enum ('document', 'observation', 'interview',
                                         'record_review', 'personnel_file', 'tour');
create type assessment_type     as enum ('baseline', 'follow_up', 'mock_survey');
create type assessment_status   as enum ('draft', 'in_progress', 'completed', 'archived');
create type document_status     as enum ('exists', 'missing', 'needs_update');
create type action_status       as enum ('open', 'in_progress', 'done', 'verified', 'cancelled');
create type action_priority     as enum ('critical', 'high', 'medium', 'low');
create type policy_status       as enum ('draft', 'approved', 'needs_review', 'retired');
create type attachment_kind     as enum ('photo', 'document');

-- ---------------------------------------------------------------------
-- 1) المكتب الاستشاري والمستخدمون
-- ---------------------------------------------------------------------
create table organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now()
);

create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null,
  phone       text,
  created_at  timestamptz not null default now()
);

create table org_members (
  org_id      uuid not null references organizations(id) on delete cascade,
  user_id     uuid not null references profiles(id) on delete cascade,
  role        org_role not null default 'consultant',
  created_at  timestamptz not null default now(),
  primary key (org_id, user_id)
);

-- ---------------------------------------------------------------------
-- 2) العملاء والمنشآت
-- ---------------------------------------------------------------------
create table clients (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references organizations(id) on delete cascade,
  name           text not null,
  cr_number      text,                 -- السجل التجاري
  contact_name   text,
  contact_phone  text,
  contact_email  text,
  notes          text,
  created_at     timestamptz not null default now()
);

create table facilities (
  id                    uuid primary key default gen_random_uuid(),
  org_id                uuid not null references organizations(id) on delete cascade,
  client_id             uuid not null references clients(id) on delete cascade,
  name                  text not null,
  facility_type         facility_type not null,
  city                  text,
  moh_license_no        text,          -- ترخيص وزارة الصحة
  cbahi_registration_no text,
  target_survey_date    date,          -- موعد زيارة سباهي المتوقع
  created_at            timestamptz not null default now()
);

create table facility_services (
  facility_id uuid not null references facilities(id) on delete cascade,
  service     service_type not null,
  primary key (facility_id, service)
);

-- المستشارون المعيّنون على المنشأة (عزل البيانات لكل منشأة)
create table facility_members (
  facility_id uuid not null references facilities(id) on delete cascade,
  user_id     uuid not null references profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (facility_id, user_id)
);

-- ---------------------------------------------------------------------
-- 3) مكتبة المعايير (عامة، للقراءة فقط داخل المنصة)
-- ---------------------------------------------------------------------
create table standard_programs (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null unique,      -- 'DENTAL_2022', 'AMBULATORY_2020'
  name_en             text not null,
  name_ar             text,
  edition             text,
  effective_date      date,
  facility_type       facility_type not null,
  -- قواعد القرار: نسبة النجاح، هل الأساسية لازم كاملة، أقل نسبة لكل معيار
  pass_threshold_pct  numeric(5,2) not null default 75,
  core_must_be_full   boolean not null default false,
  min_standard_pct    numeric(5,2),              -- 50 للمجمعات، null للأسنان
  created_at          timestamptz not null default now()
);

create table chapters (
  id            uuid primary key default gen_random_uuid(),
  program_id    uuid not null references standard_programs(id) on delete cascade,
  code          text not null,                   -- 'LD', 'IPC', 'DA'
  title_en      text not null,
  title_ar      text,
  sort_order    int  not null,
  -- إذا الفصل مرتبط بخدمة معينة (مثل DA للجلدية) نحدده تلقائياً حسب خدمات المنشأة
  linked_service service_type,
  unique (program_id, code)
);

create table standards (
  id              uuid primary key default gen_random_uuid(),
  chapter_id      uuid not null references chapters(id) on delete cascade,
  code            text not null,                 -- 'LD.9'
  statement_en    text not null,
  statement_ar    text,
  explanation_en  text,
  explanation_ar  text,
  is_core         boolean not null default false, -- (C) لازم استيفاء كامل
  sort_order      int not null,
  unique (chapter_id, code)
);

create table substandards (
  id               uuid primary key default gen_random_uuid(),
  standard_id      uuid not null references standards(id) on delete cascade,
  code             text not null,                -- 'LD.9.1' (العنصر القابل للقياس)
  text_en          text not null,
  text_ar          text,
  evidence_methods evidence_method[] not null default '{}',
  sort_order       int not null,
  unique (standard_id, code)
);

-- الوثائق المطلوبة قبل الزيارة (من دليل عملية الاعتماد)
create table required_documents (
  id           uuid primary key default gen_random_uuid(),
  program_id   uuid not null references standard_programs(id) on delete cascade,
  standard_id  uuid references standards(id) on delete set null,
  name_en      text not null,
  name_ar      text,
  is_offsite   boolean not null default true,
  sort_order   int not null default 0
);

-- خبرة المكتب الخاصة لكل عنصر (نصائح المقيّم، الأخطاء الشائعة، الدليل المقنع)
create table substandard_guidance (
  org_id              uuid not null references organizations(id) on delete cascade,
  substandard_id      uuid not null references substandards(id) on delete cascade,
  surveyor_tips       text,
  common_gaps         text,
  suggested_evidence  text,
  updated_by          uuid references profiles(id),
  updated_at          timestamptz not null default now(),
  primary key (org_id, substandard_id)
);

-- ---------------------------------------------------------------------
-- 4) التقييمات
-- ---------------------------------------------------------------------
create table assessments (
  id                  uuid primary key default gen_random_uuid(),
  org_id              uuid not null references organizations(id) on delete cascade,
  facility_id         uuid not null references facilities(id) on delete cascade,
  program_id          uuid not null references standard_programs(id),
  type                assessment_type not null default 'baseline',
  status              assessment_status not null default 'draft',
  title               text,
  lead_consultant_id  uuid references profiles(id),
  started_at          date,
  completed_at        date,
  created_at          timestamptz not null default now()
);

-- تطبيق الفصل على المنشأة (فصل كامل "لا ينطبق" مثل المختبر لو ما فيه مختبر)
create table assessment_chapters (
  assessment_id  uuid not null references assessments(id) on delete cascade,
  chapter_id     uuid not null references chapters(id),
  is_applicable  boolean not null default true,
  primary key (assessment_id, chapter_id)
);

create table assessment_responses (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null references organizations(id) on delete cascade,
  facility_id        uuid not null references facilities(id) on delete cascade,
  assessment_id      uuid not null references assessments(id) on delete cascade,
  substandard_id     uuid not null references substandards(id),
  -- مقياس سباهي: 0 أقل من 50٪، 1 من 50 لأقل من 85٪، 2 = 85٪ فأكثر
  score              smallint check (score between 0 and 2),
  is_na              boolean not null default false,
  note               text,
  document_status    document_status,
  document_location  text,          -- مكان حفظ الوثيقة (ملف، رف، نظام...)
  assessed_by        uuid references profiles(id),
  assessed_at        timestamptz not null default now(),
  unique (assessment_id, substandard_id),
  check (not (is_na and score is not null))
);

-- ---------------------------------------------------------------------
-- 5) خطة العمل التصحيحية
-- ---------------------------------------------------------------------
create table action_items (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references organizations(id) on delete cascade,
  facility_id     uuid not null references facilities(id) on delete cascade,
  assessment_id   uuid references assessments(id) on delete set null,
  response_id     uuid references assessment_responses(id) on delete set null,
  substandard_id  uuid references substandards(id),
  title           text not null,
  description     text,
  owner_name      text,             -- المسؤول في العيادة (اسم/منصب، بدون حساب في المرحلة 1)
  owner_role      text,
  priority        action_priority not null default 'medium',
  status          action_status not null default 'open',
  due_date        date,
  closed_at       timestamptz,
  created_by      uuid references profiles(id),
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 6) السياسات
-- ---------------------------------------------------------------------
create table policy_templates (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizations(id) on delete cascade,
  code        text not null,
  title_ar    text not null,
  title_en    text,
  body_md     text,
  version     int not null default 1,
  created_at  timestamptz not null default now(),
  unique (org_id, code)
);

create table policy_template_standards (
  template_id  uuid not null references policy_templates(id) on delete cascade,
  standard_id  uuid not null references standards(id) on delete cascade,
  primary key (template_id, standard_id)
);

create table facility_policies (
  id                uuid primary key default gen_random_uuid(),
  org_id            uuid not null references organizations(id) on delete cascade,
  facility_id       uuid not null references facilities(id) on delete cascade,
  template_id       uuid references policy_templates(id) on delete set null,
  title             text not null,
  status            policy_status not null default 'draft',
  approved_on       date,
  next_review_on    date,
  location_note     text,
  created_at        timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 7) المرفقات (اختيارية: صور وملاحظات، بدون ملفات مرضى)
-- ---------------------------------------------------------------------
create table attachments (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references organizations(id) on delete cascade,
  facility_id   uuid not null references facilities(id) on delete cascade,
  response_id   uuid references assessment_responses(id) on delete cascade,
  action_id     uuid references action_items(id) on delete cascade,
  policy_id     uuid references facility_policies(id) on delete cascade,
  kind          attachment_kind not null,
  storage_path  text not null,   -- المسار في Storage: {org}/{facility}/...
  file_name     text not null,
  mime_type     text,
  size_bytes    bigint,
  uploaded_by   uuid references profiles(id),
  created_at    timestamptz not null default now(),
  check (num_nonnulls(response_id, action_id, policy_id) = 1)
);

-- ---------------------------------------------------------------------
-- 8) سجل التدقيق
-- ---------------------------------------------------------------------
create table audit_log (
  id           bigint generated always as identity primary key,
  org_id       uuid,
  facility_id  uuid,
  actor_id     uuid,
  table_name   text not null,
  row_id       text,
  action       text not null,      -- INSERT / UPDATE / DELETE
  old_data     jsonb,
  new_data     jsonb,
  at           timestamptz not null default now()
);

create or replace function audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(coalesce(new, old));
begin
  insert into audit_log(org_id, facility_id, actor_id, table_name, row_id, action, old_data, new_data)
  values ((r->>'org_id')::uuid,
          case when tg_table_name = 'facilities' then (r->>'id')::uuid else (r->>'facility_id')::uuid end,
          auth.uid(), tg_table_name, r->>'id', tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$ declare t text; begin
  foreach t in array array['clients','facilities','assessments','assessment_responses',
                           'action_items','facility_policies','attachments'] loop
    execute format('create trigger %I_audit after insert or update or delete on %I
                    for each row execute function audit_trigger()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 9) الصلاحيات وعزل البيانات (RLS)
-- ---------------------------------------------------------------------
create or replace function is_org_owner(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from org_members
                 where org_id = p_org and user_id = auth.uid() and role = 'owner');
$$;

create or replace function is_org_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from org_members where org_id = p_org and user_id = auth.uid());
$$;

-- المالك يشوف كل المنشآت؛ المستشار يشوف المنشآت المعيّن عليها فقط
create or replace function can_access_facility(p_facility uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from facilities f
    where f.id = p_facility
      and (is_org_owner(f.org_id)
           or exists (select 1 from facility_members m
                      where m.facility_id = f.id and m.user_id = auth.uid()))
  );
$$;

alter table organizations          enable row level security;
alter table profiles               enable row level security;
alter table org_members            enable row level security;
alter table clients                enable row level security;
alter table facilities             enable row level security;
alter table facility_services      enable row level security;
alter table facility_members       enable row level security;
alter table standard_programs      enable row level security;
alter table chapters               enable row level security;
alter table standards              enable row level security;
alter table substandards           enable row level security;
alter table required_documents     enable row level security;
alter table substandard_guidance   enable row level security;
alter table assessments            enable row level security;
alter table assessment_chapters    enable row level security;
alter table assessment_responses   enable row level security;
alter table action_items           enable row level security;
alter table policy_templates       enable row level security;
alter table policy_template_standards enable row level security;
alter table facility_policies      enable row level security;
alter table attachments            enable row level security;
alter table audit_log              enable row level security;

-- المكتب والأعضاء
create policy org_read   on organizations for select using (is_org_member(id));
create policy org_update on organizations for update using (is_org_owner(id));
create policy prof_self  on profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy prof_team  on profiles for select using (
  exists (select 1 from org_members a join org_members b on a.org_id = b.org_id
          where a.user_id = auth.uid() and b.user_id = profiles.id));
create policy mem_read   on org_members for select using (is_org_member(org_id));
create policy mem_write  on org_members for all using (is_org_owner(org_id)) with check (is_org_owner(org_id));

-- العملاء: المالك يدير، المستشار يقرأ عملاء منشآته
create policy cli_owner on clients for all using (is_org_owner(org_id)) with check (is_org_owner(org_id));
create policy cli_read  on clients for select using (
  exists (select 1 from facilities f where f.client_id = clients.id and can_access_facility(f.id)));

create policy fac_owner on facilities for all using (is_org_owner(org_id)) with check (is_org_owner(org_id));
create policy fac_read  on facilities for select using (can_access_facility(id));
create policy fsvc_all  on facility_services for all
  using (can_access_facility(facility_id)) with check (can_access_facility(facility_id));
create policy fmem_read on facility_members for select using (can_access_facility(facility_id));
create policy fmem_own  on facility_members for all using (
  exists (select 1 from facilities f where f.id = facility_id and is_org_owner(f.org_id)))
  with check (exists (select 1 from facilities f where f.id = facility_id and is_org_owner(f.org_id)));

-- مكتبة المعايير: قراءة لأي مستخدم مسجل، والكتابة عن طريق سكربت التحميل (service role) فقط
create policy lib_prog on standard_programs  for select to authenticated using (true);
create policy lib_chap on chapters           for select to authenticated using (true);
create policy lib_std  on standards          for select to authenticated using (true);
create policy lib_sub  on substandards       for select to authenticated using (true);
create policy lib_doc  on required_documents for select to authenticated using (true);

create policy guide_read  on substandard_guidance for select using (is_org_member(org_id));
create policy guide_write on substandard_guidance for all using (is_org_owner(org_id)) with check (is_org_owner(org_id));

-- كل ما يخص المنشأة: لازم يكون للمستخدم وصول للمنشأة
create policy asm_all on assessments for all
  using (can_access_facility(facility_id)) with check (can_access_facility(facility_id));
create policy asmch_all on assessment_chapters for all
  using (exists (select 1 from assessments a where a.id = assessment_id and can_access_facility(a.facility_id)))
  with check (exists (select 1 from assessments a where a.id = assessment_id and can_access_facility(a.facility_id)));
create policy resp_all on assessment_responses for all
  using (can_access_facility(facility_id)) with check (can_access_facility(facility_id));
create policy act_all  on action_items for all
  using (can_access_facility(facility_id)) with check (can_access_facility(facility_id));
create policy fpol_all on facility_policies for all
  using (can_access_facility(facility_id)) with check (can_access_facility(facility_id));
create policy att_all  on attachments for all
  using (can_access_facility(facility_id)) with check (can_access_facility(facility_id));

create policy tpl_read  on policy_templates for select using (is_org_member(org_id));
create policy tpl_write on policy_templates for all using (is_org_owner(org_id)) with check (is_org_owner(org_id));
create policy tpls_read on policy_template_standards for select using (
  exists (select 1 from policy_templates t where t.id = template_id and is_org_member(t.org_id)));
create policy tpls_write on policy_template_standards for all using (
  exists (select 1 from policy_templates t where t.id = template_id and is_org_owner(t.org_id)))
  with check (exists (select 1 from policy_templates t where t.id = template_id and is_org_owner(t.org_id)));

-- سجل التدقيق: قراءة للمالك فقط، ولا أحد يعدّل عليه
create policy audit_read on audit_log for select using (is_org_owner(org_id));

-- ---------------------------------------------------------------------
-- 10) حساب الجاهزية (نفس قواعد سباهي)
-- ---------------------------------------------------------------------
-- درجة كل معيار في تقييم: مجموع درجات الفروع ÷ الحد الأعلى (2 × عدد الفروع المنطبقة)
create or replace view v_standard_scores with (security_invoker = true) as
select a.id                          as assessment_id,
       s.id                          as standard_id,
       c.code                        as chapter_code,
       s.code                        as standard_code,
       s.is_core,
       count(r.id) filter (where not r.is_na and r.score is not null)        as scored_items,
       count(ss.id) filter (where r.id is null or (not r.is_na and r.score is null)) as unanswered_items,
       coalesce(sum(r.score) filter (where not r.is_na), 0)                   as points,
       2 * count(r.id) filter (where not r.is_na and r.score is not null)     as max_points,
       round(100.0 * coalesce(sum(r.score) filter (where not r.is_na), 0)
             / nullif(2 * count(r.id) filter (where not r.is_na and r.score is not null), 0), 1) as pct
from assessments a
join chapters c            on c.program_id = a.program_id
left join assessment_chapters ac on ac.assessment_id = a.id and ac.chapter_id = c.id
join standards s           on s.chapter_id = c.id
join substandards ss       on ss.standard_id = s.id
left join assessment_responses r on r.assessment_id = a.id and r.substandard_id = ss.id
where coalesce(ac.is_applicable, true)
group by a.id, s.id, c.code, s.code, s.is_core;

-- الجاهزية حسب الفصل
create or replace view v_chapter_scores with (security_invoker = true) as
select assessment_id, chapter_code,
       sum(points) as points, sum(max_points) as max_points,
       round(100.0 * sum(points) / nullif(sum(max_points), 0), 1) as pct,
       sum(unanswered_items) as unanswered_items
from v_standard_scores
group by assessment_id, chapter_code;

-- الجاهزية الكلية + تحقق شروط القرار
create or replace view v_assessment_readiness with (security_invoker = true) as
select a.id as assessment_id, a.facility_id, p.code as program_code,
       round(100.0 * sum(v.points) / nullif(sum(v.max_points), 0), 1)          as overall_pct,
       p.pass_threshold_pct,
       bool_and(v.pct = 100 or v.max_points = 0) filter (where v.is_core)      as all_core_full,
       count(*) filter (where v.is_core and v.max_points > 0 and v.pct < 100)  as core_gaps,
       count(*) filter (where p.min_standard_pct is not null and v.max_points > 0
                          and v.pct < p.min_standard_pct)                      as standards_below_min,
       sum(v.unanswered_items)                                                 as unanswered_items,
       (round(100.0 * sum(v.points) / nullif(sum(v.max_points), 0), 1) >= p.pass_threshold_pct
        and (not p.core_must_be_full
             or coalesce(bool_and(v.pct = 100 or v.max_points = 0) filter (where v.is_core), true))
        and count(*) filter (where p.min_standard_pct is not null and v.max_points > 0
                               and v.pct < p.min_standard_pct) = 0)            as would_pass
from assessments a
join standard_programs p on p.id = a.program_id
join v_standard_scores v on v.assessment_id = a.id
group by a.id, a.facility_id, p.code, p.pass_threshold_pct, p.core_must_be_full, p.min_standard_pct;

-- ---------------------------------------------------------------------
-- فهارس
-- ---------------------------------------------------------------------
create index on facilities (org_id);
create index on facilities (client_id);
create index on facility_members (user_id);
create index on chapters (program_id);
create index on standards (chapter_id);
create index on substandards (standard_id);
create index on assessments (facility_id);
create index on assessment_responses (assessment_id);
create index on action_items (facility_id, status);
create index on facility_policies (facility_id);
create index on attachments (facility_id);
create index on audit_log (org_id, at desc);
