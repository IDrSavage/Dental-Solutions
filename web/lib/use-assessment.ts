"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useLang } from "@/components/lang";
import { computeReadiness, type Chapter, type Program, type Resp, type Standard, type Sub } from "@/lib/scoring";

export type AsmHead = {
  id: string; title: string | null; type: string; status: string; facility_id: string; org_id: string; by_client: boolean;
  started_at: string | null; completed_at: string | null; created_at: string;
  facilities: { name: string; facility_type: string; city: string | null; target_survey_date: string | null; clients: { name: string } | null } | null;
  standard_programs: Program | null;
};

/** يحمّل كل ما يلزم لشاشة التقييم والتقرير، ويحسب الجاهزية محلياً بعد كل تعديل */
export function useAssessment(id: string) {
  const { lang, t } = useLang();
  const [head, setHead] = useState<AsmHead | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [standards, setStandards] = useState<Standard[]>([]);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [responses, setResponses] = useState<Map<string, Resp>>(new Map());
  const [applicable, setApplicable] = useState<Map<string, boolean>>(new Map());
  const [actionSubs, setActionSubs] = useState<Set<string>>(new Set());
  const [err, setErr] = useState("");
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const { data: h, error: he } = await sb.from("assessments")
      .select("id, title, type, status, facility_id, org_id, by_client, started_at, completed_at, created_at, facilities(name, facility_type, city, target_survey_date, clients(name)), standard_programs(id, code, name_ar, name_en, edition, pass_threshold_pct, core_must_be_full, min_standard_pct)")
      .eq("id", id).maybeSingle();
    if (he) return setErr(errMsg(he));
    if (!h) return setErr(t("التقييم غير موجود أو ليست لديك صلاحية الوصول إليه", "Assessment not found, or you do not have access to it"));
    const head = h as unknown as AsmHead;
    const pid = head.standard_programs!.id;
    const [ch, ac, rs, ai] = await Promise.all([
      sb.from("chapters").select("id, code, title_ar, title_en, sort_order, linked_service").eq("program_id", pid).order("sort_order"),
      sb.from("assessment_chapters").select("chapter_id, is_applicable").eq("assessment_id", id),
      sb.from("assessment_responses").select("id, substandard_id, score, is_na, note, document_status, document_location, needs_consultant").eq("assessment_id", id).range(0, 4999),
      sb.from("action_items").select("substandard_id").eq("assessment_id", id).neq("status", "cancelled").range(0, 4999),
    ]);
    const e1 = ch.error || ac.error || rs.error || ai.error;
    if (e1) return setErr(errMsg(e1));
    const chIds = (ch.data ?? []).map((c) => c.id);
    const st = await sb.from("standards").select("id, chapter_id, code, statement_en, statement_ar, explanation_en, explanation_ar, is_core, sort_order").in("chapter_id", chIds).order("sort_order").range(0, 4999);
    if (st.error) return setErr(errMsg(st.error));
    const stIds = (st.data ?? []).map((s) => s.id);
    const sbs = await sb.from("substandards").select("id, standard_id, code, text_en, text_ar, evidence_methods, sort_order").in("standard_id", stIds).order("sort_order").range(0, 4999);
    if (sbs.error) return setErr(errMsg(sbs.error));

    setHead(head);
    setChapters(ch.data as Chapter[]);
    setStandards(st.data as Standard[]);
    setSubs(sbs.data as Sub[]);
    setApplicable(new Map((ac.data ?? []).map((x) => [x.chapter_id, x.is_applicable])));
    setResponses(new Map((rs.data ?? []).map((r) => [r.substandard_id, r as Resp])));
    setActionSubs(new Set((ai.data ?? []).map((a) => a.substandard_id).filter(Boolean) as string[]));
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const readiness = useMemo(
    () => head?.standard_programs ? computeReadiness(head.standard_programs, chapters, standards, subs, responses, applicable, lang) : null,
    [head, chapters, standards, subs, responses, applicable, lang],
  );

  return {
    head, chapters, standards, subs, responses, setResponses, applicable, setApplicable,
    actionSubs, setActionSubs, readiness, err, setErr, loaded, reload: load,
  };
}
