-- =====================================================================
-- منصة جاهزية سباهي — 0005
--   1) نسبة الجاهزية تُحسب على كل البنود المنطبقة: غير المقيَّم = صفر، و«لا ينطبق» خارج الحساب.
--      قبلها كانت على المقيَّم فقط، فيطلع 100٪ بعد تقييم خمسة بنود مستوفاة من 349.
--   2) شرح لكل وثيقة مطلوبة (ما هي وما شكلها) بالعربي والإنجليزي.
--   3) قائمة السياسات المطلوبة لكل برنامج، وحالتها لكل منشأة.
--   نصوص الشرح نفسها تُحمَّل من ملف خاص خارج المستودع.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) حساب الجاهزية
-- ---------------------------------------------------------------------
-- max_points و pct صارت على كل البنود المنطبقة. scored_max و scored_pct على المقيَّم فقط،
-- وتُستخدم لكشف الفجوات حتى لا يُعد البند غير المقيَّم فجوة.
create or replace view v_standard_scores with (security_invoker = true) as
select a.id                          as assessment_id,
       s.id                          as standard_id,
       c.code                        as chapter_code,
       s.code                        as standard_code,
       s.is_core,
       count(r.id) filter (where not r.is_na and r.score is not null)        as scored_items,
       count(ss.id) filter (where r.id is null or (not r.is_na and r.score is null)) as unanswered_items,
       coalesce(sum(r.score) filter (where not r.is_na), 0)                   as points,
       2 * count(ss.id) filter (where r.id is null or not r.is_na)            as max_points,
       case when count(r.id) filter (where not r.is_na and r.score is not null) > 0 then
         round(100.0 * coalesce(sum(r.score) filter (where not r.is_na), 0)
               / nullif(2 * count(ss.id) filter (where r.id is null or not r.is_na), 0), 1) end as pct,
       2 * count(r.id) filter (where not r.is_na and r.score is not null)     as scored_max,
       round(100.0 * coalesce(sum(r.score) filter (where not r.is_na), 0)
             / nullif(2 * count(r.id) filter (where not r.is_na and r.score is not null), 0), 1) as scored_pct
from assessments a
join chapters c            on c.program_id = a.program_id
left join assessment_chapters ac on ac.assessment_id = a.id and ac.chapter_id = c.id
join standards s           on s.chapter_id = c.id
join substandards ss       on ss.standard_id = s.id
left join assessment_responses r on r.assessment_id = a.id and r.substandard_id = ss.id
where coalesce(ac.is_applicable, true)
group by a.id, s.id, c.code, s.code, s.is_core;

create or replace view v_chapter_scores with (security_invoker = true) as
select assessment_id, chapter_code,
       sum(points) as points, sum(max_points) as max_points,
       case when sum(scored_items) > 0 then
         round(100.0 * sum(points) / nullif(sum(max_points), 0), 1) end as pct,
       sum(unanswered_items) as unanswered_items
from v_standard_scores
group by assessment_id, chapter_code;

create or replace view v_assessment_readiness with (security_invoker = true) as
select a.id as assessment_id, a.facility_id, p.code as program_code,
       case when sum(v.scored_items) > 0 then
         round(100.0 * sum(v.points) / nullif(sum(v.max_points), 0), 1) end     as overall_pct,
       p.pass_threshold_pct,
       bool_and(v.points = v.max_points) filter (where v.is_core)              as all_core_full,
       count(*) filter (where v.is_core and v.scored_max > 0 and v.points < v.scored_max) as core_gaps,
       count(*) filter (where p.min_standard_pct is not null and v.scored_max > 0
                          and v.scored_pct < p.min_standard_pct)               as standards_below_min,
       sum(v.unanswered_items)                                                 as unanswered_items,
       (sum(v.scored_items) > 0
        and round(100.0 * sum(v.points) / nullif(sum(v.max_points), 0), 1) >= p.pass_threshold_pct
        and (not p.core_must_be_full
             or coalesce(bool_and(v.points = v.max_points) filter (where v.is_core), true))
        and count(*) filter (where p.min_standard_pct is not null and v.scored_max > 0
                               and v.scored_pct < p.min_standard_pct) = 0)     as would_pass
from assessments a
join standard_programs p on p.id = a.program_id
join v_standard_scores v on v.assessment_id = a.id
group by a.id, a.facility_id, p.code, p.pass_threshold_pct, p.core_must_be_full, p.min_standard_pct;

-- ---------------------------------------------------------------------
-- 2) شرح الوثائق المطلوبة
-- ---------------------------------------------------------------------
alter table required_documents add column if not exists desc_ar text;
alter table required_documents add column if not exists desc_en text;

-- ---------------------------------------------------------------------
-- 3) السياسات المطلوبة (مكتبة للقراءة مثل المعايير) وحالتها لكل منشأة
-- ---------------------------------------------------------------------
create table if not exists required_policies (
  id            uuid primary key default gen_random_uuid(),
  program_id    uuid not null references standard_programs(id) on delete cascade,
  name_en       text not null,
  name_ar       text,
  desc_ar       text,
  desc_en       text,
  related_refs  text,                       -- 'LD.22' أو 'MOI.1.6, MOI.5.1'
  sort_order    int not null default 0,
  unique (program_id, name_en)
);
alter table required_policies enable row level security;
drop policy if exists lib_pol on required_policies;
create policy lib_pol on required_policies for select to authenticated using (true);
revoke all on required_policies from anon;
create index if not exists required_policies_program on required_policies (program_id);

-- سجل سياسات المنشأة: السطر إما مرتبط بسياسة مطلوبة أو سياسة إضافية يكتبها المكتب
alter table facility_policies add column if not exists required_policy_id uuid references required_policies(id) on delete set null;
create unique index if not exists facility_policies_required
  on facility_policies (facility_id, required_policy_id) where required_policy_id is not null;
