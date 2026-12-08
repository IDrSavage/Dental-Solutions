"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { Bar, ErrorBox, Loading, Modal, PageHeader, Pct, SectionTitle, Tag, Verdict } from "@/components/ui";
import { FacilityNav } from "@/components/facility-nav";
import { FacilityForm, type FacilityValues } from "@/components/facility-form";
import { ASSESSMENT_STATUS, ASSESSMENT_TYPE, FACILITY_TYPE, SERVICE, daysUntil, fmtDate } from "@/lib/labels";

type Fac = {
  id: string; name: string; facility_type: string; city: string | null; moh_license_no: string | null;
  cbahi_registration_no: string | null; target_survey_date: string | null; org_id: string;
  clients: { id: string; name: string } | null; facility_services: { service: string }[];
  facility_members: { user_id: string; profiles: { full_name: string; email: string | null } | null }[];
};
type Asm = { id: string; title: string | null; type: string; status: string; started_at: string | null; created_at: string; by_client: boolean;
  standard_programs: { name_ar: string | null } | null };
type Ready = { assessment_id: string; overall_pct: number | null; would_pass: boolean; unanswered_items: number; core_gaps: number; standards_below_min: number };

export default function FacilityPage() {
  const { id } = useParams<{ id: string }>();
  const { s } = useSession();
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
      sb.from("assessments").select("id, title, type, status, started_at, created_at, by_client, standard_programs(name_ar)").eq("facility_id", id).order("created_at", { ascending: false }),
      sb.from("v_assessment_readiness").select("assessment_id, overall_pct, would_pass, unanswered_items, core_gaps, standards_below_min").eq("facility_id", id),
    ]);
    const e = fr.error || ar.error || rr.error;
    if (e) return setErr(errMsg(e));
    if (!fr.data) return setErr("المنشأة غير موجودة أو ما عندك صلاحية عليها");
    setF(fr.data as unknown as Fac);
    setAsms((ar.data ?? []) as unknown as Asm[]);
    setReady(new Map((rr.data ?? []).map((r) => [r.assessment_id, r as Ready])));
    if (s.role === "owner") {
      const { data } = await sb.from("org_members").select("user_id, profiles(full_name, email)").eq("org_id", s.orgId);
      setMembers((data ?? []).map((m) => ({ user_id: m.user_id, ...(m.profiles as unknown as { full_name: string; email: string | null }) })));
    }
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
  const latest = asms[0];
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
      <PageHeader tabs={<FacilityNav id={id} />} eyebrow="منشأة" title={f.name} back={{ href: "/clients", label: f.clients?.name ?? "العملاء" }}
        sub={<>{FACILITY_TYPE[f.facility_type]}{f.city ? ` - ${f.city}` : ""}</>}
        actions={<>
          {s.role === "owner" && <button className="btn btn-ghost" onClick={() => setEditing(true)}>تعديل البيانات</button>}
          <button className="btn btn-primary" onClick={() => setNewAsm({ type: asms.length ? "follow_up" : "baseline", title: "" })}>+ تقييم جديد</button>
        </>} />
      <ErrorBox msg={err} />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card p-5 md:col-span-2">
          <div className="eyebrow">آخر تقييم</div>
          {latest && lr ? (
            <div className="mt-2">
              <div className="flex flex-wrap items-center gap-4">
                <Pct value={lr.overall_pct} className="text-4xl" />
                <Verdict pass={lr.would_pass} hasData={lr.overall_pct != null} incomplete={lr.unanswered_items > 0} />
                <div className="text-sm text-muted">{latest.title}</div>
              </div>
              <Bar value={lr.overall_pct} className="mt-4 h-2" />
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-muted">
                <span>معايير أساسية ناقصة: <b className={lr.core_gaps ? "text-bad" : "text-ok"}>{lr.core_gaps}</b></span>
                <span>معايير تحت الحد الأدنى: <b className={lr.standards_below_min ? "text-bad" : "text-ok"}>{lr.standards_below_min}</b></span>
                <span>بدون تقييم: <b>{lr.unanswered_items}</b></span>
              </div>
              <div className="mt-4 flex gap-2">
                <Link href={`/assessments/${latest.id}`} className="btn btn-primary">متابعة التقييم</Link>
                <Link href={`/assessments/${latest.id}/report`} className="btn btn-ghost">تقرير الفجوات</Link>
              </div>
            </div>
          ) : <div className="mt-3 text-sm text-muted">ما فيه تقييم بعد. ابدأ بالتقييم المبدئي لمعرفة الجاهزية الحالية.</div>}
        </div>
        <div className="card space-y-4 p-5 text-sm">
          <div><div className="eyebrow">زيارة سباهي</div>
            <div className="font-semibold">{fmtDate(f.target_survey_date)}{d != null && d >= 0 && <span className={`mr-2 text-xs ${d < 30 ? "text-bad" : "text-muted"}`}>بعد {d} يوم</span>}</div></div>
          <div><div className="eyebrow">الخدمات</div>
            <div className="mt-1 flex flex-wrap gap-1">{f.facility_services.map((x) => <Tag key={x.service} tone="info">{SERVICE[x.service]}</Tag>)}</div></div>
          <div><div className="eyebrow">ترخيص الوزارة</div><div><span className="code">{f.moh_license_no ?? "-"}</span></div></div>
          <div><div className="eyebrow">المستشارون المعيّنون</div>
            <div>{f.facility_members.map((m) => m.profiles?.full_name).filter(Boolean).join("، ") || "المدراء فقط"}</div></div>
        </div>
      </div>

      <SectionTitle>التقييمات</SectionTitle>
      <div className="card divide-y divide-line">
        {asms.length === 0 && <div className="p-5 text-sm text-muted">لا توجد تقييمات.</div>}
        {asms.map((a) => {
          const r = ready.get(a.id);
          return (
            <div key={a.id} className="flex flex-wrap items-center gap-5 px-5 py-4">
              <div className="min-w-48 flex-1">
                <Link href={`/assessments/${a.id}`} className="font-semibold text-brand-700 hover:underline">{a.title}</Link>
                <div className="text-xs text-muted">{a.by_client ? <span className="font-semibold text-accent">تقييم ذاتي من العميل</span> : ASSESSMENT_TYPE[a.type]} - {ASSESSMENT_STATUS[a.status]} - {fmtDate(a.started_at ?? a.created_at)} - {a.standard_programs?.name_ar}</div>
              </div>
              <div className="w-44"><Pct value={r?.overall_pct ?? null} /><Bar value={r?.overall_pct ?? null} className="mt-1.5" /></div>
              <Verdict pass={!!r?.would_pass} hasData={r?.overall_pct != null} incomplete={(r?.unanswered_items ?? 0) > 0} />
              <Link href={`/assessments/${a.id}/report`} className="text-sm text-brand-700 hover:underline">التقرير</Link>
            </div>
          );
        })}
      </div>

      {s.role === "owner" && members.length > 1 && (
        <>
          <SectionTitle>تعيين المستشارين</SectionTitle>
          <div className="card flex flex-wrap gap-2 p-4">
            {members.filter((m) => m.user_id !== s.userId).map((m) => (
              <label key={m.user_id} className={`chip cursor-pointer border px-3 py-1.5 text-[13px] ${assigned.has(m.user_id) ? "border-brand-700 bg-brand-700 text-white" : "border-line-strong bg-paper text-muted"}`}>
                <input type="checkbox" className="hidden" checked={assigned.has(m.user_id)} onChange={(e) => toggleMember(m.user_id, e.target.checked)} />
                {m.full_name}
              </label>
            ))}
          </div>
          <div className="mt-1 text-xs text-muted">المستشار يشوف فقط المنشآت المعيّن عليها. المدير يشوف الكل.</div>
        </>
      )}

      <Modal open={editing} onClose={() => setEditing(false)} title="تعديل بيانات المنشأة">
        <FacilityForm initial={formInit} orgId={f.org_id} facilityId={f.id} lockType={asms.length > 0}
          onSaved={() => { setEditing(false); load(); }} />
      </Modal>
      <Modal open={!!newAsm} onClose={() => setNewAsm(null)} title="تقييم جديد">
        {newAsm && (
          <form onSubmit={startAssessment} className="space-y-3">
            <div><label className="label">النوع</label>
              <select className="input" value={newAsm.type} onChange={(e) => setNewAsm({ ...newAsm, type: e.target.value })}>
                {Object.entries(ASSESSMENT_TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select></div>
            <div><label className="label">العنوان (اختياري)</label>
              <input className="input" value={newAsm.title} placeholder="مثال: التقييم المبدئي" onChange={(e) => setNewAsm({ ...newAsm, title: e.target.value })} /></div>
            <p className="text-xs text-muted">الفصول اللي ما تنطبق (مثل المختبر لو ما فيه مختبر) تنحدد تلقائياً من خدمات المنشأة، وتقدر تغيّرها داخل التقييم.</p>
            <button className="btn btn-primary w-full" disabled={busy}>ابدأ التقييم</button>
          </form>
        )}
      </Modal>
    </>
  );
}
