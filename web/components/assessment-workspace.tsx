"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { BackLink, Bar, ErrorBox, Loading, Pct, Verdict } from "@/components/ui";
import { useAssessment } from "@/lib/use-assessment";
import { useLang } from "@/components/lang";
import type { Resp, Standard, Sub } from "@/lib/scoring";

const SCORES: { v: number | "na"; ar: string; en: string; on: string }[] = [
  { v: 2, ar: "مستوفى", en: "Met", on: "bg-ok text-white border-ok" },
  { v: 1, ar: "جزئي", en: "Partial", on: "bg-warn text-white border-warn" },
  { v: 0, ar: "غير مستوفى", en: "Not met", on: "bg-bad text-white border-bad" },
  { v: "na", ar: "لا ينطبق", en: "N/A", on: "bg-muted text-white border-muted" },
];

export type WorkspaceProps = {
  id: string; userId: string; canEdit: boolean; mode: "staff" | "client";
  backHref: (facilityId: string) => string; reportHref: string;
  /** موضع الشريط الثابت تحت رأس الصفحة */
  stickyClass: string;
  /** نص إرشادي فوق المعايير */
  intro?: React.ReactNode;
};

/** شاشة التقييم بنداً بنداً: للمكتب (كاملة) وللعميل (تقييم ذاتي بدون خطة العمل) */
export function AssessmentWorkspace({ id, userId, canEdit, mode, backHref, reportHref, stickyClass, intro }: WorkspaceProps) {
  const A = useAssessment(id);
  const { t, c: ct, asmTitle } = useLang();
  const client = mode === "client";
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "todo" | "gaps" | "needs">("all");
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(0);
  // نسخة فورية من بنود خطة العمل: تمنع إضافة البند مرتين عند ضغطتين متتاليتين
  const actionRef = useRef<Set<string>>(new Set());
  useEffect(() => { actionRef.current = A.actionSubs; }, [A.actionSubs]);
  const chain = useRef<Map<string, Promise<void>>>(new Map());
  function queued(subId: string, run: () => Promise<void>) {
    const p = (chain.current.get(subId) ?? Promise.resolve()).then(run, run);
    chain.current.set(subId, p);
    return p;
  }

  const currentChapter = chapterId ?? A.chapters[0]?.id ?? null;
  const subsByStd = useMemo(() => {
    const m = new Map<string, Sub[]>();
    for (const x of A.subs) { if (!m.has(x.standard_id)) m.set(x.standard_id, []); m.get(x.standard_id)!.push(x); }
    return m;
  }, [A.subs]);

  if (!A.loaded) return A.err ? <ErrorBox msg={A.err} /> : <Loading text={t("جارٍ تحميل المعايير...", "Loading the standards...")} />;
  const head = A.head!, prog = head.standard_programs!, R = A.readiness!;
  const selfAsm = !!head.by_client;
  let needs = 0;
  for (const r of A.responses.values()) if (r.needs_consultant) needs++;
  const threshold = Number(prog.pass_threshold_pct);

  function matches(x: Sub) {
    const r = A.responses.get(x.id);
    if (filter === "todo" && r && (r.is_na || r.score != null)) return false;
    if (filter === "needs" && !r?.needs_consultant) return false;
    if (filter === "gaps" && !(r && !r.is_na && r.score != null && r.score < 2)) return false;
    if (q.trim()) {
      const k = q.trim().toLowerCase();
      return x.code.toLowerCase().includes(k) || x.text_en.toLowerCase().includes(k) || (x.text_ar ?? "").includes(k);
    }
    return true;
  }
  const searching = q.trim().length > 0 || filter !== "all";
  const visibleStandards: Standard[] = A.standards
    .filter((st) => (searching ? true : st.chapter_id === currentChapter))
    .filter((st) => !searching || (subsByStd.get(st.id) ?? []).some(matches) ||
      (q.trim() && st.code.toLowerCase().includes(q.trim().toLowerCase())))
    .filter((st) => !searching || A.applicable.get(st.chapter_id) !== false);

  async function save(sub: Sub, patch: Partial<Resp>) {
    if (!canEdit) return;
    const prev = A.responses.get(sub.id);
    const next: Resp = {
      substandard_id: sub.id, score: null, is_na: false, note: null, document_status: null, document_location: null,
      needs_consultant: false, ...prev, ...patch,
    };
    if (next.is_na) next.score = null;
    if (next.needs_consultant) { next.score = null; next.is_na = false; }
    const m = new Map(A.responses); m.set(sub.id, next); A.setResponses(m);
    setSaving((n) => n + 1);
    const { data, error } = await supabase().from("assessment_responses").upsert({
      org_id: head.org_id, facility_id: head.facility_id, assessment_id: head.id, substandard_id: sub.id,
      score: next.score, is_na: next.is_na, note: next.note, document_status: next.document_status,
      document_location: next.document_location, needs_consultant: !!next.needs_consultant,
      assessed_by: userId, assessed_at: new Date().toISOString(),
    }, { onConflict: "assessment_id,substandard_id" }).select("id").single();
    setSaving((n) => n - 1);
    if (error) {
      A.setErr(t("تعذّر الحفظ: ", "Not saved: ") + errMsg(error));
      const back = new Map(A.responses); if (prev) back.set(sub.id, prev); else back.delete(sub.id); A.setResponses(back);
    } else {
      if (data && !prev?.id) A.setResponses((cur) => { const c = new Map(cur); const r = c.get(sub.id); if (r) c.set(sub.id, { ...r, id: data.id }); return c; });
      if ("score" in patch || "is_na" in patch || "needs_consultant" in patch) await queued(sub.id, () => syncAction(sub, next, data?.id ?? prev?.id ?? null));
      else if ("note" in patch) await queued(sub.id, () => syncActionNote(sub, prev?.note ?? null, next.note));
    }
  }

  function markAction(subId: string, on: boolean) {
    const ns = new Set(actionRef.current);
    if (on) ns.add(subId); else ns.delete(subId);
    actionRef.current = ns; A.setActionSubs(ns);
  }

  /** في تقييم المكتب: «جزئي» أو «غير مستوفى» يضيف البند إلى خطة العمل تلقائياً، وزوال الفجوة يلغي البند ما دام لم يبدأ العمل عليه */
  async function syncAction(sub: Sub, r: Resp | null, respId: string | null) {
    if (client || !canEdit) return;
    const gap = !!r && !r.is_na && r.score != null && r.score < 2;
    const has = actionRef.current.has(sub.id);
    const sb = supabase();
    if (gap && !has) {
      markAction(sub.id, true);
      const st = A.standards.find((x) => x.id === sub.standard_id);
      const priority = st?.is_core ? "critical" : r!.score === 0 ? "high" : "medium";
      const old = await sb.from("action_items").select("id").eq("assessment_id", head.id).eq("substandard_id", sub.id).eq("status", "cancelled").limit(1);
      const { error } = old.data?.length
        ? await sb.from("action_items").update({ status: "open", closed_at: null, priority, response_id: respId, description: r!.note ?? null }).eq("id", old.data[0].id)
        : await sb.from("action_items").insert({
          org_id: head.org_id, facility_id: head.facility_id, assessment_id: head.id, response_id: respId, substandard_id: sub.id,
          title: t(`استيفاء ${sub.code}`, `Meet ${sub.code}`), description: r!.note ?? null, priority, created_by: userId,
        });
      if (old.error || error) { markAction(sub.id, false); A.setErr(errMsg(old.error || error)); }
    } else if (!gap && has) {
      const { data, error } = await sb.from("action_items").update({ status: "cancelled" })
        .eq("assessment_id", head.id).eq("substandard_id", sub.id).eq("status", "open").select("id");
      if (error) return A.setErr(errMsg(error));
      const left = await sb.from("action_items").select("id").eq("assessment_id", head.id).eq("substandard_id", sub.id).neq("status", "cancelled").limit(1);
      if (data?.length && !left.data?.length) markAction(sub.id, false);
    }
  }

  /** التعليق هو وصف بند خطة العمل، ما لم يُعدَّل الوصف يدوياً في الخطة */
  async function syncActionNote(sub: Sub, before: string | null, after: string | null) {
    if (client || !canEdit || !actionRef.current.has(sub.id)) return;
    const sb = supabase();
    const cur = await sb.from("action_items").select("id, description").eq("assessment_id", head.id).eq("substandard_id", sub.id).in("status", ["open", "in_progress"]);
    const ids = (cur.data ?? []).filter((a) => !a.description || a.description === before).map((a) => a.id);
    if (!ids.length) return;
    const { error } = await sb.from("action_items").update({ description: after }).in("id", ids);
    if (error) A.setErr(errMsg(error));
  }

  async function clearScore(sub: Sub) {
    const r = A.responses.get(sub.id);
    if (!r) return;
    if (!r.note && !r.document_status && !r.needs_consultant) {
      const m = new Map(A.responses); m.delete(sub.id); A.setResponses(m);
      const { error } = await supabase().from("assessment_responses").delete().eq("assessment_id", head.id).eq("substandard_id", sub.id);
      if (error) A.setErr(errMsg(error)); else await queued(sub.id, () => syncAction(sub, null, null));
    } else save(sub, { score: null, is_na: false, needs_consultant: false });
  }

  async function toggleChapter(cid: string, on: boolean) {
    const m = new Map(A.applicable); m.set(cid, on); A.setApplicable(m);
    const { error } = await supabase().from("assessment_chapters")
      .upsert({ assessment_id: head.id, chapter_id: cid, is_applicable: on }, { onConflict: "assessment_id,chapter_id" });
    if (error) A.setErr(errMsg(error));
  }

  async function addAction(sub: Sub) {
    const r = A.responses.get(sub.id) ?? null;
    await queued(sub.id, () => syncAction(sub, r, r?.id ?? null));
  }

  async function setStatus(status: string) {
    const { error } = await supabase().from("assessments").update({
      status, completed_at: status === "completed" ? new Date().toISOString().slice(0, 10) : null,
    }).eq("id", head.id);
    if (error) return A.setErr(errMsg(error));
    A.reload();
  }

  const answered = R.total - R.unanswered;

  return (
    <div className="-mx-4 -mt-8 md:-mx-8">
      {/* شريط الجاهزية */}
      <div className={`sticky z-30 border-b border-line bg-paper px-4 py-3 md:px-8 ${stickyClass}`}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="min-w-0">
            <BackLink href={backHref(head.facility_id)} label={head.facilities?.name ?? ""} />
            <div className="display truncate font-bold">{asmTitle(head.title)}
              {!client && <span className="text-xs font-normal text-muted"> ({ct(prog.name_ar, prog.name_en).text})</span>}
              {!client && selfAsm && <span className="chip ms-2 bg-accent-100 text-[11px] text-accent">{t("تقييم ذاتي من العميل", "Client self-assessment")}</span>}</div>
          </div>
          <div className="flex items-center gap-3">
            <Pct value={R.overall} threshold={threshold} className="text-3xl" />
            <Verdict pass={R.wouldPass} hasData={R.overall != null} incomplete={R.unanswered > 0} />
          </div>
          <div className="min-w-40 flex-1">
            <div className="flex justify-between text-xs text-muted"><span>{t(`تم تقييم ${answered} من ${R.total}`, `${answered} of ${R.total} assessed`)}{needs > 0 && t(` · تحتاج إلى مستشار: ${needs}`, ` · ${needs} need a consultant`)}</span>
              <span>{saving > 0 ? t("جارٍ الحفظ...", "Saving...") : t("محفوظ", "Saved")}</span></div>
            <Bar value={R.total ? Math.round((100 * answered) / R.total) : 0} threshold={0} className="mt-1.5" />
          </div>
          <div className="flex gap-2">
            <Link href={reportHref} className={client ? "btn btn-primary" : "btn btn-ghost"}>{client ? t("عرض مستوى الجاهزية", "See your level") : t("تقرير الفجوات", "Gap report")}</Link>
            {canEdit && !client && (head.status === "completed"
              ? <button className="btn btn-ghost" onClick={() => setStatus("in_progress")}>{t("إعادة فتح", "Reopen")}</button>
              : <button className="btn btn-primary" onClick={() => setStatus("completed")}>{t("إنهاء التقييم", "Finish assessment")}</button>)}
          </div>
        </div>
        {!client && R.reasons.length > 0 && R.overall != null && (
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            {R.reasons.map((r) => <span key={r} className="chip bg-bad-soft text-bad">{r}</span>)}
          </div>
        )}
      </div>

      <div className="flex gap-6 px-4 py-6 md:px-8">
        {/* الفصول */}
        <aside className="sticky top-44 hidden h-[calc(100vh-12rem)] w-64 shrink-0 overflow-y-auto lg:block">
          <div className="eyebrow mb-2 px-3">{t("الفصول", "Chapters")}</div>
          <div className="border-y border-line">
            {R.byChapter.map((c) => (
              <div key={c.chapter.id}
                className={`border-s-2 px-3 py-2.5 [&:not(:first-child)]:border-t [&:not(:first-child)]:border-t-line ${currentChapter === c.chapter.id && !searching ? "border-s-brand-700 bg-paper" : "border-s-transparent hover:bg-paper"} ${c.applicable ? "" : "opacity-50"}`}>
                <button className="w-full text-start" onClick={() => { setChapterId(c.chapter.id); setQ(""); setFilter("all"); }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold"><span className="code text-[11px] text-muted">{c.chapter.code}</span> {ct(c.chapter.title_ar, c.chapter.title_en).text}</span>
                    {c.applicable && <Pct value={c.pct} threshold={threshold} className="text-sm" />}
                  </div>
                  {c.applicable && <Bar value={c.pct} threshold={threshold} className="mt-1.5" />}
                  {c.applicable && c.unanswered > 0 && <div className="mt-1 text-[11px] text-muted">{t("المتبقي", "Remaining")} {c.unanswered}</div>}
                </button>
                {canEdit && (
                  <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-[11px] text-muted">
                    <input type="checkbox" checked={c.applicable} onChange={(e) => toggleChapter(c.chapter.id, e.target.checked)} />
                    {t("ينطبق على المنشأة", "Applies to this facility")}
                  </label>
                )}
              </div>
            ))}
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {intro}
          <ErrorBox msg={A.err} />
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <select className="input w-auto lg:hidden" value={currentChapter ?? ""} onChange={(e) => setChapterId(e.target.value)}>
              {A.chapters.map((c) => <option key={c.id} value={c.id}>{c.code} {ct(c.title_ar, c.title_en).text}</option>)}
            </select>
            <div className="seg">
              {([["all", t("الكل", "All")], ["todo", t("دون تقييم", "Unanswered")], ["gaps", t("الفجوات", "Gaps")], ...(selfAsm ? [["needs", t("يحتاج إلى مستشار", "Needs consultant")]] as const : [])] as const).map(([k, l]) => (
                <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k}>{l}</button>
              ))}
            </div>
            <input className="input max-w-xs" placeholder={t("ابحث برمز المعيار أو بكلمة", "Search by standard code or a word")} value={q} onChange={(e) => setQ(e.target.value)} />
            {searching && <span className="text-xs text-muted">{t("يشمل البحث والتصفية جميع الفصول المنطبقة", "Search and filters cover all applicable chapters")}</span>}
          </div>

          {!searching && currentChapter && A.applicable.get(currentChapter) === false && (
            <div className="card mb-4 p-4 text-sm text-muted">{t("هذا الفصل محدَّد على أنه لا ينطبق على المنشأة، ولا يدخل في احتساب النسبة.", "This chapter is marked as not applicable to the facility and is left out of the score.")}</div>
          )}

          <div className="space-y-4">
            {visibleStandards.length === 0 && <div className="card p-8 text-center text-muted">{t("لا توجد نتائج", "No results")}</div>}
            {visibleStandards.map((st) => {
              const sc = R.byStandard.get(st.id)!;
              const list = (subsByStd.get(st.id) ?? []).filter((x) => !searching || matches(x) || st.code.toLowerCase().includes(q.trim().toLowerCase()));
              const stmt = ct(st.statement_ar, st.statement_en), expl = ct(st.explanation_ar, st.explanation_en);
              return (
                <section key={st.id} className="card overflow-hidden">
                  <div dir={stmt.ltr ? "ltr" : "rtl"} className="flex items-start justify-between gap-4 border-b border-line bg-[#fbfaf7] px-5 py-4">
                    <div className="min-w-0">
                      <div className="mb-1 flex items-center gap-2">
                        <span className="code font-semibold text-brand-700">{st.code}</span>
                        {st.is_core && <span className="chip bg-bad-soft text-bad">{t("أساسي: يجب استيفاؤه كاملاً", "Core: must be fully met")}</span>}
                        {prog.min_standard_pct != null && sc.max > 0 && (sc.scoredPct ?? 0) < prog.min_standard_pct && <span className="chip bg-bad-soft text-bad">{t(`أقل من ${prog.min_standard_pct}٪`, `Below ${prog.min_standard_pct}%`)}</span>}
                      </div>
                      <p className={`${stmt.cls} text-[15px] font-semibold leading-relaxed`}>{stmt.text}</p>
                      {expl.text && (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs font-semibold text-brand-700">{t("الشرح", "Explanation")}</summary>
                          <p className={`${expl.cls} mt-2 text-sm leading-relaxed text-muted`}>{expl.text}</p>
                        </details>
                      )}
                    </div>
                    <div className="w-20 shrink-0 text-end"><Pct value={sc.pct} threshold={threshold} className="text-xl" />
                      <div className="text-[11px] text-muted">{sc.points}/{sc.max}</div></div>
                  </div>
                  <div className="divide-y divide-line">
                    {list.map((sub) => (
                      <SubRow key={sub.id} sub={sub} st={st} r={A.responses.get(sub.id)}
                        canEdit={canEdit} hasAction={A.actionSubs.has(sub.id)} client={client} selfAsm={selfAsm}
                        onScore={(v) => {
                          const cur = A.responses.get(sub.id);
                          const active = v === "na" ? cur?.is_na : !cur?.is_na && cur?.score === v;
                          if (active) clearScore(sub);
                          else save(sub, v === "na" ? { is_na: true, score: null, needs_consultant: false } : { is_na: false, score: v, needs_consultant: false });
                        }}
                        onNeeds={() => { const cur = A.responses.get(sub.id); if (cur?.needs_consultant) clearScore(sub); else save(sub, { needs_consultant: true }); }}
                        onPatch={(p) => save(sub, p)} onAction={() => addAction(sub)} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </div>

    </div>
  );
}

function SubRow({ sub, st, r, canEdit, hasAction, client, selfAsm, onScore, onNeeds, onPatch, onAction }: {
  sub: Sub; st: Standard; r?: Resp; canEdit: boolean; hasAction: boolean; client: boolean; selfAsm: boolean;
  onScore: (v: number | "na") => void; onNeeds: () => void; onPatch: (p: Partial<Resp>) => void; onAction: () => void;
}) {
  const { t, L, c: ct, en } = useLang();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(r?.note ?? "");
  const wantFocus = useRef(false);
  const isGap = r && !r.is_na && r.score != null && r.score < 2;
  void st;
  // «جزئي» أو «غير مستوفى»: تُفتح خانة التعليق مباشرة ويُوضع المؤشر فيها. الكتابة اختيارية
  function score(v: number | "na") {
    const active = v === "na" ? !!r?.is_na : !r?.is_na && r?.score === v;
    if (canEdit && !active && (v === 0 || v === 1)) { wantFocus.current = true; setOpen(true); }
    onScore(v);
  }
  const txt = ct(sub.text_ar, sub.text_en);
  const dir = txt.ltr ? "ltr" : "rtl";

  return (
    <div className="px-5 py-4">
      <div dir={dir} className="flex flex-col gap-3 xl:flex-row xl:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="code text-[13px] font-semibold text-ink">{sub.code}</span>
            {sub.evidence_methods.map((e) => <span key={e} className="chip bg-canvas text-muted">{L.EVIDENCE[e]}</span>)}
            {r?.note && <span className="chip bg-brand-50 text-brand-700">{t("تعليق", "Comment")}</span>}
            {!client && r?.needs_consultant && <span className="chip bg-accent-100 text-accent">{t("طلب العميل مستشاراً", "Client asked for a consultant")}</span>}
            {hasAction && <span className="chip bg-warn-soft text-warn">{t("ضمن خطة العمل", "In the action plan")}</span>}
          </div>
          <p className={`${txt.cls} mt-1 text-sm leading-relaxed`}>{txt.text}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          {SCORES.map((o) => {
            const active = o.v === "na" ? !!r?.is_na : !r?.is_na && r?.score === o.v;
            return (
              <button key={String(o.v)} disabled={!canEdit} onClick={() => score(o.v)}
                className={`rounded-sm border px-2.5 py-1 text-xs font-semibold transition ${active ? o.on : "border-line-strong bg-paper text-muted hover:border-brand-700 hover:text-ink"}`}>
                {o.v !== "na" && <span className="num me-1">{o.v}</span>}{en ? o.en : o.ar}
              </button>
            );
          })}
          {selfAsm && (
            <button disabled={!canEdit} onClick={onNeeds}
              className={`rounded-sm border px-2.5 py-1 text-xs font-semibold transition ${r?.needs_consultant ? "border-accent bg-accent text-white" : "border-dashed border-line-strong bg-paper text-muted hover:border-accent hover:text-accent"}`}>
              {t("يحتاج إلى مستشار", "Needs consultant")}
            </button>
          )}
        </div>
      </div>
      <div dir={dir} className="mt-2 flex flex-wrap gap-4 text-xs">
        <button className="font-semibold text-brand-700 hover:underline" onClick={() => setOpen(!open)}>{open ? t("إخفاء التفاصيل", "Hide details") : t("تعليق ووثيقة", "Comment and document")}</button>
        {canEdit && !client && isGap && !hasAction && <button className="font-semibold text-warn hover:underline" onClick={onAction}>{t("+ إضافة إلى خطة العمل", "+ Add to action plan")}</button>}
      </div>
      {open && (
        <div className="mt-3 grid gap-3 border border-line bg-canvas p-3 md:grid-cols-4">
          <div className="md:col-span-3">
            <label className="label">{t("التعليق (ما الناقص، وما الدليل الموجود)", "Comment (what is missing, and what evidence exists)")}</label>
            <textarea ref={(el) => { if (el && wantFocus.current) { wantFocus.current = false; el.focus(); } }} className="input" rows={2} value={note}
              placeholder={isGap ? (client ? t("اختياري: اذكروا ما ينقص هذا البند", "Optional: say what is missing for this item") : t("اكتب ما ينقص هذا البند. يُنقل التعليق إلى خطة العمل", "Write what is missing. The comment goes into the action plan")) : undefined} disabled={!canEdit} onChange={(e) => setNote(e.target.value)}
              onBlur={() => note !== (r?.note ?? "") && onPatch({ note: note.trim() || null })} />
          </div>
          <div>
            <label className="label">{t("حالة الوثيقة", "Document status")}</label>
            <select className="input" disabled={!canEdit} value={r?.document_status ?? ""} onChange={(e) => onPatch({ document_status: e.target.value || null })}>
              <option value="">-</option>
              {Object.entries(L.DOC_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
