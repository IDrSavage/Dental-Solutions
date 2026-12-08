"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { Empty, ErrorBox, Loading, PageHeader, Tag } from "@/components/ui";
import { fmtPhone } from "@/lib/labels";
import { useLang } from "@/components/lang";
import { waLink } from "@/lib/contact";

type Req = {
  id: string; kind: string; name: string; phone: string; email: string | null; facility_name: string | null; city: string | null;
  message: string | null; source: string; status: string; staff_note: string | null; created_at: string;
  client_id: string | null; facility_id: string | null;
};

const OPEN = ["new", "contacted", "scheduled"];

export default function Requests() {
  const { s } = useSession();
  const { t, L, en, fmtDate } = useLang();
  const router = useRouter();
  const [list, setList] = useState<Req[] | null>(null);
  const [err, setErr] = useState("");
  const [show, setShow] = useState<"open" | "all">("open");
  const canEdit = s.role !== "viewer";

  const load = useCallback(async () => {
    const { data, error } = await supabase().from("service_requests")
      .select("id, kind, name, phone, email, facility_name, city, message, source, status, staff_note, created_at, client_id, facility_id")
      .order("created_at", { ascending: false }).range(0, 499);
    if (error) return setErr(errMsg(error));
    setList(data as Req[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function patch(r: Req, p: Partial<Req>) {
    setList((cur) => cur?.map((x) => (x.id === r.id ? { ...x, ...p } : x)) ?? null);
    const { error } = await supabase().from("service_requests")
      .update({ ...p, handled_by: s.userId, updated_at: new Date().toISOString() }).eq("id", r.id);
    if (error) { setErr(errMsg(error)); load(); }
  }

  /** طلب من زائر: نسجله عميلاً ثم نضيف منشأته */
  async function makeClient(r: Req) {
    const { data, error } = await supabase().from("clients").insert({
      org_id: s.orgId, name: r.facility_name || r.name, contact_name: r.name, contact_phone: r.phone, contact_email: r.email,
      notes: r.message ? t(`من طلب ${L.REQUEST_KIND[r.kind]}: ${r.message}`, `From a request (${L.REQUEST_KIND[r.kind]}): ${r.message}`) : null,
    }).select("id").single();
    if (error) return setErr(errMsg(error));
    await supabase().from("service_requests").update({ client_id: data.id }).eq("id", r.id);
    router.push(`/facilities/new?client=${data.id}`);
  }

  if (!list) return err ? <ErrorBox msg={err} /> : <Loading />;
  const rows = show === "open" ? list.filter((r) => OPEN.includes(r.status)) : list;
  const fresh = list.filter((r) => r.status === "new").length;

  return (
    <>
      <PageHeader eyebrow={t("الطلبات", "Requests")} title={t("طلبات العملاء", "Client requests")} sub={t(`طلبات جديدة: ${fresh} · من الموقع ومن حسابات العملاء`, `${fresh} new · from the website and from client accounts`)}
        actions={
          <div className="seg">
            <button onClick={() => setShow("open")} aria-pressed={show === "open"}>{t("المفتوحة", "Open")}</button>
            <button onClick={() => setShow("all")} aria-pressed={show === "all"}>{t("الكل", "All")}</button>
          </div>
        } />
      <ErrorBox msg={err} />
      {rows.length === 0 ? <Empty title={t("لا توجد طلبات", "No requests")}>{t("تظهر هنا الطلبات الواردة من الموقع ومن حسابات العملاء.", "Requests from the website and from client accounts show up here.")}</Empty> : (
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.id} className={`card border-s-2 ${r.status === "new" ? "border-s-warn" : "border-s-transparent"}`}>
              <div className="flex flex-wrap items-start gap-x-6 gap-y-3 px-5 py-4">
                <div className="min-w-56 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag tone={r.kind === "visit" ? "accent" : r.kind === "upgrade" ? "ok" : "info"}>{L.REQUEST_KIND[r.kind]}</Tag>
                    <span className="font-semibold">{r.name}</span>
                    <span className="text-xs text-muted">{fmtDate(r.created_at)} · {r.source === "portal" ? t("من حساب العميل", "from the client account") : t("من الموقع", "from the website")}</span>
                  </div>
                  <div className="mt-1.5 text-[13px] text-muted">
                    {r.facility_id
                      ? <Link href={`/facilities/${r.facility_id}`} className="font-semibold text-brand-700 hover:underline">{r.facility_name}</Link>
                      : (r.facility_name ?? t("دون اسم منشأة", "No facility name"))}
                    {r.city ? ` - ${r.city}` : ""}{r.email ? <> - <span className="en">{r.email}</span></> : null}
                  </div>
                  {r.message && <p className="mt-2 whitespace-pre-line text-[14px] leading-7">{r.message}</p>}
                </div>
                <div className="flex flex-col items-start gap-2">
                  <div className="flex items-center gap-3 text-[13px]">
                    <a href={`tel:+${r.phone}`} className="code font-semibold text-ink hover:underline" dir="ltr">{fmtPhone(r.phone)}</a>
                    <a href={waLink(en ? `Hello ${r.name}, this is Dental Solutions about your request (${L.REQUEST_KIND[r.kind]})` : `السلام عليكم ${r.name}، معكم حلول الأسنان بخصوص طلب ${L.REQUEST_KIND[r.kind]}`, r.phone)} target="_blank" rel="noopener noreferrer"
                      className="font-semibold text-ok hover:underline">{t("واتساب", "WhatsApp")}</a>
                  </div>
                  <select className="input h-8 w-44 py-0 text-[13px]" disabled={!canEdit} value={r.status} onChange={(e) => patch(r, { status: e.target.value })}>
                    {Object.entries(L.REQUEST_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 border-t border-line bg-[#fbfaf7] px-5 py-2.5">
                <NoteField value={r.staff_note ?? ""} disabled={!canEdit} onSave={(v) => patch(r, { staff_note: v || null })} />
                {r.facility_id ? (
                  <Link href={`/facilities/${r.facility_id}`} className="btn btn-ghost h-8 text-[13px]">{r.kind === "visit" ? t("فتح المنشأة وبدء تقييم الزيارة", "Open the facility and start the visit assessment") : t("فتح المنشأة", "Open the facility")}</Link>
                ) : r.client_id ? (
                  <Link href={`/facilities/new?client=${r.client_id}`} className="btn btn-ghost h-8 text-[13px]">{t("إضافة منشأته", "Add their facility")}</Link>
                ) : s.role === "owner" && (
                  <button className="btn btn-ghost h-8 text-[13px]" onClick={() => makeClient(r)}>{t("تسجيله عميلاً", "Register as a client")}</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function NoteField({ value, onSave, disabled }: { value: string; onSave: (v: string) => void; disabled?: boolean }) {
  const { t } = useLang();
  const [v, setV] = useState(value);
  return (
    <input className="input h-8 min-w-48 flex-1 bg-paper text-[13px]" placeholder={t("ملاحظة داخلية (لا تظهر للعميل)", "Internal note (the client does not see it)")} disabled={disabled} value={v}
      onChange={(e) => setV(e.target.value)} onBlur={() => v.trim() !== value && onSave(v.trim())} />
  );
}
