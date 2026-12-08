"use client";
import { useLang } from "@/components/lang";
import { cycleCheck, type Cycle } from "@/lib/review-cycle";

/** نص دورة المراجعة وتنبيه مخالفتها، بلغة الواجهة */
export function useCycle() {
  const { t } = useLang();
  const cycleText = (c: Cycle) => c.min !== c.max ? t(`من ${c.min / 12} إلى ${c.max / 12} سنوات`, `${c.min / 12} to ${c.max / 12} years`)
    : c.max === 12 ? t("سنة واحدة", "1 year") : c.max === 24 ? t("سنتان", "2 years") : t(`${c.max / 12} سنوات`, `${c.max / 12} years`);
  const cycleFlag = (c: Cycle, approved: string | null, review: string | null) => {
    const k = cycleCheck(c, approved, review);
    if (k === "over") return <div className="font-semibold text-bad">{t(`يجب ألا تتجاوز دورة المراجعة ${cycleText(c)}`, `The review cycle must not exceed ${cycleText(c)}`)}</div>;
    if (k === "under") return <div className="font-semibold text-warn">{t(`دورة المراجعة المعتمدة لهذا النوع ${cycleText(c)}`, `The review cycle for this type is ${cycleText(c)}`)}</div>;
    return null;
  };
  return { cycleText, cycleFlag };
}
