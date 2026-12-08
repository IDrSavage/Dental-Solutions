"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase, errMsg } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { Bar, Empty, ErrorBox, Loading, PageHeader, Pct, SectionTitle, Stat, StatRow, Verdict } from "@/components/ui";
import { daysAr, daysUntil } from "@/lib/labels";
import { useLang } from "@/components/lang";

type Row = {
  id: string; name: string; facility_type: string; city: string | null; target_survey_date: string | null;
  clients: { name: string } | null;
  latest?: { id: string; title: string | null; self: boolean; overall_pct: number | null; would_pass: boolean | null; unanswered_items: number; core_gaps: number };
  openActions: number;
};

export default function Dashboard() {
  const { s } = useSession();
  const { t, L, en, fmtDate } = useLang();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const sb = supabase();
      const [f, a, r, act] = await Promise.all([
        sb.from("facilities").select("id, name, facility_type, city, target_survey_date, clients(name)").order("created_at"),
        sb.from("assessments").select("id, facility_id, title, created_at, status, by_client").neq("status", "archived").order("created_at", { ascending: false }),
        sb.from("v_assessment_readiness").select("assessment_id, overall_pct, would_pass, unanswered_items, core_gaps"),
        sb.from("action_items").select("facility_id, status").in("status", ["open", "in_progress"]),
      ]);
      const e = f.error || a.error || r.error || act.error;
      if (e) return setErr(errMsg(e));
      const ready = new Map((r.data ?? []).map((x) => [x.assessment_id, x]));
      const out: Row[] = (f.data ?? []).map((fac) => {
        const mine = (a.data ?? []).filter((x) => x.facility_id === fac.id);
        const asm = mine.find((x) => !x.by_client) ?? mine[0];   // تقييم المكتب أولاً، وإلا التقييم الذاتي
        const rd = asm ? ready.get(asm.id) : undefined;
        return {
          ...(fac as unknown as Row),
          latest: asm ? { id: asm.id, title: asm.title, self: !!asm.by_client, overall_pct: rd?.overall_pct ?? null, would_pass: rd?.would_pass ?? null,
            unanswered_items: rd?.unanswered_items ?? 0, core_gaps: rd?.core_gaps ?? 0 } : undefined,
          openActions: (act.data ?? []).filter((x) => x.facility_id === fac.id).length,
        };
      });
      setRows(out);
    })();
  }, []);

  if (err) return <ErrorBox msg={err} />;
  if (!rows) return <Loading />;

  const assessed = rows.filter((r) => r.latest?.overall_pct != null && !r.latest.self);
  const selfOnly = rows.filter((r) => r.latest?.self).length;
  const avg = assessed.length ? Math.round(assessed.reduce((t, r) => t + Number(r.latest!.overall_pct), 0) / assessed.length * 10) / 10 : null;
  const complete = assessed.filter((r) => r.latest!.unanswered_items === 0);
  const ready = complete.filter((r) => r.latest!.would_pass).length;
  const upcoming = rows.filter((r) => r.target_survey_date && (daysUntil(r.target_survey_date) ?? -1) >= 0)
    .sort((x, y) => x.target_survey_date!.localeCompare(y.target_survey_date!))[0];

  return (
    <>
      <PageHeader eyebrow={t("لوحة المتابعة", "Dashboard")} title={t(`مرحباً ${s.fullName}`, `Welcome, ${s.fullName}`)} sub={s.orgName}
        actions={s.role === "owner" && <Link href="/clients" className="btn btn-primary">{t("+ عميل أو منشأة", "+ Client or facility")}</Link>} />
      <StatRow>
        <Stat label={t("المنشآت", "Facilities")} value={rows.length} />
        <Stat label={t("متوسط الجاهزية", "Average readiness")} value={complete.length < assessed.length && avg != null ? <span className="num text-muted">{avg}%</span> : <Pct value={avg} />} hint={t(`منشآت قيّمها المكتب: ${assessed.length}${selfOnly ? `، وبتقييم ذاتي فقط: ${selfOnly}` : ""}`, `${assessed.length} assessed by the office${selfOnly ? `, ${selfOnly} self-assessed only` : ""}`)} />
        <Stat label={t("جاهزة للاعتماد", "Ready for accreditation")} value={<span dir="ltr">{ready} / {complete.length}</span>} tone="text-ok"
          hint={complete.length < assessed.length ? t(`تقييمات غير مكتملة لا تُحتسب: ${assessed.length - complete.length}`, `${assessed.length - complete.length} incomplete, not counted`) : t("من التقييمات المكتملة", "Of completed assessments")} />
        <Stat label={t("أقرب زيارة سباهي", "Next CBAHI survey")} value={upcoming ? t(daysAr(daysUntil(upcoming.target_survey_date) ?? 0), `${daysUntil(upcoming.target_survey_date)} days`) : "-"}
          hint={upcoming ? <><bdi>{upcoming.name}</bdi> - {fmtDate(upcoming.target_survey_date)}</> : t("لا توجد مواعيد", "No dates set")} />
      </StatRow>
      <SectionTitle aside={en ? `${rows.length} ${rows.length === 1 ? "facility" : "facilities"}` : `عدد المنشآت: ${rows.length}`}>{t("المنشآت", "Facilities")}</SectionTitle>

      {rows.length === 0 ? (
        <Empty title={t("لا توجد منشآت بعد", "No facilities yet")}>
          {s.role === "owner"
            ? (en ? <>Start by adding a client and a facility from the <Link className="text-brand-700 underline" href="/clients">clients page</Link>.</>
              : <>ابدأ بإضافة عميل ومنشأة من <Link className="text-brand-700 underline" href="/clients">صفحة العملاء</Link>.</>)
            : t("اطلب من مدير المكتب تعيينك على منشأة.", "Ask the office manager to assign you to a facility.")}
        </Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t("المنشأة", "Facility")}</th>
                <th>{t("النوع", "Type")}</th>
                <th>{t("الجاهزية", "Readiness")}</th>
                <th>{t("القرار المتوقع", "Expected decision")}</th>
                <th>{t("خطة العمل", "Action plan")}</th>
                <th>{t("زيارة سباهي", "CBAHI survey")}</th>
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
                    <td className="text-muted">{L.FACILITY_TYPE[r.facility_type]}</td>
                    <td className="w-52">
                      {r.latest ? (
                        <Link href={`/assessments/${r.latest.id}`} className="block">
                          <div className="flex items-center justify-between text-[13px]"><span><Pct value={r.latest.overall_pct} />
                            {r.latest.self && <span className="chip ms-2 bg-accent-100 text-[11px] text-accent">{t("ذاتي", "Self")}</span>}</span>
                            {r.latest.unanswered_items > 0 && <span className="text-muted">{t("المتبقي", "Left")} {r.latest.unanswered_items}</span>}</div>
                          <Bar value={r.latest.overall_pct} className="mt-1.5" />
                        </Link>
                      ) : <span className="text-xs text-muted">{t("دون تقييم", "Not assessed")}</span>}
                    </td>
                    <td>{r.latest?.self ? <span className="text-xs text-muted">{t("بانتظار تقييم المكتب", "Awaiting office assessment")}</span>
                      : <Verdict pass={!!r.latest?.would_pass} hasData={r.latest?.overall_pct != null} incomplete={(r.latest?.unanswered_items ?? 0) > 0} />}</td>
                    <td>
                      <Link href={`/facilities/${r.id}/actions`} className="text-brand-700 hover:underline">{r.openActions} {t("مفتوح", "open")}</Link>
                    </td>
                    <td className="text-xs">
                      {r.target_survey_date ? <>{fmtDate(r.target_survey_date)}
                        {d != null && d >= 0 && <div className={d < 30 ? "font-semibold text-bad" : "text-muted"}>{t(`بعد ${daysAr(d)}`, `in ${d} days`)}</div>}</> : "-"}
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
