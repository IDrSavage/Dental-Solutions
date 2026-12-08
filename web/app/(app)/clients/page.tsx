"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { Empty, ErrorBox, Loading, Modal, PageHeader } from "@/components/ui";
import { useLang } from "@/components/lang";

type Client = {
  id: string; name: string; cr_number: string | null; contact_name: string | null; contact_phone: string | null;
  contact_email: string | null; notes: string | null; source?: string;
  facilities: { id: string; name: string; facility_type: string; city: string | null; target_survey_date: string | null }[];
};

const blank = { name: "", cr_number: "", contact_name: "", contact_phone: "", contact_email: "", notes: "" };

export default function Clients() {
  const { s } = useSession();
  const { t, L, fmtDate } = useLang();
  const [list, setList] = useState<Client[] | null>(null);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<(typeof blank & { id?: string }) | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase().from("clients")
      .select("id, name, cr_number, contact_name, contact_phone, contact_email, notes, source, facilities(id, name, facility_type, city, target_survey_date)")
      .order("created_at");
    if (error) return setErr(errMsg(error));
    setList(data as Client[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit) return;
    setBusy(true);
    const { id, ...vals } = edit;
    const clean = Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, v.trim() || null]));
    const q = id ? supabase().from("clients").update(clean).eq("id", id)
                 : supabase().from("clients").insert({ ...clean, org_id: s.orgId });
    const { error } = await q;
    setBusy(false);
    if (error) return setErr(errMsg(error));
    setEdit(null); load();
  }

  if (!list) return err ? <ErrorBox msg={err} /> : <Loading />;
  const owner = s.role === "owner";

  return (
    <>
      <PageHeader eyebrow={t("العملاء", "Clients")} title={t("العملاء والمنشآت", "Clients and facilities")} sub={t("لكل عميل (مالك أو مجموعة) منشأة أو أكثر", "Each client (an owner or a group) has one or more facilities")}
        actions={owner && <button className="btn btn-primary" onClick={() => setEdit({ ...blank })}>{t("+ عميل جديد", "+ New client")}</button>} />
      <ErrorBox msg={err} />
      {list.length === 0 ? <Empty title={t("لا يوجد عملاء بعد", "No clients yet")}>{owner ? t("أضف أول عميل من الزر أعلاه.", "Add your first client with the button above.") : t("لا توجد منشآت معيَّنة لك.", "You have no assigned facilities.")}</Empty> : (
        <div className="space-y-4">
          {list.map((c) => (
            <div key={c.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
                <div>
                  <div className="display text-base font-bold">{c.name}{c.source === "self" && <span className="chip ms-2 bg-accent-100 align-middle text-[11px] font-semibold text-accent">{t("تسجيل ذاتي", "Self-registered")}</span>}</div>
                  <div className="mt-1 text-xs text-muted">
                    {[c.cr_number && t(`سجل تجاري ${c.cr_number}`, `CR ${c.cr_number}`), c.contact_name, c.contact_phone].filter(Boolean).join(" - ") || t("لا توجد بيانات تواصل", "No contact details")}
                  </div>
                </div>
                {owner && (
                  <div className="flex gap-2">
                    <button className="btn btn-ghost" onClick={() => setEdit({ ...(Object.fromEntries(Object.keys(blank).map((k) => [k, (c as unknown as Record<string, string | null>)[k] ?? ""])) as typeof blank), id: c.id })}>{t("تعديل", "Edit")}</button>
                    <Link className="btn btn-primary" href={`/facilities/new?client=${c.id}`}>{t("+ منشأة", "+ Facility")}</Link>
                  </div>
                )}
              </div>
              {c.facilities.length > 0 ? (
                <div className="grid md:grid-cols-2 [&>*]:border-line max-md:[&>*:not(:first-child)]:border-t md:[&>*:nth-child(even)]:border-s md:[&>*:nth-child(n+3)]:border-t">
                  {c.facilities.map((f) => (
                    <Link key={f.id} href={`/facilities/${f.id}`} className="block px-5 py-3.5 hover:bg-[#fbfaf7]">
                      <div className="font-semibold text-brand-700">{f.name}</div>
                      <div className="text-xs text-muted">{L.FACILITY_TYPE[f.facility_type]}{f.city ? ` - ${f.city}` : ""}
                        {f.target_survey_date ? t(` - الزيارة ${fmtDate(f.target_survey_date)}`, ` - survey ${fmtDate(f.target_survey_date)}`) : ""}</div>
                    </Link>
                  ))}
                </div>
              ) : <div className="px-5 py-4 text-sm text-muted">{t("لا توجد منشآت لهذا العميل بعد.", "No facilities for this client yet.")}</div>}
            </div>
          ))}
        </div>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? t("تعديل عميل", "Edit client") : t("عميل جديد", "New client")}>
        {edit && (
          <form onSubmit={save} className="space-y-3">
            <div><label className="label">{t("اسم العميل", "Client name")}</label>
              <input className="input" required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">{t("السجل التجاري", "Commercial registration")}</label>
                <input className="input" value={edit.cr_number} onChange={(e) => setEdit({ ...edit, cr_number: e.target.value })} /></div>
              <div><label className="label">{t("جوال التواصل", "Contact mobile")}</label>
                <input className="input en" value={edit.contact_phone} onChange={(e) => setEdit({ ...edit, contact_phone: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">{t("اسم المسؤول", "Contact person")}</label>
                <input className="input" value={edit.contact_name} onChange={(e) => setEdit({ ...edit, contact_name: e.target.value })} /></div>
              <div><label className="label">{t("البريد", "Email")}</label>
                <input className="input en" type="email" value={edit.contact_email} onChange={(e) => setEdit({ ...edit, contact_email: e.target.value })} /></div>
            </div>
            <div><label className="label">{t("ملاحظات", "Notes")}</label>
              <textarea className="input" rows={3} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div>
            <button className="btn btn-primary w-full" disabled={busy}>{t("حفظ", "Save")}</button>
          </form>
        )}
      </Modal>
    </>
  );
}
