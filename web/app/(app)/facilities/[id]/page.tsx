"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { Bar, ErrorBox, Loading, Modal, PageHeader, Pct, SectionTitle, Tag, Verdict } from "@/components/ui";
import { FacilityNav } from "@/components/facility-nav";
import { FacilityForm, type FacilityValues } from "@/components/facility-form";
import { daysAr, daysUntil } from "@/lib/labels";
import { useLang } from "@/components/lang";

type Fac = {
  id: string; name: string; facility_type: string; city: string | null; moh_license_no: string | null;
  cbahi_registration_no: string | null; target_survey_date: string | null; org_id: string;
  clients: { id: string; name: string } | null; facility_services: { service: string }[];
  facility_members: { user_id: string; profiles: { full_name: string; email: string | null } | null }[];
};
type Asm = { id: string; title: string | null; type: string; status: string; started_at: string | null; created_at: string; by_client: boolean;
  standard_programs: { name_ar: string | null; name_en: string } | null };
type Ready = { assessment_id: string; overall_pct: number | null; would_pass: boolean; unanswered_items: number; core_gaps: number; standards_below_min: number };

export default function FacilityPage() {
  const { id } = useParams<{ id: string }>();
  const { s } = useSession();
  const { t, L, c: ct, en, fmtDate, asmTitle } = useLang();
  const router = useRouter();
  const [f, setF] = useState<Fac | null>(null);
  const [asms, setAsms] = useState<Asm[]>([]);
  const [ready, setReady] = useState<Map<string, Ready>>(new Map());
  const [members, setMembers] = useState<{ user_id: string; full_name: string; email: string | null }[]>([]);
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState(false);
  const [newAsm, setNewAsm] = useState<{ type: string; title: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const [fr, ar, rr] = await Promise.all([
      sb.from("facilities").select("id, name, facility_type, city, moh_license_no, cbahi_registration_no, target_survey_date, org_id, clients(id, name), facility_services(service), facility_members(user_id, profiles(full_name, email))").eq("id", id).maybeSingle(),
      sb.from("assessments").select("id, title, type, status, started_at, created_at, by_client, standard_programs(name_ar, name_en)").eq("facility_id", id).order("created_at", { ascending: false }),
      sb.from("v_assessment_readiness").select("assessment_id, overall_pct, would_pass, unanswered_items, core_gaps, standards_below_min").eq("facility_id", id),
    ]);
    const e = fr.error || ar.error || rr.error;
    if (e) return setErr(errMsg(e));
    if (!fr.data) return setErr(t("المنشأة غير موجودة أو ليست لديك صلاحية الوصول إليها", "Facility not found, or you do not have access to it"));
    setF(fr.data as unknown as Fac);
    setAsms((ar.data ?? []) as unknown as Asm[]);
    setReady(new Map((rr.data ?? []).map((r) => [r.assessment_id, r as Ready])));
    if (s.role === "owner") {
      const { data } = await sb.from("org_members").select("user_id, profiles(full_name, email)").eq("org_id", s.orgId);
      setMembers((data ?? []).map((m) => ({ user_id: m.user_id, ...(m.profiles as unknown as { full_name: string; email: string | null }) })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, s.role, s.orgId]);
  useEffect(() => { load(); }, [load]);

  async function startAssessment(e: React.FormEvent) {
    e.preventDefault();
    if (!newAsm) return;
    setBusy(true);
    const { data, error } = await supabase().rpc("create_assessment", { p_facility: id, p_type: newAsm.type, p_title: newAsm.title });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    router.push(`/assessments/${data}`);
  }

  async function toggleMember(uid: string, on: boolean) {
    const sb = supabase();
    const { error } = on
      ? await sb.from("facility_members").insert({ facility_id: id, user_id: uid })
      : await sb.from("facility_members").delete().eq("facility_id", id).eq("user_id", uid);
    if (error) setErr(errMsg(error));
    load();
  }

  if (!f) return err ? <ErrorBox msg={err} /> : <Loading />;
  const latest = asms.find((a) => !a.by_client) ?? asms[0];   // تقييم المكتب أولاً
  const lr = latest ? ready.get(latest.id) : undefined;
  const d = daysUntil(f.target_survey_date);
  const formInit: FacilityValues = {
    name: f.name, facility_type: f.facility_type, city: f.city ?? "", moh_license_no: f.moh_license_no ?? "",
    cbahi_registration_no: f.cbahi_registration_no ?? "", target_survey_date: f.target_survey_date ?? "",
    services: f.facility_services.map((x) => x.service),
  };
  const assigned = new Set(f.facility_members.map((m) => m.user_id));

  return (
    <>
      <PageHeader tabs={<FacilityNav id={id} />} eyebrow={t("منشأة", "Facility")} title={f.name} back={{ href: "/clients", label: f.clients?.name ?? t("العملاء", "Clients") }}
        sub={<>{L.FACILITY_TYPE[f.facility_type]}{f.city ? ` - ${f.city}` : ""}</>}
        actions={<>
          {s.role === "owner" && <button className="btn btn-ghost" onClick={() => setEditing(true)}>{t("تعديل البيانات", "Edit details")}</button>}
          <button className="btn btn-primary" onClick={() => setNewAsm({ type: asms.some((a) => !a.by_client) ? "follow_up" : "baseline", title: "" })}>{t("+ تقييم جديد", "+ New assessment")}</button>
        </>} />
      <ErrorBox msg={err} />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card p-5 md:col-span-2">
          <div className="eyebrow">{latest?.by_client ? t("آخر تقييم · ذاتي من العميل، ولا يوجد تقييم من المكتب بعد", "Latest assessment · client self-assessment, no office assessment yet") : t("آخر تقييم", "Latest assessment")}</div>
          {latest && lr ? (
            <div className="mt-2">
              <div className="flex flex-wrap items-center gap-4">
                <Pct value={lr.overall_pct} className="text-4xl" />
                {!latest.by_client && <Verdict pass={lr.would_pass} hasData={lr.overall_pct != null} incomplete={lr.unanswered_items > 0} />}
                <div className="text-sm text-muted">{asmTitle(latest.title)}</div>
              </div>
              <Bar value={lr.overall_pct} className="mt-4 h-2" />
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-muted">
                <span>{t("معايير أساسية غير مكتملة:", "Core standards incomplete:")} <b className={lr.core_gaps ? "text-bad" : "text-ok"}>{lr.core_gaps}</b></span>
                <span>{t("معايير دون الحد الأدنى:", "Standards below the minimum:")} <b className={lr.standards_below_min ? "text-bad" : "text-ok"}>{lr.standards_below_min}</b></span>
                <span>{t("دون تقييم:", "Unanswered:")} <b>{lr.unanswered_items}</b></span>
              </div>
              <div className="mt-4 flex gap-2">
                <Link href={`/assessments/${latest.id}`} className="btn btn-primary">{t("متابعة التقييم", "Continue assessment")}</Link>
                <Link href={`/assessments/${latest.id}/report`} className="btn btn-ghost">{t("تقرير الفجوات", "Gap report")}</Link>
              </div>
            </div>
          ) : <div className="mt-3 text-sm text-muted">{t("لا يوجد تقييم بعد. ابدأ بالتقييم المبدئي لمعرفة الجاهزية الحالية.", "No assessment yet. Start with a baseline assessment to see current readiness.")}</div>}
        </div>
        <div className="card space-y-4 p-5 text-sm">
          <div><div className="eyebrow">{t("زيارة سباهي", "CBAHI survey")}</div>
            <div className="font-semibold">{fmtDate(f.target_survey_date)}{d != null && d >= 0 && <span className={`ms-2 text-xs ${d < 30 ? "text-bad" : "text-muted"}`}>{t(`بعد ${daysAr(d)}`, `in ${d} days`)}</span>}</div></div>
          <div><div className="eyebrow">{t("الخدمات", "Services")}</div>
            <div className="mt-1 flex flex-wrap gap-1">{f.facility_services.map((x) => <Tag key={x.service} tone="info">{L.SERVICE[x.service]}</Tag>)}</div></div>
          <div><div className="eyebrow">{t("ترخيص الوزارة", "MOH license")}</div><div><span className="code">{f.moh_license_no ?? "-"}</span></div></div>
          <div><div className="eyebrow">{t("المستشارون المعيّنون", "Assigned consultants")}</div>
            <div>{f.facility_members.map((m) => m.profiles?.full_name).filter(Boolean).join(en ? ", " : "، ") || t("المديرون فقط", "Managers only")}</div></div>
        </div>
      </div>

      <SectionTitle>{t("التقييمات", "Assessments")}</SectionTitle>
      <div className="card divide-y divide-line">
        {asms.length === 0 && <div className="p-5 text-sm text-muted">{t("لا توجد تقييمات.", "No assessments.")}</div>}
        {asms.map((a) => {
          const r = ready.get(a.id);
          return (
            <div key={a.id} className="flex flex-wrap items-center gap-5 px-5 py-4">
              <div className="min-w-48 flex-1">
                <Link href={`/assessments/${a.id}`} className="font-semibold text-brand-700 hover:underline">{asmTitle(a.title)}</Link>
                <div className="text-xs text-muted">{a.by_client ? <span className="font-semibold text-accent">{t("تقييم ذاتي من العميل", "Client self-assessment")}</span> : L.ASSESSMENT_TYPE[a.type]} - {L.ASSESSMENT_STATUS[a.status]} - {fmtDate(a.started_at ?? a.created_at)} - {ct(a.standard_programs?.name_ar, a.standard_programs?.name_en).text}</div>
              </div>
              <div className="w-44"><Pct value={r?.overall_pct ?? null} /><Bar value={r?.overall_pct ?? null} className="mt-1.5" /></div>
              {a.by_client ? <span className="text-xs text-muted">{t("تقييم ذاتي", "Self-assessment")}</span>
                : <Verdict pass={!!r?.would_pass} hasData={r?.overall_pct != null} incomplete={(r?.unanswered_items ?? 0) > 0} />}
              <Link href={`/assessments/${a.id}/report`} className="text-sm text-brand-700 hover:underline">{t("التقرير", "Report")}</Link>
            </div>
          );
        })}
      </div>

      {s.role === "owner" && members.length > 1 && (
        <>
          <SectionTitle>{t("تعيين المستشارين", "Assign consultants")}</SectionTitle>
          <div className="card flex flex-wrap gap-2 p-4">
            {members.filter((m) => m.user_id !== s.userId).map((m) => (
              <label key={m.user_id} className={`chip cursor-pointer border px-3 py-1.5 text-[13px] ${assigned.has(m.user_id) ? "border-brand-700 bg-brand-700 text-white" : "border-line-strong bg-paper text-muted"}`}>
                <input type="checkbox" className="hidden" checked={assigned.has(m.user_id)} onChange={(e) => toggleMember(m.user_id, e.target.checked)} />
                {m.full_name}
              </label>
            ))}
          </div>
          <div className="mt-1 text-xs text-muted">{t("يطّلع المستشار على المنشآت المعيَّن عليها فقط، ويطّلع المدير على جميع المنشآت.", "A consultant sees only the facilities assigned to them. A manager sees all.")}</div>
        </>
      )}

      <Modal open={editing} onClose={() => setEditing(false)} title={t("تعديل بيانات المنشأة", "Edit facility details")}>
        <FacilityForm initial={formInit} orgId={f.org_id} facilityId={f.id} lockType={asms.length > 0}
          onSaved={() => { setEditing(false); load(); }} />
      </Modal>
      <Modal open={!!newAsm} onClose={() => setNewAsm(null)} title={t("تقييم جديد", "New assessment")}>
        {newAsm && (
          <form onSubmit={startAssessment} className="space-y-3">
            <div><label className="label">{t("النوع", "Type")}</label>
              <select className="input" value={newAsm.type} onChange={(e) => setNewAsm({ ...newAsm, type: e.target.value })}>
                {Object.entries(L.ASSESSMENT_TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select></div>
            <div><label className="label">{t("العنوان (اختياري)", "Title (optional)")}</label>
              <input className="input" value={newAsm.title} placeholder={t("مثال: التقييم المبدئي", "Example: Baseline assessment")} onChange={(e) => setNewAsm({ ...newAsm, title: e.target.value })} /></div>
            <p className="text-xs text-muted">{t("الفصول غير المنطبقة (مثل المختبر إن لم يوجد مختبر) تُحدَّد تلقائياً من خدمات المنشأة، ويمكنك تغييرها داخل التقييم.", "Chapters that do not apply (such as Laboratory when there is no lab) are set automatically from the facility services, and you can change them inside the assessment.")}</p>
            <button className="btn btn-primary w-full" disabled={busy}>{t("بدء التقييم", "Start assessment")}</button>
          </form>
        )}
      </Modal>
    </>
  );
}
