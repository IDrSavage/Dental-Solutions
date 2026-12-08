"use client";
import { useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useLang } from "@/components/lang";
import { WHATSAPP, waLink } from "@/lib/contact";

const KIND_HINT: Record<string, [string, string]> = {
  visit: ["يزور فريقنا منشأتكم ويقيّمها بنداً بنداً وفق معايير سباهي.", "Our team visits and assesses the facility item by item against the CBAHI standards."],
  upgrade: ["نراجع وضعكم الحالي ونرسل إليكم خطة عمل وعرضاً للوصول إلى الاعتماد.", "We review where you stand and send you a plan and a quote to reach accreditation."],
  consult: ["سؤال عام عن الاعتماد أو عن خدماتنا.", "A general question about accreditation or our services."],
};

export type RequestPrefill = { name?: string; phone?: string; facility?: string; city?: string; facilityId?: string };

/** نموذج طلب التواصل: من الموقع (زائر) أو من حساب العميل */
export function RequestForm({ defaultKind = "visit", prefill, tone = "light", onDone }: {
  defaultKind?: "visit" | "upgrade" | "consult"; prefill?: RequestPrefill; tone?: "light" | "dark"; onDone?: () => void;
}) {
  const { t, L, en } = useLang();
  const [kind, setKind] = useState<string>(defaultKind);
  const [v, setV] = useState({
    name: prefill?.name ?? "", phone: prefill?.phone ?? "", email: "", facility: prefill?.facility ?? "",
    city: prefill?.city ?? "", message: "", website: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const inPortal = !!prefill?.facilityId;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (v.website) { setSent(true); return; }   // حقل مخفي: لو انعبّى فهو روبوت
    setBusy(true);
    const { error } = await supabase().rpc("submit_request", {
      p_kind: kind, p_name: v.name, p_phone: v.phone, p_email: v.email || null,
      p_facility_name: v.facility || null, p_city: v.city || null, p_message: v.message || null,
      p_facility: prefill?.facilityId ?? null,
    });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    setSent(true);
    onDone?.();
  }

  const dark = tone === "dark";
  if (sent) {
    return (
      <div className={`border-s-2 border-ok px-5 py-5 ${dark ? "bg-white/5 text-white" : "bg-ok-soft"}`}>
        <div className="display text-lg font-bold">{t("تم استلام طلبكم", "We received your request")}</div>
        <p className={`mt-1 text-sm ${dark ? "text-white/70" : "text-muted"}`}>{t("سنتواصل معكم على الرقم المسجَّل في أقرب وقت.", "We will contact you on your number shortly.")}</p>
        {WHATSAPP && (
          <a className="btn btn-ghost mt-4" target="_blank" rel="noopener noreferrer"
            href={waLink(t(`السلام عليكم، أرسلت طلب ${L.REQUEST_KIND[kind]} من الموقع باسم ${v.name}`, `Hello, I sent a request (${L.REQUEST_KIND[kind]}) from the website under the name ${v.name}`))}>
            {t("المتابعة عبر واتساب", "Follow up on WhatsApp")}
          </a>
        )}
      </div>
    );
  }

  const lbl = dark ? "label text-white/70" : "label";
  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <div className={lbl}>{t("نوع الطلب", "Request type")}</div>
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(L.REQUEST_KIND).map(([k, l]) => (
            <button type="button" key={k} onClick={() => setKind(k)} aria-pressed={kind === k}
              className={`rounded-sm border px-2 py-2 text-[13px] font-semibold leading-snug transition ${kind === k
                ? (dark ? "border-accent-300 bg-accent-300 text-brand-900" : "border-brand-700 bg-brand-700 text-white")
                : (dark ? "border-white/20 text-white/75 hover:border-white/50" : "border-line-strong bg-paper text-muted hover:border-brand-700")}`}>
              {l}
            </button>
          ))}
        </div>
        <p className={`mt-1.5 text-xs ${dark ? "text-white/50" : "text-muted"}`}>{KIND_HINT[kind][en ? 1 : 0]}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className={lbl}>{t("الاسم", "Name")}</label>
          <input className="input" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
        <div><label className={lbl}>{t("رقم الجوال", "Mobile number")}</label>
          <input className="input en" required inputMode="tel" placeholder="05xxxxxxxx" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></div>
        {!inPortal && <>
          <div><label className={lbl}>{t("اسم المنشأة", "Facility name")}</label>
            <input className="input" value={v.facility} onChange={(e) => setV({ ...v, facility: e.target.value })} /></div>
          <div><label className={lbl}>{t("المدينة", "City")}</label>
            <input className="input" value={v.city} onChange={(e) => setV({ ...v, city: e.target.value })} /></div>
        </>}
      </div>
      {!inPortal && (
        <div><label className={lbl}>{t("البريد الإلكتروني (اختياري)", "Email (optional)")}</label>
          <input className="input en" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></div>
      )}
      <div><label className={lbl}>{t("تفاصيل إضافية (اختياري)", "Details (optional)")}</label>
        <textarea className="input" rows={3} maxLength={2000} value={v.message} onChange={(e) => setV({ ...v, message: e.target.value })}
          placeholder={kind === "visit" ? t("مثال: الأيام والأوقات المناسبة للزيارة", "Example: days and times that suit you for the visit") : ""} /></div>
      <input tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={v.website} onChange={(e) => setV({ ...v, website: e.target.value })} />
      {err && <div className="border-s-2 border-bad bg-bad-soft px-3 py-2 text-sm text-bad">{err}</div>}
      <div className="flex flex-wrap gap-2">
        <button className={`btn h-10 flex-1 ${dark ? "bg-accent-300 text-brand-900 hover:bg-white" : "btn-primary"}`} disabled={busy}>
          {busy ? "..." : t("إرسال الطلب", "Send request")}
        </button>
        {WHATSAPP && (
          <a className={`btn h-10 ${dark ? "border border-white/25 text-white hover:border-white/60" : "btn-ghost"}`} target="_blank" rel="noopener noreferrer"
            href={waLink(t(`السلام عليكم، أرغب في ${L.REQUEST_KIND[kind]}${v.facility ? ` لمنشأة ${v.facility}` : ""}`, `Hello, I would like: ${L.REQUEST_KIND[kind]}${v.facility ? ` for ${v.facility}` : ""}`))}>
            {t("أو التواصل عبر واتساب", "Or message us on WhatsApp")}
          </a>
        )}
      </div>
    </form>
  );
}
