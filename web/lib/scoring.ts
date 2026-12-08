// حساب الجاهزية (نفس منطق v_assessment_readiness في قاعدة البيانات).
// النسبة تُحسب على كل البنود المنطبقة: البند غير المقيَّم يُحسب صفراً، و«لا ينطبق» خارج الحساب.
// فتبدأ النسبة منخفضة وتطلع مع كل بند يتقيّم، وما توصل لقيمتها الحقيقية إلا بعد اكتمال التقييم.
// الفجوات (أساسي ناقص، معيار تحت الحد الأدنى) تُحسب على البنود المقيَّمة فقط حتى لا يُعد غير المقيَّم فجوة.
import type { Lang } from "./lang-store";

export type Program = {
  id: string; code: string; name_ar: string | null; name_en: string; edition: string | null;
  pass_threshold_pct: number; core_must_be_full: boolean; min_standard_pct: number | null;
};
export type Chapter = { id: string; code: string; title_ar: string | null; title_en: string; sort_order: number; linked_service: string | null };
export type Standard = {
  id: string; chapter_id: string; code: string; statement_en: string; statement_ar: string | null;
  explanation_en: string | null; explanation_ar: string | null;
  is_core: boolean; sort_order: number;
};
export type Sub = { id: string; standard_id: string; code: string; text_en: string; text_ar: string | null; evidence_methods: string[]; sort_order: number };
export type Resp = {
  id?: string; substandard_id: string; score: number | null; is_na: boolean; note: string | null;
  document_status: string | null; document_location: string | null; needs_consultant?: boolean;
};

export type StdScore = {
  standard: Standard; points: number;
  /** الحد الأعلى للبنود المقيَّمة فقط */ max: number;
  /** الحد الأعلى لكل البنود المنطبقة، مقيَّمة أو لا */ fullMax: number;
  /** النسبة على كل البنود المنطبقة. فارغة إذا ما تقيّم أي بند */ pct: number | null;
  /** النسبة على البنود المقيَّمة فقط، لكشف الفجوات */ scoredPct: number | null;
  answered: number; total: number; unanswered: number;
};
export type ChapterScore = { chapter: Chapter; points: number; max: number; pct: number | null; unanswered: number; total: number; applicable: boolean };

export type Readiness = {
  overall: number | null; points: number; max: number; threshold: number;
  coreGaps: StdScore[]; belowMin: StdScore[]; unanswered: number; total: number;
  wouldPass: boolean; reasons: string[];
  byStandard: Map<string, StdScore>; byChapter: ChapterScore[];
};

const pct = (p: number, m: number) => (m > 0 ? Math.round((1000 * p) / m) / 10 : null);

export function computeReadiness(
  program: Program, chapters: Chapter[], standards: Standard[], subs: Sub[],
  responses: Map<string, Resp>, applicable: Map<string, boolean>, lang: Lang = "ar",
): Readiness {
  const en = lang === "en";
  const subsByStd = new Map<string, Sub[]>();
  for (const s of subs) {
    if (!subsByStd.has(s.standard_id)) subsByStd.set(s.standard_id, []);
    subsByStd.get(s.standard_id)!.push(s);
  }
  const byStandard = new Map<string, StdScore>();
  const byChapter: ChapterScore[] = [];
  let P = 0, M = 0, S = 0, U = 0, T = 0, coreOpen = 0;
  const coreGaps: StdScore[] = [], belowMin: StdScore[] = [];

  for (const ch of [...chapters].sort((a, b) => a.sort_order - b.sort_order)) {
    const isApp = applicable.get(ch.id) ?? true;
    let cp = 0, cm = 0, cs = 0, cu = 0, ct = 0;
    for (const st of standards.filter((s) => s.chapter_id === ch.id)) {
      let p = 0, m = 0, a = 0, u = 0;
      const list = subsByStd.get(st.id) ?? [];
      for (const sb of list) {
        const r = responses.get(sb.id);
        if (!r || (!r.is_na && r.score == null)) { u++; continue; }
        if (r.is_na) { a++; continue; }
        p += r.score ?? 0; m += 2; a++;
      }
      const full = m + 2 * u;
      const sc: StdScore = { standard: st, points: p, max: m, fullMax: full, pct: m > 0 ? pct(p, full) : null, scoredPct: pct(p, m),
        answered: a, total: list.length, unanswered: u };
      byStandard.set(st.id, sc);
      if (!isApp) continue;
      cp += p; cm += full; cs += m; cu += u; ct += list.length;
      if (st.is_core && m > 0 && p < m) coreGaps.push(sc);
      if (st.is_core && u > 0) coreOpen++;
      if (program.min_standard_pct != null && m > 0 && (sc.scoredPct ?? 0) < program.min_standard_pct) belowMin.push(sc);
    }
    byChapter.push({ chapter: ch, points: cp, max: cm, pct: cs > 0 ? pct(cp, cm) : null, unanswered: cu, total: ct, applicable: isApp });
    if (isApp) { P += cp; M += cm; S += cs; U += cu; T += ct; }
  }

  const overall = S > 0 ? pct(P, M) : null;
  const threshold = Number(program.pass_threshold_pct);
  // أسباب عدم الجاهزية. أثناء التقييم لا نكرر «أقل من حد النجاح»: تنبيه «التقييم غير مكتمل» يكفي.
  const reasons: string[] = [];
  if (overall == null) reasons.push(en ? "No standard has been assessed yet" : "لم يُقيَّم أي معيار بعد");
  else if (overall < threshold && U === 0) reasons.push(en ? `Overall score ${overall}% is below the pass mark ${threshold}%` : `النسبة الكلية ${overall}٪ أقل من حد الاجتياز ${threshold}٪`);
  if (program.core_must_be_full && coreGaps.length) reasons.push(en ? `${coreGaps.length} core standards not fully met` : `معايير أساسية غير مستوفاة بالكامل: ${coreGaps.length}`);
  if (program.min_standard_pct != null && belowMin.length)
    reasons.push(en ? `${belowMin.length} standards scored below ${program.min_standard_pct}%` : `معايير تقل نسبتها عن ${program.min_standard_pct}٪: ${belowMin.length}`);
  const wouldPass = overall != null && overall >= threshold
    && (!program.core_must_be_full || (coreGaps.length === 0 && coreOpen === 0))
    && (program.min_standard_pct == null || belowMin.length === 0);

  return { overall, points: P, max: M, threshold, coreGaps, belowMin, unanswered: U, total: T, wouldPass, reasons, byStandard, byChapter };
}

export function pctColor(p: number | null | undefined, threshold = 75) {
  if (p == null) return "text-muted";
  if (p >= threshold) return "text-ok";
  if (p >= 50) return "text-warn";
  return "text-bad";
}
export function barColor(p: number | null | undefined, threshold = 75) {
  if (p == null) return "bg-line";
  if (p >= threshold) return "bg-ok";
  if (p >= 50) return "bg-warn";
  return "bg-bad";
}
