"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { BackLink, Bar, ErrorBox, Loading, Pct, Verdict } from "@/components/ui";
import { useAssessment } from "@/lib/use-assessment";
import { DOC_STATUS, EVIDENCE } from "@/lib/labels";
import type { Resp, Standard, Sub } from "@/lib/scoring";

const SCORES: { v: number | "na"; label: string; on: string }[] = [
  { v: 2, label: "مستوفى", on: "bg-ok text-white border-ok" },
  { v: 1, label: "جزئي", on: "bg-warn text-white border-warn" },
  { v: 0, label: "غير مستوفى", on: "bg-bad text-white border-bad" },
  { v: "na", label: "لا ينطبق", on: "bg-muted text-white border-muted" },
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
  const client = mode === "client";
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "todo" | "gaps" | "needs">("all");
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(0);

  const currentChapter = chapterId ?? A.chapters[0]?.id ?? null;
  const subsByStd = useMemo(() => {
    const m = new Map<string, Sub[]>();
    for (const x of A.subs) { if (!m.has(x.standard_id)) m.set(x.standard_id, []); m.get(x.standard_id)!.push(x); }
    return m;
  }, [A.subs]);

  if (!A.loaded) return A.err ? <ErrorBox msg={A.err} /> : <Loading text="جاري تحميل المعايير..." />;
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
      const t = q.trim().toLowerCase();
      return x.code.toLowerCase().includes(t) || x.text_en.toLowerCase().includes(t);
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
      A.setErr("لم يتم الحفظ: " + errMsg(error));
      const back = new Map(A.responses); if (prev) back.set(sub.id, prev); else back.delete(sub.id); A.setResponses(back);
    } else if (data && !prev?.id) {
      A.setResponses((cur) => { const c = new Map(cur); const r = c.get(sub.id); if (r) c.set(sub.id, { ...r, id: data.id }); return c; });
    }
  }

  async function clearScore(sub: Sub) {
    const r = A.responses.get(sub.id);
    if (!r) return;
    if (!r.note && !r.document_status && !r.needs_consultant) {
      const m = new Map(A.responses); m.delete(sub.id); A.setResponses(m);
      const { error } = await supabase().from("assessment_responses").delete().eq("assessment_id", head.id).eq("substandard_id", sub.id);
      if (error) A.setErr(errMsg(error));
    } else save(sub, { score: null, is_na: false, needs_consultant: false });
  }

  async function toggleChapter(cid: string, on: boolean) {
    const m = new Map(A.applicable); m.set(cid, on); A.setApplicable(m);
    const { error } = await supabase().from("assessment_chapters")
      .upsert({ assessment_id: head.id, chapter_id: cid, is_applicable: on }, { onConflict: "assessment_id,chapter_id" });
    if (error) A.setErr(errMsg(error));
  }

  async function addAction(sub: Sub, st: Standard) {
    const r = A.responses.get(sub.id);
    const { error } = await supabase().from("action_items").insert({
      org_id: head.org_id, facility_id: head.facility_id, assessment_id: head.id, response_id: r?.id ?? null,
      substandard_id: sub.id, title: `استيفاء ${sub.code}`, description: r?.note ?? null,
      priority: st.is_core ? "critical" : r?.score === 0 ? "high" : "medium", created_by: userId,
    });
    if (error) return A.setErr(errMsg(error));
    A.setActionSubs(new Set([...A.actionSubs, sub.id]));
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
            <div className="display truncate font-bold">{head.title}
              {!client && <span className="text-xs font-normal text-muted"> ({prog.name_ar})</span>}
              {!client && selfAsm && <span className="chip mr-2 bg-accent-100 text-[11px] text-accent">تقييم ذاتي من العميل</span>}</div>
          </div>
          <div className="flex items-center gap-3">
            <Pct value={R.overall} threshold={threshold} className="text-3xl" />
            <Verdict pass={R.wouldPass} hasData={R.overall != null} incomplete={R.unanswered > 0} />
          </div>
          <div className="min-w-40 flex-1">
            <div className="flex justify-between text-xs text-muted"><span>تم تقييم {answered} من {R.total}{needs > 0 && ` · ${needs} يحتاج مستشار`}</span>
              <span>{saving > 0 ? "جاري الحفظ..." : "محفوظ"}</span></div>
            <Bar value={R.total ? Math.round((100 * answered) / R.total) : 0} threshold={0} className="mt-1.5" />
          </div>
          <div className="flex gap-2">
            <Link href={reportHref} className={client ? "btn btn-primary" : "btn btn-ghost"}>{client ? "شوف مستواك" : "تقرير الفجوات"}</Link>
            {canEdit && !client && (head.status === "completed"
              ? <button className="btn btn-ghost" onClick={() => setStatus("in_progress")}>إعادة فتح</button>
              : <button className="btn btn-primary" onClick={() => setStatus("completed")}>إنهاء التقييم</button>)}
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
          <div className="eyebrow mb-2 px-3">الفصول</div>
          <div className="border-y border-line">
            {R.byChapter.map((c) => (
              <div key={c.chapter.id}
                className={`border-s-2 px-3 py-2.5 [&:not(:first-child)]:border-t [&:not(:first-child)]:border-t-line ${currentChapter === c.chapter.id && !searching ? "border-s-brand-700 bg-paper" : "border-s-transparent hover:bg-paper"} ${c.applicable ? "" : "opacity-50"}`}>
                <button className="w-full text-right" onClick={() => { setChapterId(c.chapter.id); setQ(""); setFilter("all"); }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold"><span className="code text-[11px] text-muted">{c.chapter.code}</span> {c.chapter.title_ar}</span>
                    {c.applicable && <Pct value={c.pct} threshold={threshold} className="text-sm" />}
                  </div>
                  {c.applicable && <Bar value={c.pct} threshold={threshold} className="mt-1.5" />}
                  {c.applicable && c.unanswered > 0 && <div className="mt-1 text-[11px] text-muted">متبقي {c.unanswered}</div>}
                </button>
                {canEdit && (
                  <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-[11px] text-muted">
                    <input type="checkbox" checked={c.applicable} onChange={(e) => toggleChapter(c.chapter.id, e.target.checked)} />
                    ينطبق على المنشأة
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
              {A.chapters.map((c) => <option key={c.id} value={c.id}>{c.code} {c.title_ar}</option>)}
            </select>
            <div className="seg">
              {([["all", "الكل"], ["todo", "بدون تقييم"], ["gaps", "الفجوات"], ...(selfAsm ? [["needs", "يحتاج مستشار"]] as const : [])] as const).map(([k, l]) => (
                <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k}>{l}</button>
              ))}
            </div>
            <input className="input max-w-xs" placeholder="ابحث برمز المعيار أو كلمة إنجليزية" value={q} onChange={(e) => setQ(e.target.value)} />
            {searching && <span className="text-xs text-muted">البحث والفلاتر تشمل كل الفصول المنطبقة</span>}
          </div>

          {!searching && currentChapter && A.applicable.get(currentChapter) === false && (
            <div className="card mb-4 p-4 text-sm text-muted">هذا الفصل محدد إنه لا ينطبق على المنشأة، ولا يدخل في حساب النسبة.</div>
          )}

          <div className="space-y-4">
            {visibleStandards.length === 0 && <div className="card p-8 text-center text-muted">لا توجد نتائج</div>}
            {visibleStandards.map((st) => {
              const sc = R.byStandard.get(st.id)!;
              const list = (subsByStd.get(st.id) ?? []).filter((x) => !searching || matches(x) || st.code.toLowerCase().includes(q.trim().toLowerCase()));
              return (
                <section key={st.id} className="card overflow-hidden">
                  <div dir="ltr" className="flex items-start justify-between gap-4 border-b border-line bg-[#fbfaf7] px-5 py-4">
                    <div className="min-w-0">
                      <div className="mb-1 flex items-center gap-2">
                        <span className="code font-semibold text-brand-700">{st.code}</span>
                        {st.is_core && <span className="chip bg-bad-soft text-bad">أساسي: لازم كامل</span>}
                        {prog.min_standard_pct != null && sc.max > 0 && (sc.pct ?? 0) < prog.min_standard_pct && <span className="chip bg-bad-soft text-bad">تحت {prog.min_standard_pct}٪</span>}
                      </div>
                      <p className="en text-[15px] font-semibold leading-relaxed">{st.statement_en}</p>
                      {st.explanation_en && (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs font-semibold text-brand-700">الشرح (Explanation)</summary>
                          <p className="en mt-2 text-sm leading-relaxed text-muted">{st.explanation_en}</p>
                        </details>
                      )}
                    </div>
                    <div className="w-20 shrink-0 text-right"><Pct value={sc.pct} threshold={threshold} className="text-xl" />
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
                        onPatch={(p) => save(sub, p)} onAction={() => addAction(sub, st)} />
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
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(r?.note ?? "");
  const [loc, setLoc] = useState(r?.document_location ?? "");
  const isGap = r && !r.is_na && r.score != null && r.score < 2;
  void st;

  return (
    <div className="px-5 py-4">
      <div dir="ltr" className="flex flex-col gap-3 xl:flex-row xl:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="code text-[13px] font-semibold text-ink">{sub.code}</span>
            {sub.evidence_methods.map((e) => <span key={e} className="chip bg-canvas text-muted">{EVIDENCE[e]}</span>)}
            {r?.note && <span className="chip bg-brand-50 text-brand-700">ملاحظة</span>}
            {!client && r?.needs_consultant && <span className="chip bg-accent-100 text-accent">العميل طلب مستشار</span>}
            {hasAction && <span className="chip bg-warn-soft text-warn">في خطة العمل</span>}
          </div>
          <p className="en mt-1 text-sm leading-relaxed">{sub.text_en}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          {SCORES.map((o) => {
            const active = o.v === "na" ? !!r?.is_na : !r?.is_na && r?.score === o.v;
            return (
              <button key={String(o.v)} disabled={!canEdit} onClick={() => onScore(o.v)}
                className={`rounded-sm border px-2.5 py-1 text-xs font-semibold transition ${active ? o.on : "border-line-strong bg-paper text-muted hover:border-brand-700 hover:text-ink"}`}>
                {o.v !== "na" && <span className="num me-1">{o.v}</span>}{o.label}
              </button>
            );
          })}
          {selfAsm && (
            <button disabled={!canEdit} onClick={onNeeds}
              className={`rounded-sm border px-2.5 py-1 text-xs font-semibold transition ${r?.needs_consultant ? "border-accent bg-accent text-white" : "border-dashed border-line-strong bg-paper text-muted hover:border-accent hover:text-accent"}`}>
              يحتاج مستشار
            </button>
          )}
        </div>
      </div>
      <div dir="ltr" className="mt-2 flex flex-wrap gap-4 text-xs">
        <button dir="rtl" className="font-semibold text-brand-700 hover:underline" onClick={() => setOpen(!open)}>{open ? "إخفاء التفاصيل" : "ملاحظة ووثيقة"}</button>
        {canEdit && !client && isGap && !hasAction && <button dir="rtl" className="font-semibold text-warn hover:underline" onClick={onAction}>+ أضف لخطة العمل</button>}
      </div>
      {open && (
        <div className="mt-3 grid gap-3 border border-line bg-canvas p-3 md:grid-cols-3">
          <div className="md:col-span-3">
            <label className="label">الملاحظة (ما الناقص، وما الدليل الموجود)</label>
            <textarea className="input" rows={2} value={note} disabled={!canEdit} onChange={(e) => setNote(e.target.value)}
              onBlur={() => note !== (r?.note ?? "") && onPatch({ note: note.trim() || null })} />
          </div>
          <div>
            <label className="label">حالة الوثيقة</label>
            <select className="input" disabled={!canEdit} value={r?.document_status ?? ""} onChange={(e) => onPatch({ document_status: e.target.value || null })}>
              <option value="">-</option>
              {Object.entries(DOC_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="label">مكان الوثيقة</label>
            <input className="input" disabled={!canEdit} value={loc} placeholder="مثال: ملف الجودة - الرف 2 / النظام الإلكتروني"
              onChange={(e) => setLoc(e.target.value)} onBlur={() => loc !== (r?.document_location ?? "") && onPatch({ document_location: loc.trim() || null })} />
          </div>
        </div>
      )}
    </div>
  );
}
