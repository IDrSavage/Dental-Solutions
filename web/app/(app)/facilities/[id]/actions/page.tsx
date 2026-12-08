"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { Empty, ErrorBox, Loading, Modal, PageHeader } from "@/components/ui";
import { FacilityNav } from "@/components/facility-nav";
import { daysAr, daysUntil } from "@/lib/labels";
import { useLang } from "@/components/lang";
import { CELL, DateCell } from "@/components/inline-cells";
import { ClientShare } from "@/components/client-share";

type Item = {
  id: string; title: string; description: string | null; owner_name: string | null; owner_role: string | null;
  priority: string; status: string; due_date: string | null; closed_at: string | null; substandard_id: string | null;
  substandards: { code: string; text_en: string; text_ar: string | null } | null;
};
const blank = { title: "", description: "", owner_name: "", owner_role: "", priority: "medium", status: "open", due_date: "" };
const PR_TONE: Record<string, string> = { critical: "bg-bad-soft text-bad", high: "bg-warn-soft text-warn", medium: "bg-info-soft text-brand-700", low: "bg-canvas text-muted" };
const ST_TONE: Record<string, string> = { open: "bg-canvas text-ink", in_progress: "bg-info-soft text-brand-700", done: "bg-ok-soft text-ok", verified: "bg-ok-soft text-ok", cancelled: "bg-canvas text-muted" };

export default function ActionsPage() {
  const { id } = useParams<{ id: string }>();
  const { s } = useSession();
  const { t, L, c: ct, fmtDate } = useLang();
  const [items, setItems] = useState<Item[] | null>(null);
  const [fac, setFac] = useState<{ name: string; org_id: string } | null>(null);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<(typeof blank & { id?: string }) | null>(null);
  const [status, setStatusF] = useState("active");
  const canEdit = s.role !== "viewer";

  const load = useCallback(async () => {
    const sb = supabase();
    const [f, a] = await Promise.all([
      sb.from("facilities").select("name, org_id").eq("id", id).maybeSingle(),
      sb.from("action_items").select("id, title, description, owner_name, owner_role, priority, status, due_date, closed_at, substandard_id, substandards(code, text_en, text_ar)")
        .eq("facility_id", id).order("due_date", { nullsFirst: false }).range(0, 1999),
    ]);
    if (f.error || a.error) return setErr(errMsg(f.error || a.error));
    setFac(f.data); setItems(a.data as unknown as Item[]);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit || !fac) return;
    const { id: itemId, ...v } = edit;
    const row = { ...v, description: v.description || null, owner_name: v.owner_name || null, owner_role: v.owner_role || null,
      due_date: v.due_date || null, closed_at: ["done", "verified"].includes(v.status) ? new Date().toISOString() : null };
    const { error } = itemId
      ? await supabase().from("action_items").update(row).eq("id", itemId)
      : await supabase().from("action_items").insert({ ...row, org_id: fac.org_id, facility_id: id, created_by: s.userId });
    if (error) return setErr(errMsg(error));
    setEdit(null); load();
  }

  /** تعديل المسؤول أو الموعد من الجدول مباشرة */
  async function quickField(it: Item, patch: Partial<Pick<Item, "owner_name" | "owner_role" | "due_date">>) {
    setItems((cur) => cur && cur.map((x) => (x.id === it.id ? { ...x, ...patch } : x)));
    const { error } = await supabase().from("action_items").update(patch).eq("id", it.id);
    if (error) { setErr(errMsg(error)); load(); }
  }

  async function quickStatus(it: Item, st: string) {
    const { error } = await supabase().from("action_items")
      .update({ status: st, closed_at: ["done", "verified"].includes(st) ? new Date().toISOString() : null }).eq("id", it.id);
    if (error) return setErr(errMsg(error));
    load();
  }

  if (!items) return err ? <ErrorBox msg={err} /> : <Loading />;
  const shown = items.filter((i) => status === "all" ? true : status === "active" ? ["open", "in_progress"].includes(i.status) : i.status === status);
  const counts = Object.fromEntries(Object.keys(L.ACTION_STATUS).map((k) => [k, items.filter((i) => i.status === k).length]));
  const overdue = items.filter((i) => ["open", "in_progress"].includes(i.status) && (daysUntil(i.due_date) ?? 1) < 0).length;

  return (
    <>
      <PageHeader tabs={<FacilityNav id={id} />} title={fac?.name ?? ""} sub={t("خطة العمل التصحيحية", "Corrective action plan")} back={{ href: "/dashboard", label: t("لوحة المتابعة", "Dashboard") }}
        actions={canEdit && <button className="btn btn-primary" onClick={() => setEdit({ ...blank })}>{t("+ بند جديد", "+ New item")}</button>} />
      <ErrorBox msg={err} />
      <ClientShare facilityId={id} />
      <div className="no-print mb-4 flex flex-wrap gap-2 text-sm">
        {[["active", `${t("الحالية", "Current")} (${(counts.open ?? 0) + (counts.in_progress ?? 0)})`], ["done", `${t("المنجزة", "Done")} (${counts.done ?? 0})`],
          ["verified", `${t("تم التحقق", "Verified")} (${counts.verified ?? 0})`], ["all", `${t("الكل", "All")} (${items.length})`]].map(([k, l]) => (
          <button key={k} onClick={() => setStatusF(k)} className={`rounded-sm border px-3 py-1.5 text-[13px] ${status === k ? "border-brand-700 bg-brand-700 text-white" : "border-line-strong bg-paper text-muted hover:text-ink"}`}>{l}</button>
        ))}
        {overdue > 0 && <span className="chip self-center bg-bad-soft text-bad">{overdue} {t("متأخر", "overdue")}</span>}
      </div>
      {shown.length === 0 ? <Empty title={t("لا توجد بنود", "No items")}>{t("تُضاف البنود تلقائياً عند تقييم بند بدرجة «جزئي» أو «غير مستوفى»، ويمكن إضافة بند يدوياً.", "Items are added automatically when an item is scored Partial or Not met. You can also add one by hand.")}</Empty> : (
        <div className="card overflow-x-auto">
          <table className="tbl">
            <thead><tr>
              <th>{t("البند", "Item")}</th><th>{t("المسؤول", "Owner")}</th><th>{t("الأولوية", "Priority")}</th><th>{t("الموعد", "Due")}</th><th>{t("الحالة", "Status")}</th>
            </tr></thead>
            <tbody>
              {shown.map((it) => {
                const d = daysUntil(it.due_date);
                const late = ["open", "in_progress"].includes(it.status) && d != null && d < 0;
                return (
                  <tr key={it.id} className="align-top">
                    <td className="max-w-md">
                      <button className="text-start font-semibold text-brand-700 hover:underline" disabled={!canEdit}
                        onClick={() => setEdit({ id: it.id, title: it.title, description: it.description ?? "", owner_name: it.owner_name ?? "",
                          owner_role: it.owner_role ?? "", priority: it.priority, status: it.status, due_date: it.due_date ?? "" })}>{it.title}</button>
                      {it.substandards && <div className={`${ct(it.substandards.text_ar, it.substandards.text_en).cls} mt-1 line-clamp-2 text-xs text-muted`}><span className="code">{it.substandards.code}</span>: {ct(it.substandards.text_ar, it.substandards.text_en).text}</div>}
                      {it.description && <div className="mt-1 text-xs">{it.description}</div>}
                    </td>
                    <td className="min-w-40 text-xs">
                      {canEdit ? (
                        <>
                          <input key={"n" + (it.owner_name ?? "")} className={CELL} defaultValue={it.owner_name ?? ""} placeholder={t("اسم المسؤول", "Owner name")} aria-label={t("اسم المسؤول", "Owner name")}
                            onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== it.owner_name) quickField(it, { owner_name: v }); }} />
                          <input key={"r" + (it.owner_role ?? "")} className={`${CELL} text-muted`} defaultValue={it.owner_role ?? ""} placeholder={t("المنصب", "Position")} aria-label={t("المنصب", "Position")}
                            onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== it.owner_role) quickField(it, { owner_role: v }); }} />
                        </>
                      ) : <>{it.owner_name ?? "-"}{it.owner_role && <div className="text-muted">{it.owner_role}</div>}</>}
                    </td>
                    <td><span className={`chip ${PR_TONE[it.priority]}`}>{L.PRIORITY[it.priority]}</span></td>
                    <td className={`whitespace-nowrap text-xs ${late ? "font-semibold text-bad" : ""}`}>
                      {canEdit ? (
                        <DateCell value={it.due_date} label={t("الموعد", "Due date")} empty={t("تحديد الموعد", "Set a date")} onChange={(v) => quickField(it, { due_date: v })} />
                      ) : fmtDate(it.due_date)}
                      {late && <div className="px-1.5">{t(`متأخر ${daysAr(-d!)}`, `${-d!} days overdue`)}</div>}
                    </td>
                    <td>
                      {canEdit ? (
                        <select className={`rounded-sm border-0 px-2 py-1 text-xs font-semibold ${ST_TONE[it.status]}`} value={it.status} onChange={(e) => quickStatus(it, e.target.value)}>
                          {Object.entries(L.ACTION_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      ) : <span className={`chip ${ST_TONE[it.status]}`}>{L.ACTION_STATUS[it.status]}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? t("تعديل البند", "Edit item") : t("بند جديد", "New item")}>
        {edit && (
          <form onSubmit={save} className="space-y-3">
            <div><label className="label">{t("العنوان", "Title")}</label><input className="input" required value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
            <div><label className="label">{t("المطلوب", "What is needed")}</label><textarea className="input" rows={3} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">{t("المسؤول في المنشأة", "Owner at the facility")}</label><input className="input" value={edit.owner_name} onChange={(e) => setEdit({ ...edit, owner_name: e.target.value })} /></div>
              <div><label className="label">{t("المنصب", "Position")}</label><input className="input" value={edit.owner_role} onChange={(e) => setEdit({ ...edit, owner_role: e.target.value })} /></div>
              <div><label className="label">{t("الأولوية", "Priority")}</label>
                <select className="input" value={edit.priority} onChange={(e) => setEdit({ ...edit, priority: e.target.value })}>
                  {Object.entries(L.PRIORITY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
              <div><label className="label">{t("الموعد", "Due date")}</label><input className="input" type="date" value={edit.due_date} onChange={(e) => setEdit({ ...edit, due_date: e.target.value })} /></div>
              <div><label className="label">{t("الحالة", "Status")}</label>
                <select className="input" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                  {Object.entries(L.ACTION_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            </div>
            <button className="btn btn-primary w-full">{t("حفظ", "Save")}</button>
          </form>
        )}
      </Modal>
    </>
  );
}
