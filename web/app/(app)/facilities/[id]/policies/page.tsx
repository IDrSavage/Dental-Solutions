"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { Empty, ErrorBox, Loading, Modal, PageHeader } from "@/components/ui";
import { FacilityNav } from "@/components/facility-nav";
import { daysUntil } from "@/lib/labels";
import { useLang } from "@/components/lang";

type Policy = { id: string; title: string; status: string; approved_on: string | null; next_review_on: string | null; location_note: string | null };
const blank = { title: "", status: "draft", approved_on: "", next_review_on: "", location_note: "" };
const TONE: Record<string, string> = { draft: "bg-canvas text-muted", approved: "bg-ok-soft text-ok", needs_review: "bg-warn-soft text-warn", retired: "bg-canvas text-muted" };

export default function PoliciesPage() {
  const { id } = useParams<{ id: string }>();
  const { s } = useSession();
  const { t, L, fmtDate } = useLang();
  const [fac, setFac] = useState<{ name: string; org_id: string } | null>(null);
  const [list, setList] = useState<Policy[] | null>(null);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<(typeof blank & { id?: string }) | null>(null);
  const canEdit = s.role !== "viewer";

  const load = useCallback(async () => {
    const sb = supabase();
    const [f, p] = await Promise.all([
      sb.from("facilities").select("name, org_id").eq("id", id).maybeSingle(),
      sb.from("facility_policies").select("id, title, status, approved_on, next_review_on, location_note").eq("facility_id", id).order("title"),
    ]);
    if (f.error || p.error) return setErr(errMsg(f.error || p.error));
    setFac(f.data); setList(p.data as Policy[]);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit || !fac) return;
    const { id: pid, ...v } = edit;
    const row = { title: v.title, status: v.status, approved_on: v.approved_on || null, next_review_on: v.next_review_on || null, location_note: v.location_note || null };
    const { error } = pid ? await supabase().from("facility_policies").update(row).eq("id", pid)
      : await supabase().from("facility_policies").insert({ ...row, org_id: fac.org_id, facility_id: id });
    if (error) return setErr(errMsg(error));
    setEdit(null); load();
  }

  if (!list) return err ? <ErrorBox msg={err} /> : <Loading />;
  return (
    <>
      <PageHeader tabs={<FacilityNav id={id} />} title={fac?.name ?? ""} sub={t("سجل سياسات المنشأة ومواعيد مراجعتها", "The facility policy register and review dates")} back={{ href: "/dashboard", label: t("لوحة المتابعة", "Dashboard") }}
        actions={canEdit && <button className="btn btn-primary" onClick={() => setEdit({ ...blank })}>{t("+ سياسة", "+ Policy")}</button>} />
      <ErrorBox msg={err} />
      {list.length === 0 ? <Empty title={t("لا توجد سياسات مسجلة", "No policies recorded")}>{t("سجّل سياسات المنشأة هنا مع تاريخ اعتمادها وموعد مراجعتها.", "Record the facility policies here with their approval and review dates.")}</Empty> : (
        <div className="card divide-y divide-line">
          {list.map((p) => {
            const d = daysUntil(p.next_review_on);
            return (
              <button key={p.id} disabled={!canEdit} className="flex w-full flex-wrap items-center gap-4 px-5 py-4 text-start hover:bg-[#fbfaf7]"
                onClick={() => setEdit({ id: p.id, title: p.title, status: p.status, approved_on: p.approved_on ?? "", next_review_on: p.next_review_on ?? "", location_note: p.location_note ?? "" })}>
                <div className="min-w-48 flex-1"><div className="font-semibold">{p.title}</div>
                  {p.location_note && <div className="text-xs text-muted">{p.location_note}</div>}</div>
                <span className={`chip ${TONE[p.status]}`}>{L.POLICY_STATUS[p.status]}</span>
                <div className="text-xs text-muted">{t("اعتماد:", "Approved:")} {fmtDate(p.approved_on)}</div>
                <div className={`text-xs ${d != null && d < 30 ? "font-semibold text-bad" : "text-muted"}`}>{t("مراجعة:", "Review:")} {fmtDate(p.next_review_on)}</div>
              </button>
            );
          })}
        </div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? t("تعديل سياسة", "Edit policy") : t("سياسة جديدة", "New policy")}>
        {edit && (
          <form onSubmit={save} className="space-y-3">
            <div><label className="label">{t("اسم السياسة", "Policy name")}</label><input className="input" required value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">{t("الحالة", "Status")}</label><select className="input" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                {Object.entries(L.POLICY_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
              <div><label className="label">{t("مكان الحفظ", "Where it is kept")}</label><input className="input" value={edit.location_note} onChange={(e) => setEdit({ ...edit, location_note: e.target.value })} /></div>
              <div><label className="label">{t("تاريخ الاعتماد", "Approval date")}</label><input className="input" type="date" value={edit.approved_on} onChange={(e) => setEdit({ ...edit, approved_on: e.target.value })} /></div>
              <div><label className="label">{t("موعد المراجعة", "Review date")}</label><input className="input" type="date" value={edit.next_review_on} onChange={(e) => setEdit({ ...edit, next_review_on: e.target.value })} /></div>
            </div>
            <button className="btn btn-primary w-full">{t("حفظ", "Save")}</button>
          </form>
        )}
      </Modal>
    </>
  );
}
