"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { BackLink, Bar, Brand, ErrorBox, Loading, Notice, Pct, Stat, StatRow, Verdict } from "@/components/ui";
import { useAssessment } from "@/lib/use-assessment";
import { useLang } from "@/components/lang";

export default function ReportPage() {
  const { id } = useParams<{ id: string }>();
  const { s } = useSession();
  const { t, L, c: ct, fmtDate, asmTitle } = useLang();
  const A = useAssessment(id);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");

  const gaps = useMemo(() => {
    const stdById = new Map(A.standards.map((x) => [x.id, x]));
    const chById = new Map(A.chapters.map((c) => [c.id, c]));
    return A.subs
      .map((sub) => ({ sub, r: A.responses.get(sub.id), st: stdById.get(sub.standard_id)! }))
      .filter(({ r, st }) => r && !r.is_na && r.score != null && r.score < 2 && A.applicable.get(st.chapter_id) !== false)
      .map((g) => ({ ...g, ch: chById.get(g.st.chapter_id)! }))
      .sort((a, b) => a.ch.sort_order - b.ch.sort_order || a.st.sort_order - b.st.sort_order || a.sub.sort_order - b.sub.sort_order);
  }, [A.subs, A.responses, A.standards, A.chapters, A.applicable]);

  if (!A.loaded) return A.err ? <ErrorBox msg={A.err} /> : <Loading />;
  const head = A.head!, prog = head.standard_programs!, R = A.readiness!;
  const threshold = Number(prog.pass_threshold_pct);
  const zero = gaps.filter((g) => g.r!.score === 0), partial = gaps.filter((g) => g.r!.score === 1);
  const missingActions = gaps.filter((g) => !A.actionSubs.has(g.sub.id));

  async function createActions() {
    setBusy(true);
    const rows = missingActions.map((g) => ({
      org_id: head.org_id, facility_id: head.facility_id, assessment_id: head.id, response_id: g.r!.id ?? null,
      substandard_id: g.sub.id, title: t(`استيفاء ${g.sub.code}`, `Meet ${g.sub.code}`), description: g.r!.note,
      priority: g.st.is_core ? "critical" : g.r!.score === 0 ? "high" : "medium", created_by: s.userId,
    }));
    const { error } = await supabase().from("action_items").insert(rows);
    setBusy(false);
    if (error) return A.setErr(errMsg(error));
    setDone(t(`تمت إضافة البنود إلى خطة العمل، وعددها ${rows.length}`, `${rows.length} items added to the action plan`));
    A.reload();
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <BackLink href={`/assessments/${id}`} label={t("العودة إلى التقييم", "Back to the assessment")} />
        <div className="flex gap-2">
          {s.role !== "viewer" && missingActions.length > 0 && (
            <button className="btn btn-ghost" disabled={busy} onClick={createActions}>{t("إنشاء خطة عمل لجميع الفجوات", "Create action items for all gaps")} ({missingActions.length})</button>
          )}
        </div>
      </div>
      <ErrorBox msg={A.err} />
      {done && <div className="no-print"><Notice tone="ok">{done} - <Link className="underline" href={`/facilities/${head.facility_id}/actions`}>{t("فتح خطة العمل", "Open the action plan")}</Link></Notice></div>}

      <div className="card mb-6 overflow-hidden">
        <div className="flex items-center justify-between bg-brand-900 px-6 py-4"><Brand tone="light" />
          <div className="text-end text-[11px] text-white/60">{t("تقرير داخلي", "Internal report")}<br />{t("تقدير للجاهزية وليس قرار اعتماد رسمي", "A readiness estimate, not an official accreditation decision")}</div></div>
        <div className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="eyebrow">{t("تقرير الجاهزية والفجوات", "Readiness and gap report")}</div>
            <h1 className="mt-1 text-[22px] font-bold">{head.facilities?.name}</h1>
            <div className="mt-1 text-sm text-muted">
              {head.facilities?.clients?.name} - {L.FACILITY_TYPE[head.facilities?.facility_type ?? ""]} - {head.facilities?.city}
            </div>
            <div className="mt-1 text-sm text-muted">
              {asmTitle(head.title)} ({L.ASSESSMENT_TYPE[head.type]}) - {fmtDate(head.started_at ?? head.created_at)} - {ct(prog.name_ar, prog.name_en).text} ({prog.edition})
            </div>
          </div>
          <div className="text-end">
            <Pct value={R.overall} threshold={threshold} className="text-5xl" />
            <div className="mt-2"><Verdict pass={R.wouldPass} hasData={R.overall != null} incomplete={R.unanswered > 0} /></div>
          </div>
        </div>
        <Bar value={R.overall} threshold={threshold} className="mt-5 h-2" />
        <div className="mt-2 text-xs text-muted">
          {t(`حد الاجتياز ${threshold}٪${prog.core_must_be_full ? " مع استيفاء جميع المعايير الأساسية بالكامل" : ""}${prog.min_standard_pct != null ? ` وألا تقل نسبة أي معيار عن ${prog.min_standard_pct}٪` : ""}. تُحتسب النسبة بقسمة مجموع الدرجات على الحد الأعلى لجميع المعايير الفرعية المنطبقة، ويُحتسب غير المقيَّم صفراً.`,
            `Pass mark ${threshold}%${prog.core_must_be_full ? " + all core standards fully met" : ""}${prog.min_standard_pct != null ? ` + no standard below ${prog.min_standard_pct}%` : ""}. Score = total points ÷ the maximum for all applicable sub-standards; unassessed items count as zero.`)}
        </div>
        {R.unanswered > 0 && R.overall != null && (
          <div className="mt-4 border-s-2 border-warn bg-warn-soft p-4 text-sm">
            <span className="font-bold text-warn">{t("التقييم غير مكتمل: ", "Assessment incomplete: ")}</span>
            {t(`المعايير الفرعية غير المقيَّمة: ${R.unanswered} من ${R.total}، وتُحتسب صفراً. ترتفع النسبة مع كل بند يُقيَّم، ويظهر القرار النهائي بعد اكتمال التقييم.`,
              `${R.unanswered} of ${R.total} sub-standards are unanswered and count as zero. The score rises with each assessed item, and the final decision shows once the assessment is complete.`)}
          </div>
        )}
        {R.reasons.length > 0 && R.overall != null && (
          <div className="mt-4 border-s-2 border-bad bg-bad-soft p-4 text-sm">
            <div className="mb-1 font-bold text-bad">{t("أسباب عدم الجاهزية", "Why it is not ready")}</div>
            <ul className="list-inside list-disc space-y-0.5">{R.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          </div>
        )}
        </div>
      </div>

      <StatRow>
        <Stat label={t("غير مستوفى (0)", "Not met (0)")} value={zero.length} tone="text-bad" />
        <Stat label={t("مستوفى جزئياً (1)", "Partially met (1)")} value={partial.length} tone="text-warn" />
        <Stat label={t("معايير أساسية غير مكتملة", "Core standards incomplete")} value={R.coreGaps.length} tone={R.coreGaps.length ? "text-bad" : "text-ok"} />
        <Stat label={t("دون تقييم", "Unanswered")} value={R.unanswered} hint={t(`من إجمالي ${R.total}`, `of ${R.total} sub-standards`)} />
      </StatRow>

      <div className="card mb-6 p-6">
        <h2 className="mb-4 text-[15px] font-bold">{t("الجاهزية بحسب الفصل", "Readiness by chapter")}</h2>
        <div className="space-y-3">
          {R.byChapter.map((c) => (
            <div key={c.chapter.id} className="grid grid-cols-[minmax(0,14rem)_1fr_4rem] items-center gap-3 text-sm">
              <div><span className="code text-xs text-muted">{c.chapter.code}</span> {ct(c.chapter.title_ar, c.chapter.title_en).text}</div>
              {c.applicable ? <Bar value={c.pct} threshold={threshold} /> : <div className="text-xs text-muted">{t("لا ينطبق", "Not applicable")}</div>}
              <div className="text-end">{c.applicable && <Pct value={c.pct} threshold={threshold} />}</div>
            </div>
          ))}
        </div>
      </div>

      {(R.coreGaps.length > 0 || R.belowMin.length > 0) && (
        <div className="card mb-6 p-6">
          <h2 className="mb-3 font-bold text-bad">{t("معايير تمنع الاعتماد", "Standards blocking accreditation")}</h2>
          <div className="space-y-2 text-sm">
            {R.coreGaps.map((x) => (
              <div key={"c" + x.standard.id} className="flex items-start gap-3">
                <span className="chip bg-bad-soft text-bad">{t("أساسي", "Core")}</span><span className="code font-semibold">{x.standard.code}</span>
                <span className={`${ct(x.standard.statement_ar, x.standard.statement_en).cls} flex-1 text-muted`}>{ct(x.standard.statement_ar, x.standard.statement_en).text}</span><Pct value={x.pct} threshold={100} />
              </div>
            ))}
            {R.belowMin.filter((x) => !R.coreGaps.includes(x)).map((x) => (
              <div key={"m" + x.standard.id} className="flex items-start gap-3">
                <span className="chip bg-bad-soft text-bad">{t(`أقل من ${prog.min_standard_pct}٪`, `Below ${prog.min_standard_pct}%`)}</span><span className="code font-semibold">{x.standard.code}</span>
                <span className={`${ct(x.standard.statement_ar, x.standard.statement_en).cls} flex-1 text-muted`}>{ct(x.standard.statement_ar, x.standard.statement_en).text}</span><Pct value={x.pct} threshold={threshold} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card p-6">
        <h2 className="mb-4 text-[15px] font-bold">{t("قائمة الفجوات", "Gap list")} ({gaps.length})</h2>
        {gaps.length === 0 ? <div className="text-sm text-muted">{t("لا توجد فجوات في المعايير المقيّمة.", "No gaps in the assessed standards.")}</div> : (
          <table className="tbl">
            <thead><tr>
              <th>{t("الرمز", "Code")}</th><th>{t("المعيار الفرعي", "Sub-standard")}</th><th>{t("الدرجة", "Score")}</th><th>{t("التعليق", "Comment")}</th>
            </tr></thead>
            <tbody>
              {gaps.map(({ sub, r, st }) => (
                <tr key={sub.id} className="align-top">
                  <td className="code whitespace-nowrap font-semibold">{sub.code}{st.is_core && <span className="chip ms-1 bg-bad-soft text-bad">C</span>}</td>
                  <td className={ct(sub.text_ar, sub.text_en).cls}>{ct(sub.text_ar, sub.text_en).text}</td>
                  <td>{r!.score === 0 ? <span className="chip bg-bad-soft text-bad">0</span> : <span className="chip bg-warn-soft text-warn">1</span>}</td>
                  <td className="text-xs text-muted">{r!.note ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-6 text-center text-xs text-muted">{t("حلول الأسنان Dental Solutions للاستشارات وتطوير الأعمال - تقرير داخلي، تقدير للجاهزية وليس قرار اعتماد رسمي", "Dental Solutions for Consulting and Business Development - internal report, a readiness estimate and not an official accreditation decision")}</p>
    </div>
  );
}
