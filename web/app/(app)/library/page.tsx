"use client";
import { useEffect, useMemo, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { ErrorBox, Loading, PageHeader } from "@/components/ui";
import { useLang } from "@/components/lang";
import type { Chapter, Program, Standard, Sub } from "@/lib/scoring";

export default function LibraryPage() {
  const { t, L, c: ct } = useLang();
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
      const st = await sb.from("standards").select("id, chapter_id, code, statement_en, statement_ar, explanation_en, explanation_ar, is_core, sort_order").in("chapter_id", ch.data.map((c) => c.id)).order("sort_order").range(0, 4999);
      if (st.error) return setErr(errMsg(st.error));
      const sb2 = await sb.from("substandards").select("id, standard_id, code, text_en, text_ar, evidence_methods, sort_order").in("standard_id", st.data.map((x) => x.id)).order("sort_order").range(0, 4999);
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
  const k = q.trim().toLowerCase();
  const shown = standards.filter((st) => k ? (st.code.toLowerCase().includes(k) || st.statement_en.toLowerCase().includes(k) || (st.statement_ar ?? "").includes(k) ||
    (subsBy.get(st.id) ?? []).some((x) => x.code.toLowerCase().includes(k) || x.text_en.toLowerCase().includes(k) || (x.text_ar ?? "").includes(k))) : st.chapter_id === cid);

  return (
    <>
      <PageHeader eyebrow={t("المرجع", "Reference")} title={t("مكتبة المعايير", "Standards library")} sub={t("للقراءة داخل المنصة فقط - نص المعايير محمي بحقوق سباهي.", "For reading inside the platform only - the standards text is CBAHI copyright.")} />
      <ErrorBox msg={err} />
      <div className="mb-4 flex flex-wrap gap-2">
        {programs.map((p) => (
          <button key={p.id} onClick={() => setPid(p.id)} className={`btn ${p.id === pid ? "btn-primary" : "btn-ghost"}`}>{ct(p.name_ar, p.name_en).text}</button>
        ))}
      </div>
      {prog && (
        <div className="card mb-4 p-4 text-sm text-muted">
          {t(`${prog.edition} - حد الاجتياز ${prog.pass_threshold_pct}٪${prog.core_must_be_full ? " - يجب استيفاء المعايير الأساسية كاملة" : ""}${prog.min_standard_pct != null ? ` - لا تقل نسبة أي معيار عن ${prog.min_standard_pct}٪` : ""} - المعايير: ${standards.length}، المعايير الفرعية: ${subs.length}`,
            `${prog.edition} - pass mark ${prog.pass_threshold_pct}%${prog.core_must_be_full ? " - core standards must be fully met" : ""}${prog.min_standard_pct != null ? ` - no standard below ${prog.min_standard_pct}%` : ""} - ${standards.length} standards, ${subs.length} sub-standards`)}
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-1">
        {chapters.map((c) => (
          <button key={c.id} onClick={() => { setCid(c.id); setQ(""); }}
            className={`rounded-sm border px-3 py-1.5 text-[13px] ${c.id === cid && !k ? "border-brand-700 bg-brand-700 font-semibold text-white" : "border-line-strong bg-paper hover:border-brand-700"}`}>
            <span className="code text-[11px] opacity-70">{c.code}</span> {ct(c.title_ar, c.title_en).text}{c.linked_service && <span className="text-[10px] text-muted"> ({L.SERVICE[c.linked_service]})</span>}
          </button>
        ))}
      </div>
      <input className="input mb-4 max-w-md" placeholder={t("البحث في جميع المعايير (رمز أو كلمة)", "Search all standards (code or a word)")} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="space-y-4">
        {shown.map((st) => {
          const stmt = ct(st.statement_ar, st.statement_en), expl = ct(st.explanation_ar, st.explanation_en);
          return (
          <div key={st.id} className="card p-5">
            <div dir={stmt.ltr ? "ltr" : "rtl"} className="flex items-center gap-2"><span className="code font-semibold text-brand-700">{st.code}</span>
              {st.is_core && <span className="chip bg-bad-soft text-bad">{t("أساسي", "Core")}</span>}</div>
            <p className={`${stmt.cls} mt-1 font-semibold`}>{stmt.text}</p>
            <ul className="mt-3 space-y-2">
              {(subsBy.get(st.id) ?? []).map((x) => {
                const txt = ct(x.text_ar, x.text_en);
                return (
                  <li key={x.id} className="border border-line bg-[#fbfaf7] p-3 text-sm">
                    <div dir={txt.ltr ? "ltr" : "rtl"} className="flex flex-wrap items-center gap-2"><span className="code font-semibold">{x.code}</span>
                      {x.evidence_methods.map((e) => <span key={e} className="chip border border-line bg-paper text-muted">{L.EVIDENCE[e]}</span>)}
                    </div>
                    <p className={`${txt.cls} mt-1`}>{txt.text}</p>
                  </li>
                );
              })}
            </ul>
            {expl.text && <details className="mt-3"><summary className="cursor-pointer text-xs font-semibold text-brand-700">{t("الشرح", "Explanation")}</summary>
              <p className={`${expl.cls} mt-2 text-sm text-muted`}>{expl.text}</p></details>}
          </div>
          );
        })}
      </div>
    </>
  );
}
