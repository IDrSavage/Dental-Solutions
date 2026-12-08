// دورة مراجعة الوثيقة بحسب نوعها، بالأشهر. القاعدة من مقيّم الاعتماد في الفريق وتُراجَع عند الحاجة:
//   الخطة الاستراتيجية من 3 إلى 5 سنوات، وبقية الخطط سنوية،
//   والصلاحيات السريرية والدلائل الإرشادية كل سنتين، وما عدا ذلك (السياسات) كل 3 سنوات.
// النوع يُستنتج من اسم الوثيقة، فلا يحتاج إلى عمود في قاعدة البيانات.
export type CycleKind = "strategic" | "plan" | "privileges" | "guideline" | "policy";
export type Cycle = { kind: CycleKind; min: number; max: number };

const CYCLES: Record<CycleKind, Cycle> = {
  strategic: { kind: "strategic", min: 36, max: 60 },
  plan: { kind: "plan", min: 12, max: 12 },
  privileges: { kind: "privileges", min: 24, max: 24 },
  guideline: { kind: "guideline", min: 24, max: 24 },
  policy: { kind: "policy", min: 36, max: 36 },
};

export function reviewCycle(...names: (string | null | undefined)[]): Cycle {
  const s = names.filter(Boolean).join(" | ").toLowerCase();
  if (/strategic plan|خطة استراتيجية|الخطة الاستراتيجية/.test(s)) return CYCLES.strategic;
  if (/guideline|دلائل إرشادية|الدلائل الإرشادية|دليل إرشادي|الدليل الإرشادي/.test(s)) return CYCLES.guideline;
  // «سياسة منح الصلاحيات» أو «سياسة خطة كذا» تبقى سياسة
  if (/polic|سياس/.test(s)) return CYCLES.policy;
  if (/privileg|صلاحيات سريرية|الصلاحيات السريرية|امتيازات/.test(s)) return CYCLES.privileges;
  if (/\bplans?\b|خطة|خطط/.test(s)) return CYCLES.plan;
  return CYCLES.policy;
}

/** دورة مراجعة وثيقة من قائمة الوثائق المطلوبة. فارغة للتقارير والسجلات والشهادات والعقود، فهذه لا تُعتمد ثم تُراجَع دورياً. */
export function docCycle(nameEn: string | null | undefined): Cycle | null {
  const s = (nameEn ?? "").toLowerCase();
  if (/guideline/.test(s)) return CYCLES.guideline;
  if (/polic|procedure/.test(s)) return CYCLES.policy;
  if (/report|record|minutes|certificate|licen[cs]e|\blists?\b|inventory|register|contract|survey|project|indicator/.test(s)) return null;
  if (/strategic plan/.test(s)) return CYCLES.strategic;
  if (/\bplans?\b/.test(s)) return CYCLES.plan;
  return CYCLES.policy;
}

/** تاريخ + عدد أشهر، بصيغة YYYY-MM-DD */
export function addMonths(date: string, months: number) {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(y, m - 1 + months, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(Math.min(d, last))}`;
}

/** over: المدة بين الاعتماد والمراجعة أطول من الدورة. under: أقصر منها. */
export function cycleCheck(c: Cycle, approvedOn: string | null, reviewOn: string | null): "ok" | "over" | "under" | null {
  if (!approvedOn || !reviewOn) return null;
  // يوم واحد زائد عن الدورة يُعد تجاوزاً
  if (reviewOn > addMonths(approvedOn, c.max)) return "over";
  if (reviewOn < addMonths(approvedOn, c.min)) return "under";
  return "ok";
}
