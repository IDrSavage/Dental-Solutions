"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { Bar, Empty, ErrorBox, Loading } from "@/components/ui";
import { useLang } from "@/components/lang";
import { Explain } from "@/components/requirements";
import { useRefResolver, type RefResolver } from "@/lib/use-refs";
import { DateCell } from "@/components/inline-cells";
import { useCycle } from "@/components/cycle";
import { addMonths, docCycle } from "@/lib/review-cycle";

const BUCKET = "facility-docs";
const MAX_BYTES = 15 * 1024 * 1024;
const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png";

type Doc = { id: string; name_en: string; name_ar: string | null; desc_en: string | null; desc_ar: string | null; source: string | null; related_refs: string | null; sort_order: number };
type State = { required_document_id: string; status: string; approved_on: string | null; next_review_on: string | null; pending_review: boolean; review_note: string | null };
type FileRow = { id: string; required_document_id: string; storage_path: string; file_name: string; size_bytes: number | null; by_client: boolean; uploaded_by: string | null; created_at: string };
const TONE: Record<string, string> = { exists: "bg-ok text-white border-ok", needs_update: "bg-warn text-white border-warn", missing: "bg-bad text-white border-bad" };
const blankState = (id: string): State => ({ required_document_id: id, status: "missing", approved_on: null, next_review_on: null, pending_review: false, review_note: null });

export type BoardFacility = { id: string; org_id: string; facility_type: string };

/** قائمة الوثائق المطلوبة للمنشأة: الحالة والملفات والتواريخ. للمكتب (مراجعة) وللعميل (رفع ومتابعة). */
export function DocumentsBoard({ facility, mode, canEdit, userId }: { facility: BoardFacility; mode: "staff" | "client"; canEdit: boolean; userId: string }) {
  const { t, L } = useLang();
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [state, setState] = useState<Map<string, State>>(new Map());
  const [files, setFiles] = useState<FileRow[]>([]);
  const [programId, setProgramId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const resolve = useRefResolver(programId);
  const client = mode === "client";

  const load = useCallback(async () => {
    const sb = supabase();
    const p = await sb.from("standard_programs").select("id").eq("facility_type", facility.facility_type)
      .order("effective_date", { ascending: false }).limit(1).maybeSingle();
    setProgramId(p.data?.id ?? null);
    const [d, st, fl] = await Promise.all([
      sb.from("required_documents").select("id, name_en, name_ar, desc_en, desc_ar, source, related_refs, sort_order").eq("program_id", p.data?.id ?? "").order("sort_order"),
      sb.from("facility_documents").select("required_document_id, status, approved_on, next_review_on, pending_review, review_note").eq("facility_id", facility.id),
      sb.from("facility_document_files").select("id, required_document_id, storage_path, file_name, size_bytes, by_client, uploaded_by, created_at").eq("facility_id", facility.id).order("created_at"),
    ]);
    const e = d.error || st.error || fl.error;
    if (e) return setErr(errMsg(e));
    setDocs(d.data as Doc[]);
    setState(new Map((st.data ?? []).map((x) => [x.required_document_id, x as State])));
    setFiles((fl.data ?? []) as FileRow[]);
  }, [facility.id, facility.facility_type]);
  useEffect(() => { load(); }, [load]);

  function patchLocal(docId: string, patch: Partial<State>) {
    setState((cur) => { const m = new Map(cur); m.set(docId, { ...(m.get(docId) ?? blankState(docId)), ...patch }); return m; });
  }

  /** المكتب يكتب مباشرة، والعميل يسجّل التواريخ فقط عبر دالة في قاعدة البيانات */
  async function save(doc: Doc, patch: Partial<State>) {
    if (!canEdit) return;
    const before = state.get(doc.id) ?? blankState(doc.id);
    patchLocal(doc.id, patch);
    const sb = supabase();
    const next = { ...before, ...patch };
    const { error } = client
      ? await sb.rpc("client_set_document_dates", { p_facility: facility.id, p_doc: doc.id, p_approved: next.approved_on, p_review: next.next_review_on })
      : await sb.from("facility_documents").upsert({
        facility_id: facility.id, org_id: facility.org_id, required_document_id: doc.id, ...patch,
        updated_by: userId, updated_at: new Date().toISOString(),
      }, { onConflict: "facility_id,required_document_id" });
    if (error) { setErr(errMsg(error)); patchLocal(doc.id, before); }
  }

  async function upload(doc: Doc, file: File) {
    setErr("");
    if (file.size > MAX_BYTES) return setErr(t("حجم الملف يتجاوز الحد المسموح، وهو 15 ميغابايت.", "The file is larger than the 15 MB limit."));
    const sb = supabase();
    const ext = (file.name.includes(".") ? file.name.split(".").pop()! : "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
    const path = `${facility.id}/${doc.id}/${crypto.randomUUID()}${ext ? "." + ext : ""}`;
    const up = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (up.error) {
      const m = up.error.message.toLowerCase();
      return setErr(m.includes("mime") || m.includes("type")
        ? t("نوع الملف غير مقبول. الأنواع المقبولة: PDF و Word و Excel و PowerPoint والصور.", "This file type is not accepted. Accepted: PDF, Word, Excel, PowerPoint and images.")
        : t("تعذّر رفع الملف: ", "The file could not be uploaded: ") + up.error.message);
    }
    const ins = await sb.from("facility_document_files").insert({
      org_id: facility.org_id, facility_id: facility.id, required_document_id: doc.id, storage_path: path,
      file_name: file.name.slice(0, 200), mime_type: file.type || null, size_bytes: file.size, uploaded_by: userId, by_client: client,
    }).select("id, required_document_id, storage_path, file_name, size_bytes, by_client, uploaded_by, created_at").single();
    if (ins.error) {
      await sb.storage.from(BUCKET).remove([path]);
      return setErr(errMsg(ins.error));
    }
    setFiles((cur) => [...cur, ins.data as FileRow]);
    if (client) patchLocal(doc.id, { pending_review: true });
  }

  async function removeFile(f: FileRow) {
    setErr("");
    const sb = supabase();
    const rm = await sb.storage.from(BUCKET).remove([f.storage_path]);
    if (rm.error || !rm.data?.length) return setErr(t("تعذّر حذف الملف.", "The file could not be deleted.") + (rm.error ? " " + rm.error.message : ""));
    const { error } = await sb.from("facility_document_files").delete().eq("id", f.id);
    if (error) return setErr(errMsg(error));
    setFiles((cur) => cur.filter((x) => x.id !== f.id));
  }

  async function openFile(f: FileRow) {
    // تُفتح النافذة قبل طلب الرابط حتى لا يحجبها المتصفح
    const w = window.open("about:blank", "_blank");
    const { data, error } = await supabase().storage.from(BUCKET).createSignedUrl(f.storage_path, 300);
    if (error || !data?.signedUrl) { w?.close(); return setErr(t("تعذّر فتح الملف.", "The file could not be opened.")); }
    if (w) w.location.replace(data.signedUrl); else window.location.href = data.signedUrl;
  }

  if (!docs) return err ? <ErrorBox msg={err} /> : <Loading />;
  if (docs.length === 0) {
    return (
      <Empty title={t("قائمة الوثائق لهذا النوع غير محمّلة بعد", "The document list for this facility type is not loaded yet")}>
        {t("تُضاف قائمة وثائق المجمعات بعد توفّر دليل عملية الاعتماد للمراكز والمجمعات الطبية.", "The list for medical complexes will be added once the accreditation process guide for ambulatory care centers is available.")}
      </Empty>
    );
  }
  const ready = docs.filter((d) => state.get(d.id)?.status === "exists").length;
  const byDoc = new Map<string, FileRow[]>();
  for (const f of files) byDoc.set(f.required_document_id, [...(byDoc.get(f.required_document_id) ?? []), f]);
  const pending = docs.filter((d) => state.get(d.id)?.pending_review && (byDoc.get(d.id) ?? []).some((f) => f.by_client)).length;
  const groups = ["offsite", "binder1", "binder2"].map((g) => ({ g, list: docs.filter((d) => d.source === g) })).filter((x) => x.list.length);

  return (
    <>
      <ErrorBox msg={err} />
      <div className="card mb-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-semibold">{client ? t("الوثائق المقبولة", "Documents accepted") : t("الوثائق الجاهزة", "Documents ready")}</span>
          <span className="flex items-center gap-3">
            {pending > 0 && <span className="chip bg-info-soft text-brand-700">{t(`بانتظار المراجعة: ${pending}`, `Awaiting review: ${pending}`)}</span>}
            <span dir="ltr" className="num font-semibold">{ready} / {docs.length}</span>
          </span>
        </div>
        <Bar value={Math.round((100 * ready) / docs.length)} threshold={0} className="mt-3 h-2" />
        <p className="mt-3 text-xs text-muted">
          {client
            ? t("ارفعوا نسخة من كل وثيقة متوفرة لديكم، ويراجعها فريقنا ويبيّن ما يحتاج منها إلى تحديث. الحد الأعلى للملف 15 ميغابايت. يُرجى عدم رفع أي ملف يتضمن بيانات مرضى.", "Upload a copy of each document you have. Our team reviews it and tells you what needs updating. Maximum 15 MB per file. Please do not upload any file containing patient data.")
            : t("ملفات PDF و Word و Excel و PowerPoint والصور، بحد أعلى 15 ميغابايت للملف. لا تُرفع ملفات تتضمن بيانات مرضى.", "PDF, Word, Excel, PowerPoint and image files, up to 15 MB each. Do not upload files containing patient data.")}
        </p>
      </div>
      {groups.map(({ g, list }) => (
        <div key={g} className="mb-6">
          <h2 className="mb-1 text-[15px] font-bold">{L.DOC_SOURCE[g]} <span className="text-sm font-normal text-muted">({list.length})</span></h2>
          {g === "offsite" && <p className="mb-2 text-xs text-muted">{t("ترسلها المنشأة عبر بوابة سباهي قبل موعد الزيارة الميدانية.", "The facility sends these through the CBAHI portal before the on-site visit.")}</p>}
          {g !== "offsite" && <p className="mb-2 text-xs text-muted">{t("تُجهَّز في ملفين لجلسة مراجعة الوثائق أثناء الزيارة.", "Prepared in two binders for the document review session during the visit.")}</p>}
          <div className="card divide-y divide-line">
            {list.map((d, i) => (
              <DocRow key={d.id} n={i + 1} doc={d} st={state.get(d.id)} files={byDoc.get(d.id) ?? []} client={client} canEdit={canEdit} userId={userId}
                resolve={resolve} onSave={(p) => save(d, p)} onUpload={(f) => upload(d, f)} onRemove={removeFile} onOpen={openFile} />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

function fmtSize(n: number | null, en: boolean) {
  if (!n) return "";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} ${en ? "KB" : "ك.ب"}`;
  return `${(n / 1024 / 1024).toFixed(1)} ${en ? "MB" : "م.ب"}`;
}

function DocRow({ n, doc, st, files, client, canEdit, userId, resolve, onSave, onUpload, onRemove, onOpen }: {
  n: number; doc: Doc; st?: State; files: FileRow[]; client: boolean; canEdit: boolean; userId: string; resolve: RefResolver;
  onSave: (p: Partial<State>) => void; onUpload: (f: File) => Promise<void>; onRemove: (f: FileRow) => Promise<void>; onOpen: (f: FileRow) => void;
}) {
  const { t, L, c: ct, en } = useLang();
  const { cycleText, cycleFlag } = useCycle();
  const pick = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const cycle = docCycle(doc.name_en);
  const status = st?.status ?? "";
  const pending = !!st?.pending_review && files.some((f) => f.by_client);

  /** تغيير تاريخ الاعتماد يحتسب موعد المراجعة، ما لم يُكتب موعد مختلف */
  function setApproved(v: string | null) {
    if (!cycle) return;
    const auto = st?.approved_on ? addMonths(st.approved_on, cycle.min) : null;
    const keep = st?.next_review_on && st.next_review_on !== auto;
    onSave({ approved_on: v, next_review_on: keep ? st!.next_review_on : v ? addMonths(v, cycle.min) : null });
  }

  const clientChip = pending ? { cls: "bg-info-soft text-brand-700", text: t("بانتظار مراجعة المستشار", "Awaiting consultant review") }
    : status === "exists" ? { cls: "bg-ok-soft text-ok", text: t("مقبولة", "Accepted") }
    : status === "needs_update" ? { cls: "bg-warn-soft text-warn", text: t("تحتاج إلى تحديث", "Needs updating") }
    : files.length ? { cls: "bg-canvas text-muted", text: t("مرفوعة", "Uploaded") }
    : { cls: "bg-bad-soft text-bad", text: t("غير مرفوعة", "Not uploaded") };

  return (
    <div className="px-4 py-3">
      <div className="flex flex-wrap items-start gap-3">
        <div className="num w-6 pt-0.5 text-xs text-muted">{n}</div>
        <div className="min-w-56 flex-1">
          <div className="text-sm font-semibold">{ct(doc.name_ar, doc.name_en).text}</div>
          {!en && doc.name_ar && <div className="en text-xs text-muted">{doc.name_en}</div>}
          <Explain ar={doc.desc_ar} en={doc.desc_en} refs={doc.related_refs} resolve={resolve} />
        </div>
        {client ? <span className={`chip ${clientChip.cls}`}>{clientChip.text}</span> : (
          <div className="flex flex-wrap items-center gap-1">
            {pending && <span className="chip bg-info-soft text-brand-700">{t("ملف جديد من العميل", "New file from the client")}</span>}
            {Object.entries(L.DOC_STATUS).map(([k, l]) => (
              <button key={k} disabled={!canEdit} onClick={() => onSave({ status: k, pending_review: false })}
                className={`rounded-sm border px-2.5 py-1 text-xs font-semibold ${status === k ? TONE[k] : "border-line-strong bg-paper text-muted hover:text-ink"}`}>{l}</button>
            ))}
          </div>
        )}
      </div>

      <div className="ms-9 mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
        {files.map((f) => {
          const mine = !client || (f.by_client && f.uploaded_by === userId);
          return (
            <span key={f.id} className="inline-flex max-w-full items-center gap-1.5 border border-line bg-canvas px-2 py-1">
              <button type="button" className="max-w-64 truncate font-semibold text-brand-700 hover:underline" title={f.file_name} onClick={() => onOpen(f)}>{f.file_name}</button>
              <span className="text-muted">{fmtSize(f.size_bytes, en)}</span>
              {!client && <span className="text-muted">· {f.by_client ? t("من العميل", "from the client") : t("من الفريق", "from the team")}</span>}
              {canEdit && mine && (confirm === f.id
                ? <button type="button" className="font-semibold text-bad hover:underline" onClick={async () => { setConfirm(null); await onRemove(f); }}>{t("تأكيد الحذف", "Confirm delete")}</button>
                : <button type="button" className="text-muted hover:text-bad" aria-label={t("حذف الملف", "Delete file")} onClick={() => setConfirm(f.id)}>{t("حذف", "Delete")}</button>)}
            </span>
          );
        })}
        {canEdit && (
          <>
            <input ref={pick} type="file" accept={ACCEPT} className="hidden"
              onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; setBusy(true); await onUpload(f); setBusy(false); }} />
            <button type="button" disabled={busy} className="border border-dashed border-line-strong px-2.5 py-1 font-semibold text-brand-700 hover:border-brand-700 disabled:opacity-60"
              onClick={() => pick.current?.click()}>{busy ? t("جارٍ الرفع...", "Uploading...") : t("+ رفع ملف", "+ Upload a file")}</button>
          </>
        )}
        {!canEdit && files.length === 0 && <span className="text-muted">{t("لا توجد ملفات", "No files")}</span>}
      </div>

      {cycle && (
        <div className="ms-9 mt-1.5 flex flex-wrap items-center gap-x-1 gap-y-1 text-xs text-muted">
          <span>{t("تاريخ الاعتماد", "Approved")}</span>
          <DateCell value={st?.approved_on ?? null} label={t("تاريخ الاعتماد", "Approval date")} empty={t("تحديد", "Set")} disabled={!canEdit} className="w-32" onChange={setApproved} />
          <span className="ms-2">{t("موعد المراجعة", "Review")}</span>
          <DateCell value={st?.next_review_on ?? null} label={t("موعد المراجعة", "Review date")} empty={t("تحديد", "Set")} disabled={!canEdit} className="w-32" onChange={(v) => onSave({ next_review_on: v })} />
          <span className="ms-2">{t(`دورة المراجعة: ${cycleText(cycle)}`, `Review cycle: ${cycleText(cycle)}`)}</span>
          <span className="w-full">{cycleFlag(cycle, st?.approved_on ?? null, st?.next_review_on ?? null)}</span>
        </div>
      )}

      {client
        ? st?.review_note && <div className="ms-9 mt-2 border-s-2 border-warn bg-warn-soft px-3 py-2 text-xs"><span className="font-semibold">{t("ملاحظة المستشار: ", "Consultant note: ")}</span>{st.review_note}</div>
        : (status === "needs_update" || st?.review_note || pending) && (
          <input key={st?.review_note ?? ""} className="input ms-9 mt-2 h-8 w-[calc(100%-2.25rem)] text-xs" disabled={!canEdit} defaultValue={st?.review_note ?? ""}
            placeholder={t("ملاحظة للعميل: ما المطلوب تحديثه في هذه الوثيقة", "Note to the client: what needs updating in this document")}
            onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== (st?.review_note ?? null)) onSave({ review_note: v }); }} />
        )}
    </div>
  );
}
