"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { BackLink, Bar, Brand, ErrorBox, Loading, Notice, Pct, Stat, StatRow, Verdict } from "@/components/ui";
import { useAssessment } from "@/lib/use-assessment";
import { ASSESSMENT_TYPE, FACILITY_TYPE, fmtDate } from "@/lib/labels";

export default function ReportPage() {
  const { id } = useParams<{ id: string }>();
  const { s } = useSession();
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
      substandard_id: g.sub.id, title: `استيفاء ${g.sub.code}`, description: g.r!.note,
      priority: g.st.is_core ? "critical" : g.r!.score === 0 ? "high" : "medium", created_by: s.userId,
    }));
    const { error } = await supabase().from("action_items").insert(rows);
    setBusy(false);
    if (error) return A.setErr(errMsg(error));
    setDone(`تمت إضافة ${rows.length} بند لخطة العمل`);
    A.reload();
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <BackLink href={`/assessments/${id}`} label="العودة للتقييم" />
        <div className="flex gap-2">
          {s.role !== "viewer" && missingActions.length > 0 && (
            <button className="btn btn-ghost" disabled={busy} onClick={createActions}>إنشاء خطة عمل لكل الفجوات ({missingActions.length})</button>
          )}
          <button className="btn btn-primary" onClick={() => window.print()}>طباعة / PDF</button>
        </div>
      </div>
      <ErrorBox msg={A.err} />
      {done && <div className="no-print"><Notice tone="ok">{done} - <Link className="underline" href={`/facilities/${head.facility_id}/actions`}>فتح خطة العمل</Link></Notice></div>}

      <div className="card mb-6 overflow-hidden">
        <div className="flex items-center justify-between bg-brand-900 px-6 py-4"><Brand tone="light" />
          <div className="text-left text-[11px] text-white/60">تقرير داخلي<br />تقدير للجاهزية وليس قرار اعتماد رسمي</div></div>
        <div className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="eyebrow">تقرير الجاهزية والفجوات</div>
            <h1 className="mt-1 text-[22px] font-bold">{head.facilities?.name}</h1>
            <div className="mt-1 text-sm text-muted">
              {head.facilities?.clients?.name} - {FACILITY_TYPE[head.facilities?.facility_type ?? ""]} - {head.facilities?.city}
            </div>
            <div className="mt-1 text-sm text-muted">
              {head.title} ({ASSESSMENT_TYPE[head.type]}) - {fmtDate(head.started_at ?? head.created_at)} - {prog.name_ar} ({prog.edition})
            </div>
          </div>
          <div className="text-left">
            <Pct value={R.overall} threshold={threshold} className="text-5xl" />
            <div className="mt-2"><Verdict pass={R.wouldPass} hasData={R.overall != null} incomplete={R.unanswered > 0} /></div>
          </div>
        </div>
        <Bar value={R.overall} threshold={threshold} className="mt-5 h-2" />
        <div className="mt-2 text-xs text-muted">
          حد النجاح {threshold}٪{prog.core_must_be_full ? " + كل المعايير الأساسية مستوفاة بالكامل" : ""}
          {prog.min_standard_pct != null ? ` + ما في معيار تحت ${prog.min_standard_pct}٪` : ""}.
          الحساب = مجموع الدرجات ÷ الحد الأعلى للمعايير الفرعية المقيّمة والمنطبقة.
        </div>
        {R.unanswered > 0 && R.overall != null && (
          <div className="mt-4 border-s-2 border-warn bg-warn-soft p-4 text-sm">
            <span className="font-bold text-warn">التقييم غير مكتمل: </span>
            {R.unanswered} معيار فرعي من {R.total} بدون تقييم. النسبة الحالية محسوبة على ما تم تقييمه فقط، والقرار النهائي يظهر بعد اكتمال التقييم.
          </div>
        )}
        {R.reasons.length > 0 && R.overall != null && (
          <div className="mt-4 border-s-2 border-bad bg-bad-soft p-4 text-sm">
            <div className="mb-1 font-bold text-bad">أسباب عدم الجاهزية</div>
            <ul className="list-inside list-disc space-y-0.5">{R.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          </div>
        )}
        </div>
      </div>

      <StatRow>
        <Stat label="غير مستوفى (0)" value={zero.length} tone="text-bad" />
        <Stat label="مستوفى جزئياً (1)" value={partial.length} tone="text-warn" />
        <Stat label="معايير أساسية ناقصة" value={R.coreGaps.length} tone={R.coreGaps.length ? "text-bad" : "text-ok"} />
        <Stat label="بدون تقييم" value={R.unanswered} hint={`من ${R.total} معيار فرعي`} />
      </StatRow>

      <div className="card mb-6 p-6">
        <h2 className="mb-4 text-[15px] font-bold">الجاهزية حسب الفصل</h2>
        <div className="space-y-3">
          {R.byChapter.map((c) => (
            <div key={c.chapter.id} className="grid grid-cols-[minmax(0,14rem)_1fr_4rem] items-center gap-3 text-sm">
              <div><span className="code text-xs text-muted">{c.chapter.code}</span> {c.chapter.title_ar}</div>
              {c.applicable ? <Bar value={c.pct} threshold={threshold} /> : <div className="text-xs text-muted">لا ينطبق</div>}
              <div className="text-left">{c.applicable && <Pct value={c.pct} threshold={threshold} />}</div>
            </div>
          ))}
        </div>
      </div>

      {(R.coreGaps.length > 0 || R.belowMin.length > 0) && (
        <div className="card mb-6 p-6">
          <h2 className="mb-3 font-bold text-bad">معايير تمنع الاعتماد</h2>
          <div className="space-y-2 text-sm">
            {R.coreGaps.map((x) => (
              <div key={"c" + x.standard.id} className="flex items-start gap-3">
                <span className="chip bg-bad-soft text-bad">أساسي</span><span className="code font-semibold">{x.standard.code}</span>
                <span className="en flex-1 text-muted">{x.standard.statement_en}</span><Pct value={x.pct} threshold={100} />
              </div>
            ))}
            {R.belowMin.filter((x) => !R.coreGaps.includes(x)).map((x) => (
              <div key={"m" + x.standard.id} className="flex items-start gap-3">
                <span className="chip bg-bad-soft text-bad">تحت {prog.min_standard_pct}٪</span><span className="code font-semibold">{x.standard.code}</span>
                <span className="en flex-1 text-muted">{x.standard.statement_en}</span><Pct value={x.pct} threshold={threshold} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card p-6">
        <h2 className="mb-4 text-[15px] font-bold">قائمة الفجوات ({gaps.length})</h2>
        {gaps.length === 0 ? <div className="text-sm text-muted">لا توجد فجوات في المعايير المقيّمة.</div> : (
          <table className="tbl">
            <thead><tr>
              <th>الرمز</th><th>المعيار الفرعي</th><th>الدرجة</th><th>الملاحظة</th>
            </tr></thead>
            <tbody>
              {gaps.map(({ sub, r, st }) => (
                <tr key={sub.id} className="align-top">
                  <td className="code whitespace-nowrap font-semibold">{sub.code}{st.is_core && <span className="chip mr-1 bg-bad-soft text-bad">C</span>}</td>
                  <td className="en">{sub.text_en}</td>
                  <td>{r!.score === 0 ? <span className="chip bg-bad-soft text-bad">0</span> : <span className="chip bg-warn-soft text-warn">1</span>}</td>
                  <td className="text-xs text-muted">{r!.note ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-6 text-center text-xs text-muted">حلول الأسنان Dental Solutions للاستشارات وتطوير الأعمال - تقرير داخلي، تقدير للجاهزية وليس قرار اعتماد رسمي</p>
    </div>
  );
}
