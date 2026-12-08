"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { errMsg, supabase } from "@/lib/supabase";
import { Brand } from "@/components/ui";
import { SERVICES_FOR } from "@/lib/labels";
import { LangToggle, useLang } from "@/components/lang";

/** تسجيل منشأة العميل بعد إنشاء الحساب */
export default function Register() {
  const router = useRouter();
  const { t, L, en } = useLang();
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [v, setV] = useState({
    contact: "", phone: "", facility: "", owner: "", city: "", type: "dental_center", services: ["dental"] as string[],
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase().auth.getUser().then(({ data }) => {
      if (!data.user) return router.replace("/login?mode=up");
      setEmail(data.user.email ?? "");
      setV((x) => ({ ...x, contact: (data.user!.user_metadata?.full_name as string) ?? "" }));
      setReady(true);
    });
  }, [router]);

  function toggle(svc: string) {
    setV({ ...v, services: v.services.includes(svc) ? v.services.filter((x) => x !== svc) : [...v.services, svc] });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const { error } = await supabase().rpc("register_client", {
      p_client_name: v.owner.trim() || v.facility.trim(), p_contact_name: v.contact, p_phone: v.phone,
      p_facility_name: v.facility, p_facility_type: v.type, p_city: v.city || null,
      p_services: v.services.filter((s) => SERVICES_FOR[v.type].includes(s)),
    });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    router.replace("/portal");
  }

  if (!ready) return <div className="grid min-h-screen place-items-center text-muted">{t("جارٍ التحميل...", "Loading...")}</div>;

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <Link href="/"><Brand /></Link>
          <div className="flex items-center gap-4">
            <LangToggle />
            <button className="text-[13px] font-semibold text-muted hover:text-ink" onClick={() => supabase().auth.signOut().then(() => router.replace("/"))}>{t("تسجيل الخروج", "Sign out")}</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <div className="eyebrow">{t("الخطوة الأخيرة", "Last step")}</div>
        <h1 className="mt-1 text-2xl font-bold">{t("بيانات المنشأة", "Your facility details")}</h1>
        <p className="mt-2 text-[14px] text-muted">{t("بناءً على هذه البيانات تُحدَّد معايير الاعتماد المنطبقة على منشأتك.", "We use these details to pick the accreditation standards that apply to your facility.")}</p>

        <form onSubmit={submit} className="card mt-8 space-y-6 p-6 sm:p-8">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">{t("الاسم", "Your name")}</label>
              <input className="input" required value={v.contact} onChange={(e) => setV({ ...v, contact: e.target.value })} /></div>
            <div><label className="label">{t("رقم الجوال", "Mobile number")}</label>
              <input className="input en" required inputMode="tel" placeholder="05xxxxxxxx" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></div>
            <div><label className="label">{t("اسم المنشأة", "Facility name")}</label>
              <input className="input" required value={v.facility} onChange={(e) => setV({ ...v, facility: e.target.value })} /></div>
            <div><label className="label">{t("المدينة", "City")}</label>
              <input className="input" value={v.city} onChange={(e) => setV({ ...v, city: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="label">{t("الجهة المالكة (اختياري، إن اختلفت عن اسم المنشأة)", "Owning entity (optional, if different from the facility name)")}</label>
              <input className="input" value={v.owner} onChange={(e) => setV({ ...v, owner: e.target.value })} /></div>
          </div>

          <div>
            <div className="label">{t("نوع المنشأة", "Facility type")}</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.entries(L.FACILITY_TYPE).map(([k, l]) => (
                <button type="button" key={k}
                  onClick={() => setV({ ...v, type: k, services: k === "dental_center" ? ["dental"] : ["dental", "dermatology"] })}
                  className={`rounded-sm border p-3 text-start text-sm ${v.type === k ? "border-brand-700 bg-brand-50 font-semibold text-brand-700 shadow-[inset_0_0_0_1px_var(--color-brand-700)]" : "border-line-strong bg-paper"}`}>
                  {l}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="label">{t("الخدمات المقدمة", "Services provided")}</div>
            <div className="flex flex-wrap gap-2">
              {SERVICES_FOR[v.type].map((svc) => (
                <label key={svc} className={`chip cursor-pointer border px-3 py-1.5 text-[13px] ${v.services.includes(svc) ? "border-brand-700 bg-brand-700 text-white" : "border-line-strong bg-paper text-muted"}`}>
                  <input type="checkbox" className="hidden" checked={v.services.includes(svc)} onChange={() => toggle(svc)} />
                  {L.SERVICE[svc]}
                </label>
              ))}
            </div>
          </div>

          {err && <div className="border-s-2 border-bad bg-bad-soft px-3 py-2 text-sm text-bad">{err}</div>}
          <button className="btn btn-primary h-10 w-full" disabled={busy}>{busy ? "..." : t("تسجيل المنشأة", "Register facility")}</button>
        </form>
        <p className="mt-6 text-[12px] text-muted">
          {en
            ? <>Account: <span className="en">{email}</span>. If you are part of the office team, ask a manager to add your email from the “Office team” page.</>
            : <>الحساب: <span className="en">{email}</span>. إذا كنت من فريق المكتب فاطلب من المدير إضافة بريدك من صفحة «فريق المكتب».</>}
        </p>
      </main>
    </div>
  );
}
