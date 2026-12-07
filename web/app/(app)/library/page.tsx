"use client";
import { useEffect, useMemo, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { ErrorBox, Loading, PageHeader } from "@/components/ui";
import { EVIDENCE, SERVICE } from "@/lib/labels";
import type { Chapter, Program, Standard, Sub } from "@/lib/scoring";

export default function LibraryPage() {
  const [programs, setPrograms] = useState<(Program & { facility_type: string })[]>([]);
  const [pid, setPid] = useState("");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [standards, setStandards] = useState<Standard[]>([]);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [cid, setCid] = useState("");
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase().from("standard_programs").select("id, code, name_ar, name_en, edition, pass_threshold_pct, core_must_be_full, min_standard_pct, facility_type").order("code", { ascending: false })
      .then(({ data, error }) => {
        if (error) return setErr(errMsg(error));
        setPrograms(data as (Program & { facility_type: string })[]);
        if (data?.length) setPid(data[0].id);
      });
  }, []);

  useEffect(() => {
    if (!pid) return;
    (async () => {
      const sb = supabase();
      const ch = await sb.from("chapters").select("id, code, title_ar, title_en, sort_order, linked_service").eq("program_id", pid).order("sort_order");
      if (ch.error) return setErr(errMsg(ch.error));
      const st = await sb.from("standards").select("id, chapter_id, code, statement_en, explanation_en, is_core, sort_order").in("chapter_id", ch.data.map((c) => c.id)).order("sort_order").range(0, 4999);
      if (st.error) return setErr(errMsg(st.error));
      const sb2 = await sb.from("substandards").select("id, standard_id, code, text_en, evidence_methods, sort_order").in("standard_id", st.data.map((x) => x.id)).order("sort_order").range(0, 4999);
      if (sb2.error) return setErr(errMsg(sb2.error));
      setChapters(ch.data as Chapter[]); setStandards(st.data as Standard[]); setSubs(sb2.data as Sub[]); setCid(ch.data[0]?.id ?? "");
    })();
  }, [pid]);

  const subsBy = useMemo(() => {
    const m = new Map<string, Sub[]>();
    subs.forEach((x) => { if (!m.has(x.standard_id)) m.set(x.standard_id, []); m.get(x.standard_id)!.push(x); });
    return m;
  }, [subs]);

  if (!programs.length) return err ? <ErrorBox msg={err} /> : <Loading />;
  const prog = programs.find((p) => p.id === pid);
  const t = q.trim().toLowerCase();
  const shown = standards.filter((st) => t ? (st.code.toLowerCase().includes(t) || st.statement_en.toLowerCase().includes(t) ||
    (subsBy.get(st.id) ?? []).some((x) => x.code.toLowerCase().includes(t) || x.text_en.toLowerCase().includes(t))) : st.chapter_id === cid);

  return (
    <>
      <PageHeader eyebrow="المرجع" title="مكتبة المعايير" sub={<>للقراءة داخل المنصة فقط - نص المعايير محمي بحقوق سباهي.</>} />
      <ErrorBox msg={err} />
      <div className="mb-4 flex flex-wrap gap-2">
        {programs.map((p) => (
          <button key={p.id} onClick={() => setPid(p.id)} className={`btn ${p.id === pid ? "btn-primary" : "btn-ghost"}`}>{p.name_ar}</button>
        ))}
      </div>
      {prog && (
        <div className="card mb-4 p-4 text-sm text-muted">
          {prog.edition} - النجاح من {prog.pass_threshold_pct}٪{prog.core_must_be_full ? " - المعايير الأساسية لازم كاملة" : ""}
          {prog.min_standard_pct != null ? ` - ما في معيار تحت ${prog.min_standard_pct}٪` : ""} - {standards.length} معيار، {subs.length} معيار فرعي
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-1">
        {chapters.map((c) => (
          <button key={c.id} onClick={() => { setCid(c.id); setQ(""); }}
            className={`rounded-sm border px-3 py-1.5 text-[13px] ${c.id === cid && !t ? "border-brand-700 bg-brand-700 font-semibold text-white" : "border-line-strong bg-paper hover:border-brand-700"}`}>
            <span className="code text-[11px] opacity-70">{c.code}</span> {c.title_ar}{c.linked_service && <span className="text-[10px] text-muted"> ({SERVICE[c.linked_service]})</span>}
          </button>
        ))}
      </div>
      <input className="input mb-4 max-w-md" placeholder="بحث في كل المعايير (رمز أو كلمة إنجليزية)" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="space-y-4">
        {shown.map((st) => (
          <div key={st.id} className="card p-5">
            <div dir="ltr" className="flex items-center gap-2"><span className="code font-semibold text-brand-700">{st.code}</span>
              {st.is_core && <span className="chip bg-bad-soft text-bad">أساسي</span>}</div>
            <p className="en mt-1 font-semibold">{st.statement_en}</p>
            <ul className="mt-3 space-y-2">
              {(subsBy.get(st.id) ?? []).map((x) => {
                return (
                  <li key={x.id} className="border border-line bg-[#fbfaf7] p-3 text-sm">
                    <div dir="ltr" className="flex flex-wrap items-center gap-2"><span className="code font-semibold">{x.code}</span>
                      {x.evidence_methods.map((e) => <span key={e} className="chip border border-line bg-paper text-muted">{EVIDENCE[e]}</span>)}
                    </div>
                    <p className="en mt-1">{x.text_en}</p>
                  </li>
                );
              })}
            </ul>
            {st.explanation_en && <details className="mt-3"><summary className="cursor-pointer text-xs font-semibold text-brand-700">الشرح</summary>
              <p className="en mt-2 text-sm text-muted">{st.explanation_en}</p></details>}
          </div>
        ))}
      </div>
    </>
  );
}
