"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { Bar, Empty, ErrorBox, Loading, Modal, PageHeader, SectionTitle } from "@/components/ui";
import { FacilityNav } from "@/components/facility-nav";
import { daysUntil } from "@/lib/labels";
import { useLang } from "@/components/lang";
import { Explain } from "@/components/requirements";
import { useRefResolver } from "@/lib/use-refs";
import { addMonths, cycleCheck, reviewCycle, type Cycle } from "@/lib/review-cycle";

type Required = { id: string; name_en: string; name_ar: string | null; desc_en: string | null; desc_ar: string | null; related_refs: string | null };
type Policy = { id: string; required_policy_id: string | null; title: string; status: string; approved_on: string | null; next_review_on: string | null };
type Draft = { id?: string; required_policy_id: string | null; title: string; status: string; approved_on: string; next_review_on: string };
const blank: Draft = { required_policy_id: null, title: "", status: "draft", approved_on: "", next_review_on: "" };
const TONE: Record<string, string> = { draft: "bg-canvas text-muted", approved: "bg-ok-soft text-ok", needs_review: "bg-warn-soft text-warn", retired: "bg-canvas text-muted" };

export default function PoliciesPage() {
  const { id } = useParams<{ id: string }>();
  const { s } = useSession();
  const { t, L, c: ct, en, fmtDate } = useLang();
  const [fac, setFac] = useState<{ name: string; org_id: string } | null>(null);
  const [programId, setProgramId] = useState<string | null>(null);
  const [required, setRequired] = useState<Required[]>([]);
  const [list, setList] = useState<Policy[] | null>(null);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<Draft | null>(null);
  const resolve = useRefResolver(programId);
  const canEdit = s.role !== "viewer";

  const load = useCallback(async () => {
    const sb = supabase();
    const f = await sb.from("facilities").select("name, org_id, facility_type").eq("id", id).maybeSingle();
    if (f.error || !f.data) return setErr(errMsg(f.error) || "Facility not found");
    setFac(f.data);
    const p = await sb.from("standard_programs").select("id").eq("facility_type", f.data.facility_type)
      .order("effective_date", { ascending: false }).limit(1).maybeSingle();
    setProgramId(p.data?.id ?? null);
    const [r, own] = await Promise.all([
      sb.from("required_policies").select("id, name_en, name_ar, desc_en, desc_ar, related_refs").eq("program_id", p.data?.id ?? "").order("sort_order"),
      sb.from("facility_policies").select("id, required_policy_id, title, status, approved_on, next_review_on").eq("facility_id", id).order("title"),
    ]);
    if (r.error || own.error) return setErr(errMsg(r.error || own.error));
    setRequired(r.data as Required[]); setList(own.data as Policy[]);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit || !fac) return;
    const row = { title: edit.title, status: edit.status, approved_on: edit.approved_on || null, next_review_on: edit.next_review_on || null };
    const { error } = edit.id ? await supabase().from("facility_policies").update(row).eq("id", edit.id)
      : await supabase().from("facility_policies").insert({ ...row, org_id: fac.org_id, facility_id: id, required_policy_id: edit.required_policy_id });
    if (error) return setErr(errMsg(error));
    setEdit(null); load();
  }

  if (!list) return err ? <ErrorBox msg={err} /> : <Loading />;
  const byRequired = new Map(list.filter((p) => p.required_policy_id).map((p) => [p.required_policy_id!, p]));
  const extra = list.filter((p) => !p.required_policy_id);
  const approved = required.filter((r) => byRequired.get(r.id)?.status === "approved").length;
  const open = (p: Policy) => setEdit({ id: p.id, required_policy_id: p.required_policy_id, title: p.title, status: p.status,
    approved_on: p.approved_on ?? "", next_review_on: p.next_review_on ?? "" });
  // دورة المراجعة بحسب نوع الوثيقة: تُستنتج من الاسم
  const reqById = new Map(required.map((r) => [r.id, r]));
  const cycleOf = (p: { required_policy_id: string | null; title: string }) => reviewCycle(p.required_policy_id ? reqById.get(p.required_policy_id)?.name_en : null, p.title);
  const cycleText = (c: Cycle) => c.min !== c.max ? t(`من ${c.min / 12} إلى ${c.max / 12} سنوات`, `${c.min / 12} to ${c.max / 12} years`)
    : c.max === 12 ? t("سنة واحدة", "1 year") : c.max === 24 ? t("سنتان", "2 years") : t(`${c.max / 12} سنوات`, `${c.max / 12} years`);
  const cycleFlag = (c: Cycle, approved: string | null, review: string | null) => {
    const k = cycleCheck(c, approved, review);
    if (k === "over") return <div className="font-semibold text-bad">{t(`يجب ألا تتجاوز دورة المراجعة ${cycleText(c)}`, `The review cycle must not exceed ${cycleText(c)}`)}</div>;
    if (k === "under") return <div className="font-semibold text-warn">{t(`دورة المراجعة المعتمدة لهذا النوع ${cycleText(c)}`, `The review cycle for this type is ${cycleText(c)}`)}</div>;
    return null;
  };
  const dates = (p: Policy) => {
    const d = daysUntil(p.next_review_on);
    return (
      <div className="text-xs text-muted">
        <div>{t("اعتماد:", "Approved:")} {fmtDate(p.approved_on)}</div>
        <div className={d != null && d < 30 ? "font-semibold text-bad" : ""}>{t("مراجعة:", "Review:")} {fmtDate(p.next_review_on)}</div>
        {cycleFlag(cycleOf(p), p.approved_on, p.next_review_on)}
      </div>
    );
  };
  const editCycle = edit ? cycleOf(edit) : null;
  /** تغيير تاريخ الاعتماد يحتسب موعد المراجعة، ما لم يكن المستخدم قد كتب موعداً مختلفاً */
  function setApproved(v: string) {
    if (!edit || !editCycle) return;
    const auto = edit.approved_on ? addMonths(edit.approved_on, editCycle.min) : "";
    const keep = edit.next_review_on && edit.next_review_on !== auto;
    setEdit({ ...edit, approved_on: v, next_review_on: keep ? edit.next_review_on : v ? addMonths(v, editCycle.min) : "" });
  }

  return (
    <>
      <PageHeader tabs={<FacilityNav id={id} />} title={fac?.name ?? ""} sub={t("السياسات التي تطلبها المعايير وحالتها في المنشأة", "The policies the standards require and their status at this facility")} back={{ href: "/dashboard", label: t("لوحة المتابعة", "Dashboard") }} />
      <ErrorBox msg={err} />

      {required.length > 0 && (
        <>
          <div className="card mb-6 p-5">
            <div className="flex items-center justify-between text-sm"><span className="font-semibold">{t("السياسات المعتمدة", "Policies approved")}</span><span dir="ltr" className="num font-semibold">{approved} / {required.length}</span></div>
            <Bar value={Math.round((100 * approved) / required.length)} threshold={0} className="mt-3 h-2" />
          </div>
          <div className="card divide-y divide-line">
            {required.map((r, i) => {
              const p = byRequired.get(r.id);
              const name = ct(r.name_ar, r.name_en);
              return (
                <div key={r.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                  <div className="num w-6 pt-0.5 text-xs text-muted">{i + 1}</div>
                  <div className="min-w-56 flex-1">
                    <div className={`${name.cls} text-sm font-semibold`}>{name.text}</div>
                    {!en && r.name_ar && <div className="en text-xs text-muted">{r.name_en}</div>}
                    <Explain ar={r.desc_ar} en={r.desc_en} refs={r.related_refs} resolve={resolve} />
                  </div>
                  {p ? dates(p) : null}
                  <span className={`chip ${p ? TONE[p.status] : "bg-bad-soft text-bad"}`}>{p ? L.POLICY_STATUS[p.status] : t("غير مسجلة", "Not recorded")}</span>
                  {canEdit && (
                    <button className="btn btn-ghost h-8 px-3 text-xs"
                      onClick={() => p ? open(p) : setEdit({ ...blank, required_policy_id: r.id, title: r.name_ar ?? r.name_en })}>
                      {p ? t("تعديل", "Edit") : t("تسجيل", "Record")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <SectionTitle aside={canEdit && <button className="btn btn-ghost h-8 px-3 text-xs" onClick={() => setEdit({ ...blank })}>{t("+ سياسة", "+ Policy")}</button>}>
        {t("سياسات أخرى للمنشأة", "Other facility policies")}
      </SectionTitle>
      {extra.length === 0 ? <Empty title={t("لا توجد سياسات إضافية", "No additional policies")}>{t("أضف هنا أي سياسة لدى المنشأة غير واردة في القائمة أعلاه.", "Add any policy the facility has that is not in the list above.")}</Empty> : (
        <div className="card divide-y divide-line">
          {extra.map((p) => (
            <button key={p.id} disabled={!canEdit} className="flex w-full flex-wrap items-center gap-4 px-5 py-4 text-start hover:bg-[#fbfaf7]" onClick={() => open(p)}>
              <div className="min-w-48 flex-1"><div className="font-semibold">{p.title}</div></div>
              <span className={`chip ${TONE[p.status]}`}>{L.POLICY_STATUS[p.status]}</span>
              {dates(p)}
            </button>
          ))}
        </div>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.required_policy_id ? edit.title : edit?.id ? t("تعديل سياسة", "Edit policy") : t("سياسة جديدة", "New policy")}>
        {edit && (
          <form onSubmit={save} className="space-y-3">
            {!edit.required_policy_id && (
              <div><label className="label">{t("اسم السياسة", "Policy name")}</label><input className="input" required value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><label className="label">{t("الحالة", "Status")}</label><select className="input" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                {Object.entries(L.POLICY_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
              <div><label className="label">{t("تاريخ الاعتماد", "Approval date")}</label><input className="input" type="date" value={edit.approved_on} onChange={(e) => setApproved(e.target.value)} /></div>
              <div><label className="label">{t("موعد المراجعة", "Review date")}</label><input className="input" type="date" value={edit.next_review_on} onChange={(e) => setEdit({ ...edit, next_review_on: e.target.value })} /></div>
            </div>
            {editCycle && (
              <div className="text-xs text-muted">
                {t(`دورة المراجعة لهذا النوع: ${cycleText(editCycle)}. يُحتسب موعد المراجعة من تاريخ الاعتماد ويمكن تعديله.`, `Review cycle for this type: ${cycleText(editCycle)}. The review date is worked out from the approval date and can be changed.`)}
                {cycleFlag(editCycle, edit.approved_on || null, edit.next_review_on || null)}
              </div>
            )}
            <button className="btn btn-primary w-full">{t("حفظ", "Save")}</button>
          </form>
        )}
      </Modal>
    </>
  );
}
