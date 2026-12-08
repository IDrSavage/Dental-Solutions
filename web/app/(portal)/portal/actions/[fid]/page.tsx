"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useClient } from "@/components/client-session";
import { BackLink, Bar, Empty, ErrorBox, Loading, Notice } from "@/components/ui";
import { CELL_BASE, DateCell } from "@/components/inline-cells";
import { daysAr, daysUntil } from "@/lib/labels";
import { useLang } from "@/components/lang";

type Item = {
  id: string; title: string; description: string | null; owner_name: string | null; owner_role: string | null;
  priority: string; status: string; due_date: string | null;
  substandards: { code: string; text_en: string; text_ar: string | null } | null;
};
type Patch = Partial<Pick<Item, "owner_name" | "owner_role" | "due_date" | "status">>;
const PR_ORDER: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
const PR_TONE: Record<string, string> = { critical: "bg-bad-soft text-bad", high: "bg-warn-soft text-warn", medium: "bg-info-soft text-brand-700", low: "bg-canvas text-muted" };
const ST_ON: Record<string, string> = { open: "border-ink bg-ink text-white", in_progress: "border-brand-700 bg-brand-700 text-white", done: "border-ok bg-ok text-white" };
const CLIENT_STATUS = ["open", "in_progress", "done"];

/** خطة العمل كما يراها العميل: يحدّد المسؤول والموعد والحالة لكل بند */
export default function PortalActions() {
  const { fid } = useParams<{ fid: string }>();
  const { c } = useClient();
  const { t, L, c: ct } = useLang();
  const fac = c.facilities.find((f) => f.id === fid);
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState("");
  const [show, setShow] = useState<"active" | "closed" | "all">("active");

  const load = useCallback(async () => {
    const { data, error } = await supabase().from("action_items")
      .select("id, title, description, owner_name, owner_role, priority, status, due_date, substandards(code, text_en, text_ar)")
      .eq("facility_id", fid).neq("status", "cancelled").range(0, 1999);
    if (error) return setErr(errMsg(error));
    const list = (data ?? []) as unknown as Item[];
    list.sort((a, b) => (PR_ORDER[a.priority] ?? 9) - (PR_ORDER[b.priority] ?? 9)
      || (a.substandards?.code ?? a.title).localeCompare(b.substandards?.code ?? b.title, "en", { numeric: true }));
    setItems(list);
  }, [fid]);
  useEffect(() => { if (fac?.client_shared) load(); }, [load, fac?.client_shared]);

  async function update(it: Item, patch: Patch) {
    setErr("");
    const next = { ...it, ...patch };
    setItems((cur) => cur && cur.map((x) => (x.id === it.id ? next : x)));
    const { error } = await supabase().rpc("client_update_action", {
      p_id: it.id, p_owner_name: next.owner_name, p_owner_role: next.owner_role, p_due_date: next.due_date, p_status: next.status,
    });
    if (error) { setErr(errMsg(error)); setItems((cur) => cur && cur.map((x) => (x.id === it.id ? it : x))); }
  }

  if (!fac) return <ErrorBox msg={t("المنشأة غير موجودة أو ليست لديك صلاحية الوصول إليها", "Facility not found, or you do not have access to it")} />;
  const back = <BackLink href="/portal" label={t("منشأتي", "My facility")} />;
  if (!fac.client_shared) return <>{back}<div className="mt-4"><Notice tone="info">{t("لم تُشارَك خطة العمل معكم بعد. تظهر هنا بعد أن يُتمّ فريقنا تقييم المنشأة.", "The action plan has not been shared with you yet. It appears here once our team completes the assessment of your facility.")}</Notice></div></>;
  if (!items) return err ? <ErrorBox msg={err} /> : <Loading />;

  const closed = items.filter((x) => ["done", "verified"].includes(x.status));
  const active = items.filter((x) => !["done", "verified"].includes(x.status));
  const noOwner = active.filter((x) => !x.owner_name).length;
  const noDue = active.filter((x) => !x.due_date).length;
  const late = active.filter((x) => { const d = daysUntil(x.due_date); return d != null && d < 0; }).length;
  const shown = show === "active" ? active : show === "closed" ? closed : items;
  /** عنوان البند الآلي يُعرض بلغة الواجهة */
  const title = (it: Item) => it.substandards && /^(Meet|استيفاء) /.test(it.title) ? t(`استيفاء ${it.substandards.code}`, `Meet ${it.substandards.code}`) : it.title;

  return (
    <>
      {back}
      <div className="mt-2 mb-6 border-b border-line pb-5">
        <div className="eyebrow mb-1">{fac.name}</div>
        <h1 className="text-[22px] font-bold leading-snug">{t("خطة العمل", "Action plan")}</h1>
        <p className="mt-1 max-w-3xl text-[13.5px] leading-7 text-muted">
          {t("البنود التي تحتاج إلى استكمال بحسب تقييم فريقنا. يُرجى تحديد المسؤول عن كل بند وموعد إنجازه، ثم تحديث حالته عند البدء وعند الإنجاز.",
            "The items that need work according to our team's assessment. Please set an owner and a due date for each item, then update its status when work starts and when it is done.")}
        </p>
      </div>
      <ErrorBox msg={err} />
      {items.length === 0 ? (
        <Empty title={t("لا توجد بنود في خطة العمل", "The action plan has no items")} />
      ) : (
        <>
          <div className="card mb-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold">{t("البنود المنجزة", "Items done")}</span>
              <span dir="ltr" className="num font-semibold">{closed.length} / {items.length}</span>
            </div>
            <Bar value={Math.round((100 * closed.length) / items.length)} threshold={0} className="mt-3 h-2" />
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
              <span>{t(`دون مسؤول: ${noOwner}`, `No owner: ${noOwner}`)}</span>
              <span>{t(`دون موعد: ${noDue}`, `No due date: ${noDue}`)}</span>
              <span className={late ? "font-semibold text-bad" : ""}>{t(`متأخرة: ${late}`, `Overdue: ${late}`)}</span>
            </div>
          </div>
          <div className="mb-4 flex flex-wrap gap-2 text-sm">
            {([["active", t("الجارية", "In progress"), active.length], ["closed", t("المنجزة", "Done"), closed.length], ["all", t("الكل", "All"), items.length]] as const).map(([k, l, n]) => (
              <button key={k} onClick={() => setShow(k)} className={`rounded-sm border px-3 py-1 font-semibold ${show === k ? "border-brand-700 bg-brand-700 text-white" : "border-line-strong bg-paper text-muted hover:text-ink"}`}>{l} <span className="num font-normal">{n}</span></button>
            ))}
          </div>
          {shown.length === 0 ? <Empty title={t("لا توجد بنود في هذا التصنيف", "No items in this view")} /> : (
            <div className="card divide-y divide-line">
              {shown.map((it) => {
                const d = daysUntil(it.due_date);
                const locked = it.status === "verified";
                const isLate = !["done", "verified"].includes(it.status) && d != null && d < 0;
                const sub = it.substandards ? ct(it.substandards.text_ar, it.substandards.text_en) : null;
                return (
                  <div key={it.id} className="px-4 py-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-56 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold">{title(it)}</span>
                          <span className={`chip ${PR_TONE[it.priority]}`}>{L.PRIORITY[it.priority]}</span>
                        </div>
                        {sub && <div className={`${sub.cls} mt-1 max-w-3xl text-[13px] leading-relaxed text-muted`}>{sub.text}</div>}
                        {it.description && <div className="mt-1.5 max-w-3xl border-s-2 border-line ps-3 text-[13px] leading-relaxed"><span className="font-semibold">{t("ملاحظة المستشار: ", "Consultant note: ")}</span>{it.description}</div>}
                      </div>
                      {locked ? <span className="chip bg-ok-soft text-ok">{t("تحقق المستشار من الإنجاز", "Verified by the consultant")}</span> : (
                        <div className="flex gap-1">
                          {CLIENT_STATUS.map((k) => (
                            <button key={k} onClick={() => it.status !== k && update(it, { status: k })}
                              className={`rounded-sm border px-2.5 py-1 text-xs font-semibold ${it.status === k ? ST_ON[k] : "border-line-strong bg-paper text-muted hover:text-ink"}`}>{L.ACTION_STATUS[k]}</button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-1 text-xs text-muted">
                      <span>{t("المسؤول", "Owner")}</span>
                      <input key={"n" + (it.owner_name ?? "")} className={`${CELL_BASE} w-40 text-ink`} disabled={locked} maxLength={120} defaultValue={it.owner_name ?? ""} placeholder={t("اسم المسؤول", "Owner name")} aria-label={t("اسم المسؤول", "Owner name")}
                        onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== it.owner_name) update(it, { owner_name: v }); }} />
                      <input key={"r" + (it.owner_role ?? "")} className={`${CELL_BASE} w-36 text-ink`} disabled={locked} maxLength={120} defaultValue={it.owner_role ?? ""} placeholder={t("المنصب", "Position")} aria-label={t("المنصب", "Position")}
                        onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== it.owner_role) update(it, { owner_role: v }); }} />
                      <span className="ms-2">{t("موعد الإنجاز", "Due")}</span>
                      <span className={isLate ? "font-semibold text-bad" : "text-ink"}>
                        <DateCell value={it.due_date} label={t("موعد الإنجاز", "Due date")} empty={t("تحديد الموعد", "Set a date")} disabled={locked} onChange={(v) => update(it, { due_date: v })} />
                      </span>
                      {isLate && <span className="font-semibold text-bad">{t(`متأخر ${daysAr(-d!)}`, `${-d!} days overdue`)}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
