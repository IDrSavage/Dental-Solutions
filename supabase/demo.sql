-- =====================================================================
-- بيانات تجريبية للعرض على الشركاء (بدون أي نص من كتب سباهي)
-- التشغيل في Supabase > SQL Editor بعد 0001 و0002 وseed_standards.sql:
--     select seed_demo('your-email@example.com');
-- لازم صاحب البريد يكون سجّل حساباً في المنصة قبلها.
-- يمكن تشغيلها أكثر من مرة: كل مرة تضيف عميلاً تجريبياً جديداً.
-- =====================================================================

create or replace function seed_demo(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid; v_org uuid; v_client uuid; v_fac1 uuid; v_fac2 uuid;
  v_asm1 uuid; v_asm2 uuid; v_prog uuid; r record; v_h int; v_score smallint; v_na boolean;
  v_note text; v_resp uuid; n_actions int := 0;
begin
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then raise exception 'سجّل حساباً بهذا البريد في المنصة أولاً: %', p_email; end if;

  insert into profiles (id, full_name, email)
  select u.id, coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), split_part(u.email, '@', 1)), lower(u.email)
  from auth.users u where u.id = v_user
  on conflict (id) do nothing;

  select org_id into v_org from org_members where user_id = v_user order by created_at limit 1;
  if v_org is null then
    insert into organizations (name, accepts_clients)
    values ('حلول الأسنان للاستشارات وتطوير الأعمال', not exists (select 1 from organizations where accepts_clients))
    returning id into v_org;
    insert into org_members (org_id, user_id, role) values (v_org, v_user, 'owner');
  end if;

  insert into clients (org_id, name, cr_number, contact_name, contact_phone, notes)
  values (v_org, 'مجموعة الابتسامة الطبية (تجريبي)', '4030000000', 'المدير الطبي', '0500000000',
          'عميل تجريبي للعرض: مجمع أسنان وجلدية + مركز أسنان')
  returning id into v_client;

  -- منشأة 1: مجمع (أسنان + جلدية + أشعة + صيدلية) على معايير المجمعات
  insert into facilities (org_id, client_id, name, facility_type, city, moh_license_no, target_survey_date)
  values (v_org, v_client, 'مجمع الابتسامة لطب الأسنان والجلدية', 'ambulatory_center', 'جدة', '1400000000',
          current_date + 75)
  returning id into v_fac1;
  insert into facility_services values (v_fac1, 'dental'), (v_fac1, 'dermatology'), (v_fac1, 'radiology'),
                                       (v_fac1, 'pharmacy');
  insert into facility_members (facility_id, user_id) values (v_fac1, v_user) on conflict do nothing;

  -- منشأة 2: مركز أسنان على معايير مراكز الأسنان
  insert into facilities (org_id, client_id, name, facility_type, city, moh_license_no, target_survey_date)
  values (v_org, v_client, 'مركز الابتسامة لطب الأسنان - فرع الروضة', 'dental_center', 'جدة', '1400000001',
          current_date + 120)
  returning id into v_fac2;
  insert into facility_services values (v_fac2, 'dental'), (v_fac2, 'dental_lab');
  insert into facility_members (facility_id, user_id) values (v_fac2, v_user) on conflict do nothing;

  -- تقييمان (يحددان الفصول المنطبقة من الخدمات)
  foreach v_fac1 in array array[v_fac1, v_fac2] loop
    select id into v_prog from standard_programs p
    where p.facility_type = (select facility_type from facilities where id = v_fac1)
    order by effective_date desc nulls last limit 1;
    if v_prog is null then raise exception 'حمّل seed_standards.sql أولاً'; end if;

    insert into assessments (org_id, facility_id, program_id, type, status, title, lead_consultant_id, started_at)
    values (v_org, v_fac1, v_prog, 'baseline', 'in_progress', 'التقييم المبدئي', v_user, current_date - 10)
    returning id into v_asm1;

    insert into assessment_chapters (assessment_id, chapter_id, is_applicable)
    select v_asm1, c.id, c.linked_service is null
           or exists (select 1 from facility_services s where s.facility_id = v_fac1 and s.service = c.linked_service)
    from chapters c where c.program_id = v_prog;

    -- درجات واقعية: تقريباً 62٪ كاملة، 22٪ جزئية، 11٪ صفر، 5٪ لا ينطبق؛ ومعيار أساسي واحد ناقص عمداً
    for r in
      select ss.id as sub_id, ss.code, s.code as std_code, s.is_core, s.statement_en
      from substandards ss join standards s on s.id = ss.standard_id
      join chapters c on c.id = s.chapter_id
      join assessment_chapters ac on ac.chapter_id = c.id and ac.assessment_id = v_asm1 and ac.is_applicable
      order by c.sort_order, s.sort_order, ss.sort_order
    loop
      v_h := abs(hashtext(r.code || v_asm1::text)) % 100;
      v_na := false; v_note := null;
      if r.is_core then
        v_score := case when r.std_code = 'IPC.11' and v_h < 50 then 1 else 2 end;
      elsif v_h < 62 then v_score := 2;
      elsif v_h < 84 then v_score := 1; v_note := 'مطبق جزئياً: يحتاج توثيق أو تدريب إضافي';
      elsif v_h < 95 then v_score := 0; v_note := 'غير مطبق حالياً';
      else v_score := null; v_na := true; v_note := 'لا ينطبق على نطاق خدمات المنشأة';
      end if;
      -- اترك جزءاً بسيطاً بدون تقييم ليظهر "متبقي"
      if v_h between 40 and 42 then continue; end if;

      insert into assessment_responses (org_id, facility_id, assessment_id, substandard_id, score, is_na, note,
                                        document_status, assessed_by)
      values (v_org, v_fac1, v_asm1, r.sub_id, v_score, v_na, v_note,
              case when v_na then null when v_score = 2 then 'exists'::document_status
                   when v_score = 1 then 'needs_update'::document_status else 'missing'::document_status end,
              v_user)
      returning id into v_resp;

      if v_score = 0 and n_actions < 40 then
        insert into action_items (org_id, facility_id, assessment_id, response_id, substandard_id, title,
                                  description, owner_name, priority, status, due_date, created_by)
        values (v_org, v_fac1, v_asm1, v_resp, r.sub_id, 'استيفاء ' || r.code,
                'إعداد الدليل المطلوب وتطبيقه وتدريب الموظفين عليه',
                (array['مدير المركز','مسؤول الجودة','مسؤول مكافحة العدوى','المدير الطبي'])[1 + v_h % 4],
                (case when r.is_core then 'critical' when v_h % 3 = 0 then 'high' else 'medium' end)::action_priority,
                (array['open','in_progress','open','done'])[1 + v_h % 4]::action_status,
                current_date + 7 + (v_h % 50), v_user);
        n_actions := n_actions + 1;
      end if;
    end loop;

    -- حالة الوثائق المطلوبة (لمراكز الأسنان فقط حالياً)
    insert into facility_documents (facility_id, org_id, required_document_id, status, location)
    select v_fac1, v_org, d.id,
           (array['exists','exists','needs_update','missing','exists'])[1 + abs(hashtext(d.id::text)) % 5]::document_status,
           case when abs(hashtext(d.id::text)) % 5 in (0,1,4) then 'ملف الجودة - الرف 2' end
    from required_documents d where d.program_id = v_prog
    on conflict do nothing;

    v_asm2 := v_asm1;
  end loop;

  return 'تم: عميل تجريبي بمنشأتين وتقييمين و' || n_actions || ' بند في خطة العمل';
end $$;

revoke execute on function seed_demo(text) from public, anon, authenticated;
