"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { Bar, Empty, ErrorBox, Loading, PageHeader } from "@/components/ui";
import { FacilityNav } from "@/components/facility-nav";
import { DOC_SOURCE, DOC_STATUS } from "@/lib/labels";

type Doc = { id: string; name_en: string; name_ar: string | null; source: string | null; related_refs: string | null; sort_order: number };
type State = { required_document_id: string; status: string; location: string | null };
const TONE: Record<string, string> = { exists: "bg-ok text-white border-ok", needs_update: "bg-warn text-white border-warn", missing: "bg-bad text-white border-bad" };

export default function DocumentsPage() {
  const { id } = useParams<{ id: string }>();
  const { s } = useSession();
  const [fac, setFac] = useState<{ name: string; org_id: string; facility_type: string } | null>(null);
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [state, setState] = useState<Map<string, State>>(new Map());
  const [err, setErr] = useState("");
  const canEdit = s.role !== "viewer";

  const load = useCallback(async () => {
    const sb = supabase();
    const f = await sb.from("facilities").select("name, org_id, facility_type").eq("id", id).maybeSingle();
    if (f.error || !f.data) return setErr(errMsg(f.error) || "المنشأة غير موجودة");
    setFac(f.data);
    const p = await sb.from("standard_programs").select("id").eq("facility_type", f.data.facility_type)
      .order("effective_date", { ascending: false }).limit(1).maybeSingle();
    const [d, st] = await Promise.all([
      sb.from("required_documents").select("id, name_en, name_ar, source, related_refs, sort_order").eq("program_id", p.data?.id ?? "").order("sort_order"),
      sb.from("facility_documents").select("required_document_id, status, location").eq("facility_id", id),
    ]);
    if (d.error || st.error) return setErr(errMsg(d.error || st.error));
    setDocs(d.data as Doc[]);
    setState(new Map((st.data ?? []).map((x) => [x.required_document_id, x as State])));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function update(doc: Doc, patch: Partial<State>) {
    if (!fac) return;
    const cur = state.get(doc.id) ?? { required_document_id: doc.id, status: "missing", location: null };
    const next = { ...cur, ...patch };
    const m = new Map(state); m.set(doc.id, next); setState(m);
    const { error } = await supabase().from("facility_documents").upsert({
      facility_id: id, org_id: fac.org_id, required_document_id: doc.id, status: next.status, location: next.location,
      updated_by: s.userId, updated_at: new Date().toISOString(),
    }, { onConflict: "facility_id,required_document_id" });
    if (error) setErr(errMsg(error));
  }

  if (!docs || !fac) return err ? <ErrorBox msg={err} /> : <Loading />;
  const ready = docs.filter((d) => state.get(d.id)?.status === "exists").length;
  const groups = ["offsite", "binder1", "binder2"].map((g) => ({ g, list: docs.filter((d) => d.source === g) })).filter((x) => x.list.length);

  return (
    <>
      <PageHeader tabs={<FacilityNav id={id} />} title={fac.name} sub="الوثائق المطلوبة من دليل عملية الاعتماد" back={{ href: "/", label: "لوحة المتابعة" }}
        actions={<button className="btn btn-ghost" onClick={() => window.print()}>طباعة</button>} />
      <ErrorBox msg={err} />
      {docs.length === 0 ? (
        <Empty title="قائمة الوثائق لهذا النوع غير محمّلة بعد">
          قائمة وثائق المجمعات تضاف بعد توفر دليل عملية الاعتماد للمراكز والمجمعات الطبية.
        </Empty>
      ) : (
        <>
          <div className="card mb-6 p-5">
            <div className="flex items-center justify-between text-sm"><span className="font-semibold">الوثائق الجاهزة</span><span dir="ltr" className="num font-semibold">{ready} / {docs.length}</span></div>
            <Bar value={Math.round((100 * ready) / docs.length)} threshold={0} className="mt-3 h-2" />
          </div>
          {groups.map(({ g, list }) => (
            <div key={g} className="mb-6">
              <h2 className="mb-1 text-[15px] font-bold">{DOC_SOURCE[g]} <span className="text-sm font-normal text-muted">({list.length})</span></h2>
              {g === "offsite" && <p className="mb-2 text-xs text-muted">ترسلها المنشأة عبر بوابة سباهي قبل موعد الزيارة الميدانية.</p>}
              {g !== "offsite" && <p className="mb-2 text-xs text-muted">تجهّز في ملفين لجلسة مراجعة الوثائق أثناء الزيارة.</p>}
              <div className="card divide-y divide-line">
                {list.map((d, i) => {
                  const st = state.get(d.id);
                  return (
                    <div key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <div className="num w-6 text-xs text-muted">{i + 1}</div>
                      <div className="min-w-56 flex-1">
                        <div className="text-sm font-semibold">{d.name_ar}</div>
                        <div className="en text-xs text-muted">{d.name_en}{d.related_refs && <span className="code ml-2 font-semibold text-brand-700"> {d.related_refs}</span>}</div>
                      </div>
                      <input className="input w-56 text-xs" placeholder="مكان الوثيقة" disabled={!canEdit} defaultValue={st?.location ?? ""}
                        onBlur={(e) => e.target.value !== (st?.location ?? "") && update(d, { location: e.target.value.trim() || null })} />
                      <div className="flex gap-1">
                        {Object.entries(DOC_STATUS).map(([k, l]) => (
                          <button key={k} disabled={!canEdit} onClick={() => update(d, { status: k })}
                            className={`rounded-sm border px-2.5 py-1 text-xs font-semibold ${(st?.status ?? "") === k ? TONE[k] : "border-line-strong bg-paper text-muted hover:text-ink"}`}>{l}</button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </>
      )}
    </>
  );
}
