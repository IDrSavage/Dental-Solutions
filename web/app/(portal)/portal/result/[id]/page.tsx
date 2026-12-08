"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAssessment } from "@/lib/use-assessment";
import { UpgradeCta } from "@/components/upgrade-cta";
import { BackLink, Bar, ErrorBox, Loading, Notice, Pct, SectionTitle, Stat, StatRow } from "@/components/ui";
import { useLang } from "@/components/lang";

/** مستوى العميل حسب تقييمه الذاتي */
export default function SelfResult() {
  const { id } = useParams<{ id: string }>();
  const A = useAssessment(id);
  const { t, c: ct } = useLang();
  if (!A.loaded) return A.err ? <ErrorBox msg={A.err} /> : <Loading />;
  const head = A.head!, R = A.readiness!;
  const threshold = R.threshold;

  let full = 0, partial = 0, none = 0, needs = 0;
  for (const r of A.responses.values()) {
    if (r.needs_consultant) needs++;
    else if (!r.is_na && r.score === 2) full++;
    else if (!r.is_na && r.score === 1) partial++;
    else if (!r.is_na && r.score === 0) none++;
  }
  const coreGaps = R.coreGaps.length;
  const answered = R.total - R.unanswered;
  const incomplete = R.unanswered > 0;
  const level =
    R.overall == null ? { t: t("لم تبدأ التقييم بعد", "You have not started the assessment yet"), c: "text-muted" }
    : incomplete ? { t: t(`عدد البنود المُجاب عنها: ${answered} من ${R.total}، ويظهر المستوى بعد استكمال التقييم`, `You answered ${answered} of ${R.total} items. Your level shows once you finish`), c: "text-muted" }
    : R.overall >= threshold && coreGaps === 0 ? { t: t("ضمن حد الاعتماد مبدئياً", "Within the accreditation mark, provisionally"), c: "text-ok" }
    : R.overall >= threshold ? { t: t("النسبة جيدة، غير أن هناك معايير أساسية يجب استكمالها", "Good score, but some core standards must be completed"), c: "text-warn" }
    : R.overall >= 50 ? { t: t("قريب من حد الاعتماد", "Close to the accreditation mark"), c: "text-warn" }
    : { t: t("تحتاج المنشأة إلى عمل قبل الاعتماد", "Work is needed before accreditation"), c: "text-bad" };

  return (
    <>
      <BackLink href="/portal" label={t("منشأتي", "My facility")} />
      <div className="mt-2 mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <div className="eyebrow">{t("مستوى الجاهزية · بحسب تقييمك الذاتي", "Readiness level · based on your self-assessment")}</div>
          <h1 className="mt-1 text-2xl font-bold">{head.facilities?.name}</h1>
        </div>
        <Link href={`/portal/assessment/${id}`} className="btn btn-ghost">{R.unanswered > 0 ? t("استكمال التقييم", "Continue the assessment") : t("تعديل الإجابات", "Edit your answers")}</Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="card p-6 sm:p-8">
          <div className="flex flex-wrap items-end gap-4">
            {incomplete && R.overall != null
              ? <span className="num text-6xl font-semibold text-muted">{R.overall}%</span>
              : <Pct value={R.overall} threshold={threshold} className="text-6xl" />}
            <div className={`pb-2 text-[15px] font-semibold ${level.c}`}>{level.t}</div>
          </div>
          <Bar value={R.overall} threshold={threshold} className="mt-5 h-2.5" />
          <div className="mt-2 flex justify-between text-[11.5px] text-muted"><span>0%</span><span>{t("حد الاعتماد", "Accreditation mark")} {threshold}%</span><span>100%</span></div>
          {R.unanswered > 0 && (
            <div className="mt-6">
              <Notice tone="warn">
                {t(`البنود المتبقية دون إجابة: ${R.unanswered}${needs > 0 ? `، منها ${needs} اخترت لها «يحتاج إلى مستشار»` : ""}. يُحتسب البند غير المُجاب عنه صفراً، ولذلك ترتفع النسبة كلما استكملت الإجابة، ولا تُعدّ مستواك النهائي إلا بعد اكتمال التقييم.`,
                  `${R.unanswered} items are still unanswered${needs > 0 ? `, ${needs} of them marked “Needs consultant”` : ""}. Unanswered items count as zero, so the score rises as you go and is not your final level until the assessment is complete.`)}
              </Notice>
            </div>
          )}
        </div>
        <UpgradeCta facilityId={head.facility_id} facilityName={head.facilities?.name ?? ""} />
      </div>

      <div className="mt-6">
        <StatRow>
          <Stat label={t("بنود مستوفاة", "Met")} value={full} tone="text-ok" />
          <Stat label={t("مستوفاة جزئياً", "Partially met")} value={partial} tone="text-warn" />
          <Stat label={t("غير مستوفاة", "Not met")} value={none} tone="text-bad" />
          <Stat label={t("تحتاج إلى مستشار", "Need a consultant")} value={needs} hint={coreGaps ? t(`معايير أساسية غير مكتملة: ${coreGaps}`, `${coreGaps} core standards incomplete`) : undefined} />
        </StatRow>
      </div>

      <SectionTitle>{t("بحسب المجال", "By area")}</SectionTitle>
      <div className="card divide-y divide-line">
        {R.byChapter.filter((c) => c.applicable).map((c) => (
          <div key={c.chapter.id} className="grid items-center gap-x-6 gap-y-1.5 px-5 py-3.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_5rem]">
            <div className="text-[14px] font-semibold">{ct(c.chapter.title_ar, c.chapter.title_en).text}</div>
            <Bar value={c.pct} threshold={threshold} />
            <div className="text-[13px] sm:text-end">
              <Pct value={c.pct} threshold={threshold} />
              {c.unanswered > 0 && <span className="ms-2 text-[11px] text-muted">{t("المتبقي", "Left")} {c.unanswered}</span>}
            </div>
          </div>
        ))}
      </div>
      {A.err && <div className="mt-4"><ErrorBox msg={A.err} /></div>}
    </>
  );
}
