"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useClient } from "@/components/client-session";
import { UpgradeCta } from "@/components/upgrade-cta";
import { Bar, ErrorBox, Loading, PageHeader, Pct, SectionTitle, Tag } from "@/components/ui";
import { useLang } from "@/components/lang";

type Asm = { id: string; facility_id: string; created_at: string };
type Ready = { assessment_id: string; overall_pct: number | null; unanswered_items: number };
type Req = { id: string; kind: string; status: string; created_at: string };

export default function PortalHome() {
  const { c } = useClient();
  const { t, L, en, fmtDate } = useLang();
  const router = useRouter();
  const [asm, setAsm] = useState<Map<string, Asm>>(new Map());
  const [ready, setReady] = useState<Map<string, Ready>>(new Map());
  const [services, setServices] = useState<Map<string, string[]>>(new Map());
  const [reqs, setReqs] = useState<Req[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const ids = c.facilities.map((f) => f.id);
    const [a, r, s, q] = await Promise.all([
      sb.from("assessments").select("id, facility_id, created_at").eq("by_client", true).in("facility_id", ids).order("created_at", { ascending: false }),
      sb.from("v_assessment_readiness").select("assessment_id, overall_pct, unanswered_items").in("facility_id", ids),
      sb.from("facility_services").select("facility_id, service").in("facility_id", ids),
      sb.rpc("my_requests"),
    ]);
    const e = a.error || r.error || s.error || q.error;
    if (e) return setErr(errMsg(e));
    const am = new Map<string, Asm>();
    for (const x of (a.data ?? []) as Asm[]) if (!am.has(x.facility_id)) am.set(x.facility_id, x);
    const sm = new Map<string, string[]>();
    for (const x of s.data ?? []) sm.set(x.facility_id, [...(sm.get(x.facility_id) ?? []), x.service]);
    setAsm(am); setServices(sm);
    setReady(new Map(((r.data ?? []) as Ready[]).map((x) => [x.assessment_id, x])));
    setReqs((q.data ?? []) as Req[]);
    setLoaded(true);
  }, [c.facilities]);
  useEffect(() => { load(); }, [load]);

  async function start(fid: string) {
    setBusy(true);
    const { data, error } = await supabase().rpc("start_self_assessment", { p_facility: fid });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    router.push(`/portal/assessment/${data}`);
  }

  if (!c.facilities.length) return <div className="text-muted">{t("لا توجد منشأة مسجلة.", "No facility registered yet.")} <Link className="text-brand-700 underline" href="/register">{t("تسجيل المنشأة", "Register your facility")}</Link></div>;
  if (!loaded) return err ? <ErrorBox msg={err} /> : <Loading />;

  return (
    <>
      <PageHeader eyebrow={t("منشأتي", "My facility")} title={t(`مرحباً ${c.fullName}`, `Welcome, ${c.fullName}`)} sub={t("من هنا يمكنك تقييم منشأتك ومتابعة طلباتك", "Assess your facility and follow your requests with us from here")} />
      <ErrorBox msg={err} />
      {c.facilities.map((f) => {
        const a = asm.get(f.id);
        const r = a ? ready.get(a.id) : undefined;
        return (
          <div key={f.id} className="mb-8 grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <div className="card p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="display text-lg font-bold">{f.name}</div>
                  <div className="mt-0.5 text-[13px] text-muted">{L.FACILITY_TYPE[f.facility_type]}{f.city ? ` - ${f.city}` : ""}</div>
                </div>
                <div className="flex flex-wrap gap-1">{(services.get(f.id) ?? []).map((s) => <Tag key={s} tone="info">{L.SERVICE[s]}</Tag>)}</div>
              </div>
              <div className="mt-6 border-t border-line pt-5">
                <div className="eyebrow">{t("التقييم الذاتي", "Self-assessment")}</div>
                {!a ? (
                  <>
                    <p className="mt-2 text-[14px] leading-7 text-muted">
                      {t("قيّم منشأتك وفق معايير الاعتماد بنداً بنداً، وما يتعذّر عليك الحكم فيه اختر له «يحتاج إلى مستشار». بعد ذلك يظهر لك مستوى الجاهزية الحالي.",
                        "Assess your facility against the accreditation standards item by item. Mark what you cannot judge as “Needs consultant”. Then you see your current level.")}
                    </p>
                    <button className="btn btn-primary mt-4 h-10 px-6" disabled={busy} onClick={() => start(f.id)}>{t("بدء التقييم الذاتي", "Start the self-assessment")}</button>
                  </>
                ) : (
                  <>
                    <div className="mt-2 flex flex-wrap items-end gap-4">
                      {r?.overall_pct != null && r.unanswered_items > 0
                        ? <span className="num text-4xl font-semibold text-muted">{r.overall_pct}%</span>
                        : <Pct value={r?.overall_pct ?? null} className="text-4xl" />}
                      <span className="pb-1.5 text-[13px] text-muted">
                        {r?.overall_pct == null ? t("لم تُجب عن أي بند بعد", "You have not answered any item yet") : r.unanswered_items > 0 ? t(`البنود المتبقية دون إجابة: ${r.unanswered_items}، وترتفع النسبة كلما استكملت الإجابة`, `${r.unanswered_items} items still unanswered. The score rises as you go`) : t("أجبت عن جميع البنود", "You answered every item")}
                      </span>
                    </div>
                    <Bar value={r?.overall_pct ?? null} className="mt-3 h-2" />
                    <div className="mt-5 flex flex-wrap gap-2">
                      <Link href={`/portal/assessment/${a.id}`} className="btn btn-primary">{r?.overall_pct == null ? t("بدء التقييم", "Start") : t("استكمال التقييم", "Continue the assessment")}</Link>
                      <Link href={`/portal/result/${a.id}`} className="btn btn-ghost">{t("عرض مستوى الجاهزية", "See your level")}</Link>
                    </div>
                  </>
                )}
              </div>
              {f.client_shared && (
                <div className="mt-6 border-t border-line pt-5">
                  <div className="eyebrow">{t("العمل مع فريقنا", "Working with our team")}</div>
                  <p className="mt-2 text-[14px] leading-7 text-muted">
                    {t("خطة العمل تبيّن البنود التي تحتاج إلى استكمال بحسب تقييم فريقنا، وصفحة الوثائق لرفع وثائق المنشأة ومتابعة مراجعتها.",
                      "The action plan lists the items that need work according to our team's assessment. The documents page is where you upload your documents and follow their review.")}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link href={`/portal/actions/${f.id}`} className="btn btn-primary">{t("خطة العمل", "Action plan")}</Link>
                    <Link href={`/portal/documents/${f.id}`} className="btn btn-ghost">{t("الوثائق المطلوبة", "Required documents")}</Link>
                  </div>
                </div>
              )}
            </div>
            <UpgradeCta facilityId={f.id} facilityName={f.name} onSent={load} />
          </div>
        );
      })}

      {reqs.length > 0 && (
        <>
          <SectionTitle aside={en ? `${reqs.length} ${reqs.length === 1 ? "request" : "requests"}` : `عدد الطلبات: ${reqs.length}`}>{t("طلباتك", "Your requests")}</SectionTitle>
          <div className="card divide-y divide-line">
            {reqs.map((q) => (
              <div key={q.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[14px]">
                <span className="font-semibold">{L.REQUEST_KIND[q.kind]}</span>
                <span className="text-muted">{fmtDate(q.created_at)}</span>
                <Tag tone={q.status === "new" ? "warn" : q.status === "closed" ? "muted" : "ok"}>{q.status === "new" ? t("تم الاستلام وسنتواصل معك", "Received, we will contact you") : L.REQUEST_STATUS[q.status]}</Tag>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
