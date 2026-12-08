-- =====================================================================
-- منصة جاهزية سباهي — 0004: دور «مشاهد» قراءة فقط في قاعدة البيانات نفسها
--   قبلها كان المنع في الشاشة فقط، والمشاهد المعيّن على منشأة يقدر يعدّل عبر الـ API.
--   الآن: القراءة لمن له وصول للمنشأة، والتعديل للمدير أو المستشار المعيّن فقط.
-- =====================================================================

-- المدير، أو عضو معيّن على المنشأة ودوره ليس «مشاهد»
create or replace function can_edit_facility(p_facility uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from facilities f
    where f.id = p_facility
      and (is_org_owner(f.org_id)
           or exists (select 1 from facility_members m
                      join org_members o on o.org_id = f.org_id and o.user_id = m.user_id
                      where m.facility_id = f.id and m.user_id = auth.uid() and o.role <> 'viewer'))
  );
$$;

-- عضو في المكتب ودوره ليس «مشاهد»
create or replace function is_org_editor(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from org_members
                 where org_id = p_org and user_id = auth.uid() and role <> 'viewer');
$$;

revoke execute on function can_edit_facility(uuid) from public, anon;
revoke execute on function is_org_editor(uuid)     from public, anon;
grant  execute on function can_edit_facility(uuid), is_org_editor(uuid) to authenticated;

-- لكل جدول: سياسة قراءة (وصول) + سياسة كتابة (تعديل)
drop policy if exists fsvc_all  on facility_services;
drop policy if exists fsvc_read on facility_services;
drop policy if exists fsvc_edit on facility_services;
create policy fsvc_read on facility_services for select using (can_access_facility(facility_id));
create policy fsvc_edit on facility_services for all
  using (can_edit_facility(facility_id)) with check (can_edit_facility(facility_id));

drop policy if exists asm_all  on assessments;
drop policy if exists asm_read on assessments;
drop policy if exists asm_edit on assessments;
create policy asm_read on assessments for select using (can_access_facility(facility_id));
create policy asm_edit on assessments for all
  using (can_edit_facility(facility_id)) with check (can_edit_facility(facility_id));

drop policy if exists asmch_all  on assessment_chapters;
drop policy if exists asmch_read on assessment_chapters;
drop policy if exists asmch_edit on assessment_chapters;
create policy asmch_read on assessment_chapters for select
  using (exists (select 1 from assessments a where a.id = assessment_id and can_access_facility(a.facility_id)));
create policy asmch_edit on assessment_chapters for all
  using (exists (select 1 from assessments a where a.id = assessment_id and can_edit_facility(a.facility_id)))
  with check (exists (select 1 from assessments a where a.id = assessment_id and can_edit_facility(a.facility_id)));

drop policy if exists resp_all  on assessment_responses;
drop policy if exists resp_read on assessment_responses;
drop policy if exists resp_edit on assessment_responses;
create policy resp_read on assessment_responses for select using (can_access_facility(facility_id));
create policy resp_edit on assessment_responses for all
  using (can_edit_facility(facility_id)) with check (can_edit_facility(facility_id));

drop policy if exists act_all  on action_items;
drop policy if exists act_read on action_items;
drop policy if exists act_edit on action_items;
create policy act_read on action_items for select using (can_access_facility(facility_id));
create policy act_edit on action_items for all
  using (can_edit_facility(facility_id)) with check (can_edit_facility(facility_id));

drop policy if exists fpol_all  on facility_policies;
drop policy if exists fpol_read on facility_policies;
drop policy if exists fpol_edit on facility_policies;
create policy fpol_read on facility_policies for select using (can_access_facility(facility_id));
create policy fpol_edit on facility_policies for all
  using (can_edit_facility(facility_id)) with check (can_edit_facility(facility_id));

drop policy if exists att_all  on attachments;
drop policy if exists att_read on attachments;
drop policy if exists att_edit on attachments;
create policy att_read on attachments for select using (can_access_facility(facility_id));
create policy att_edit on attachments for all
  using (can_edit_facility(facility_id)) with check (can_edit_facility(facility_id));

drop policy if exists fdoc_all  on facility_documents;
drop policy if exists fdoc_read on facility_documents;
drop policy if exists fdoc_edit on facility_documents;
create policy fdoc_read on facility_documents for select using (can_access_facility(facility_id));
create policy fdoc_edit on facility_documents for all
  using (can_edit_facility(facility_id)) with check (can_edit_facility(facility_id));

-- الطلبات: الكل يقرأ، والمشاهد ما يغيّر الحالة ولا الملاحظة
drop policy if exists req_staff_u on service_requests;
create policy req_staff_u on service_requests for update
  using (is_org_editor(org_id)) with check (is_org_editor(org_id));
