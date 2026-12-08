"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { Empty, ErrorBox, Loading, PageHeader, Tag } from "@/components/ui";
import { REQUEST_KIND, REQUEST_STATUS, fmtDate, fmtPhone } from "@/lib/labels";
import { waLink } from "@/lib/contact";

type Req = {
  id: string; kind: string; name: string; phone: string; email: string | null; facility_name: string | null; city: string | null;
  message: string | null; source: string; status: string; staff_note: string | null; created_at: string;
  client_id: string | null; facility_id: string | null;
};

const OPEN = ["new", "contacted", "scheduled"];

export default function Requests() {
  const { s } = useSession();
  const router = useRouter();
  const [list, setList] = useState<Req[] | null>(null);
  const [err, setErr] = useState("");
  const [show, setShow] = useState<"open" | "all">("open");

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
      notes: r.message ? `من طلب ${REQUEST_KIND[r.kind]}: ${r.message}` : null,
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
      <PageHeader eyebrow="الطلبات" title="طلبات العملاء" sub={`${fresh} طلب جديد · من الموقع ومن حسابات العملاء`}
        actions={
          <div className="seg">
            <button onClick={() => setShow("open")} aria-pressed={show === "open"}>المفتوحة</button>
            <button onClick={() => setShow("all")} aria-pressed={show === "all"}>الكل</button>
          </div>
        } />
      <ErrorBox msg={err} />
      {rows.length === 0 ? <Empty title="ما فيه طلبات">الطلبات من صفحة الموقع ومن حسابات العملاء تظهر هنا.</Empty> : (
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.id} className={`card border-s-2 ${r.status === "new" ? "border-s-warn" : "border-s-transparent"}`}>
              <div className="flex flex-wrap items-start gap-x-6 gap-y-3 px-5 py-4">
                <div className="min-w-56 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag tone={r.kind === "visit" ? "accent" : r.kind === "upgrade" ? "ok" : "info"}>{REQUEST_KIND[r.kind]}</Tag>
                    <span className="font-semibold">{r.name}</span>
                    <span className="text-xs text-muted">{fmtDate(r.created_at)} · {r.source === "portal" ? "من حساب العميل" : "من الموقع"}</span>
                  </div>
                  <div className="mt-1.5 text-[13px] text-muted">
                    {r.facility_id
                      ? <Link href={`/facilities/${r.facility_id}`} className="font-semibold text-brand-700 hover:underline">{r.facility_name}</Link>
                      : (r.facility_name ?? "بدون اسم منشأة")}
                    {r.city ? ` - ${r.city}` : ""}{r.email ? <> - <span className="en">{r.email}</span></> : null}
                  </div>
                  {r.message && <p className="mt-2 whitespace-pre-line text-[14px] leading-7">{r.message}</p>}
                </div>
                <div className="flex flex-col items-start gap-2">
                  <div className="flex items-center gap-3 text-[13px]">
                    <a href={`tel:+${r.phone}`} className="code font-semibold text-ink hover:underline" dir="ltr">{fmtPhone(r.phone)}</a>
                    <a href={waLink(`السلام عليكم ${r.name}، معك حلول الأسنان بخصوص طلب ${REQUEST_KIND[r.kind]}`, r.phone)} target="_blank" rel="noopener noreferrer"
                      className="font-semibold text-ok hover:underline">واتساب</a>
                  </div>
                  <select className="input h-8 w-44 py-0 text-[13px]" value={r.status} onChange={(e) => patch(r, { status: e.target.value })}>
                    {Object.entries(REQUEST_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 border-t border-line bg-[#fbfaf7] px-5 py-2.5">
                <NoteField value={r.staff_note ?? ""} onSave={(v) => patch(r, { staff_note: v || null })} />
                {r.facility_id ? (
                  <Link href={`/facilities/${r.facility_id}`} className="btn btn-ghost h-8 text-[13px]">{r.kind === "visit" ? "افتح المنشأة وابدأ تقييم الزيارة" : "افتح المنشأة"}</Link>
                ) : r.client_id ? (
                  <Link href={`/facilities/new?client=${r.client_id}`} className="btn btn-ghost h-8 text-[13px]">أضف منشأته</Link>
                ) : s.role === "owner" && (
                  <button className="btn btn-ghost h-8 text-[13px]" onClick={() => makeClient(r)}>سجّله عميلاً</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function NoteField({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <input className="input h-8 min-w-48 flex-1 bg-paper text-[13px]" placeholder="ملاحظة داخلية (ما يشوفها العميل)" value={v}
      onChange={(e) => setV(e.target.value)} onBlur={() => v.trim() !== value && onSave(v.trim())} />
  );
}
