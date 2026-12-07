"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase, errMsg } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { Bar, Empty, ErrorBox, Loading, PageHeader, Pct, SectionTitle, Stat, StatRow, Verdict } from "@/components/ui";
import { FACILITY_TYPE, daysUntil, fmtDate } from "@/lib/labels";

type Row = {
  id: string; name: string; facility_type: string; city: string | null; target_survey_date: string | null;
  clients: { name: string } | null;
  latest?: { id: string; title: string | null; overall_pct: number | null; would_pass: boolean | null; unanswered_items: number; core_gaps: number };
  openActions: number;
};

export default function Dashboard() {
  const { s } = useSession();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const sb = supabase();
      const [f, a, r, act] = await Promise.all([
        sb.from("facilities").select("id, name, facility_type, city, target_survey_date, clients(name)").order("created_at"),
        sb.from("assessments").select("id, facility_id, title, created_at, status").neq("status", "archived").order("created_at", { ascending: false }),
        sb.from("v_assessment_readiness").select("assessment_id, overall_pct, would_pass, unanswered_items, core_gaps"),
        sb.from("action_items").select("facility_id, status").in("status", ["open", "in_progress"]),
      ]);
      const e = f.error || a.error || r.error || act.error;
      if (e) return setErr(errMsg(e));
      const ready = new Map((r.data ?? []).map((x) => [x.assessment_id, x]));
      const out: Row[] = (f.data ?? []).map((fac) => {
        const asm = (a.data ?? []).find((x) => x.facility_id === fac.id);
        const rd = asm ? ready.get(asm.id) : undefined;
        return {
          ...(fac as unknown as Row),
          latest: asm ? { id: asm.id, title: asm.title, overall_pct: rd?.overall_pct ?? null, would_pass: rd?.would_pass ?? null,
            unanswered_items: rd?.unanswered_items ?? 0, core_gaps: rd?.core_gaps ?? 0 } : undefined,
          openActions: (act.data ?? []).filter((x) => x.facility_id === fac.id).length,
        };
      });
      setRows(out);
    })();
  }, []);

  if (err) return <ErrorBox msg={err} />;
  if (!rows) return <Loading />;

  const assessed = rows.filter((r) => r.latest?.overall_pct != null);
  const avg = assessed.length ? Math.round(assessed.reduce((t, r) => t + Number(r.latest!.overall_pct), 0) / assessed.length * 10) / 10 : null;
  const complete = assessed.filter((r) => r.latest!.unanswered_items === 0);
  const ready = complete.filter((r) => r.latest!.would_pass).length;
  const upcoming = rows.filter((r) => r.target_survey_date && (daysUntil(r.target_survey_date) ?? -1) >= 0)
    .sort((x, y) => x.target_survey_date!.localeCompare(y.target_survey_date!))[0];

  return (
    <>
      <PageHeader eyebrow="لوحة المتابعة" title={`أهلاً ${s.fullName}`} sub={s.orgName}
        actions={s.role === "owner" && <Link href="/clients" className="btn btn-primary">+ عميل أو منشأة</Link>} />
      <StatRow>
        <Stat label="المنشآت" value={rows.length} />
        <Stat label="متوسط الجاهزية" value={<Pct value={avg} />} hint={`${assessed.length} منشأة عليها تقييم`} />
        <Stat label="جاهزة للاعتماد" value={<span dir="ltr">{ready} / {complete.length}</span>} tone="text-ok"
          hint={complete.length < assessed.length ? `${assessed.length - complete.length} تقييم غير مكتمل لا يُحسب` : "من التقييمات المكتملة"} />
        <Stat label="أقرب زيارة سباهي" value={upcoming ? `${daysUntil(upcoming.target_survey_date)} يوم` : "-"}
          hint={upcoming ? `${upcoming.name} - ${fmtDate(upcoming.target_survey_date)}` : "لا توجد مواعيد"} />
      </StatRow>
      <SectionTitle aside={`${rows.length} منشأة`}>المنشآت</SectionTitle>

      {rows.length === 0 ? (
        <Empty title="ما فيه منشآت بعد">
          {s.role === "owner" ? <>ابدأ بإضافة عميل ومنشأة من <Link className="text-brand-700 underline" href="/clients">صفحة العملاء</Link>.</>
            : "اطلب من مدير المكتب يعيّنك على منشأة."}
        </Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>المنشأة</th>
                <th>النوع</th>
                <th>الجاهزية</th>
                <th>القرار المتوقع</th>
                <th>خطة العمل</th>
                <th>زيارة سباهي</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const d = daysUntil(r.target_survey_date);
                return (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/facilities/${r.id}`} className="font-semibold text-ink hover:text-brand-500 hover:underline">{r.name}</Link>
                      <div className="text-xs text-muted">{r.clients?.name}{r.city ? ` - ${r.city}` : ""}</div>
                    </td>
                    <td className="text-muted">{FACILITY_TYPE[r.facility_type]}</td>
                    <td className="w-52">
                      {r.latest ? (
                        <Link href={`/assessments/${r.latest.id}`} className="block">
                          <div className="flex items-center justify-between text-[13px]"><Pct value={r.latest.overall_pct} />
                            {r.latest.unanswered_items > 0 && <span className="text-muted">متبقي {r.latest.unanswered_items}</span>}</div>
                          <Bar value={r.latest.overall_pct} className="mt-1.5" />
                        </Link>
                      ) : <span className="text-xs text-muted">بدون تقييم</span>}
                    </td>
                    <td><Verdict pass={!!r.latest?.would_pass} hasData={r.latest?.overall_pct != null} incomplete={(r.latest?.unanswered_items ?? 0) > 0} /></td>
                    <td>
                      <Link href={`/facilities/${r.id}/actions`} className="text-brand-700 hover:underline">{r.openActions} مفتوح</Link>
                    </td>
                    <td className="text-xs">
                      {r.target_survey_date ? <>{fmtDate(r.target_survey_date)}
                        {d != null && d >= 0 && <div className={d < 30 ? "font-semibold text-bad" : "text-muted"}>بعد {d} يوم</div>}</> : "-"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
