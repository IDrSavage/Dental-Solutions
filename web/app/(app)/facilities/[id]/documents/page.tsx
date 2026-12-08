"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { Bar, Empty, ErrorBox, Loading, PageHeader } from "@/components/ui";
import { FacilityNav } from "@/components/facility-nav";
import { useLang } from "@/components/lang";
import { Explain } from "@/components/requirements";
import { useRefResolver } from "@/lib/use-refs";

type Doc = { id: string; name_en: string; name_ar: string | null; desc_en: string | null; desc_ar: string | null; source: string | null; related_refs: string | null; sort_order: number };
type State = { required_document_id: string; status: string; location: string | null };
const TONE: Record<string, string> = { exists: "bg-ok text-white border-ok", needs_update: "bg-warn text-white border-warn", missing: "bg-bad text-white border-bad" };

export default function DocumentsPage() {
  const { id } = useParams<{ id: string }>();
  const { s } = useSession();
  const { t, L, c: ct, en } = useLang();
  const [fac, setFac] = useState<{ name: string; org_id: string; facility_type: string } | null>(null);
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [state, setState] = useState<Map<string, State>>(new Map());
  const [err, setErr] = useState("");
  const [programId, setProgramId] = useState<string | null>(null);
  const resolve = useRefResolver(programId);
  const canEdit = s.role !== "viewer";

  const load = useCallback(async () => {
    const sb = supabase();
    const f = await sb.from("facilities").select("name, org_id, facility_type").eq("id", id).maybeSingle();
    if (f.error || !f.data) return setErr(errMsg(f.error) || t("المنشأة غير موجودة", "Facility not found"));
    setFac(f.data);
    const p = await sb.from("standard_programs").select("id").eq("facility_type", f.data.facility_type)
      .order("effective_date", { ascending: false }).limit(1).maybeSingle();
    setProgramId(p.data?.id ?? null);
    const [d, st] = await Promise.all([
      sb.from("required_documents").select("id, name_en, name_ar, desc_en, desc_ar, source, related_refs, sort_order").eq("program_id", p.data?.id ?? "").order("sort_order"),
      sb.from("facility_documents").select("required_document_id, status, location").eq("facility_id", id),
    ]);
    if (d.error || st.error) return setErr(errMsg(d.error || st.error));
    setDocs(d.data as Doc[]);
    setState(new Map((st.data ?? []).map((x) => [x.required_document_id, x as State])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      <PageHeader tabs={<FacilityNav id={id} />} title={fac.name} sub={t("الوثائق المطلوبة من دليل عملية الاعتماد", "Documents required by the accreditation process guide")} back={{ href: "/dashboard", label: t("لوحة المتابعة", "Dashboard") }} />
      <ErrorBox msg={err} />
      {docs.length === 0 ? (
        <Empty title={t("قائمة الوثائق لهذا النوع غير محمّلة بعد", "The document list for this facility type is not loaded yet")}>
          {t("تُضاف قائمة وثائق المجمعات بعد توفّر دليل عملية الاعتماد للمراكز والمجمعات الطبية.", "The list for medical complexes will be added once the accreditation process guide for ambulatory care centers is available.")}
        </Empty>
      ) : (
        <>
          <div className="card mb-6 p-5">
            <div className="flex items-center justify-between text-sm"><span className="font-semibold">{t("الوثائق الجاهزة", "Documents ready")}</span><span dir="ltr" className="num font-semibold">{ready} / {docs.length}</span></div>
            <Bar value={Math.round((100 * ready) / docs.length)} threshold={0} className="mt-3 h-2" />
          </div>
          {groups.map(({ g, list }) => (
            <div key={g} className="mb-6">
              <h2 className="mb-1 text-[15px] font-bold">{L.DOC_SOURCE[g]} <span className="text-sm font-normal text-muted">({list.length})</span></h2>
              {g === "offsite" && <p className="mb-2 text-xs text-muted">{t("ترسلها المنشأة عبر بوابة سباهي قبل موعد الزيارة الميدانية.", "The facility sends these through the CBAHI portal before the on-site visit.")}</p>}
              {g !== "offsite" && <p className="mb-2 text-xs text-muted">{t("تُجهَّز في ملفين لجلسة مراجعة الوثائق أثناء الزيارة.", "Prepared in two binders for the document review session during the visit.")}</p>}
              <div className="card divide-y divide-line">
                {list.map((d, i) => {
                  const st = state.get(d.id);
                  return (
                    <div key={d.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                      <div className="num w-6 pt-0.5 text-xs text-muted">{i + 1}</div>
                      <div className="min-w-56 flex-1">
                        <div className="text-sm font-semibold">{ct(d.name_ar, d.name_en).text}</div>
                        {!en && d.name_ar && <div className="en text-xs text-muted">{d.name_en}</div>}
                        <Explain ar={d.desc_ar} en={d.desc_en} refs={d.related_refs} resolve={resolve} />
                      </div>
                      <input className="input w-56 text-xs" placeholder={t("مكان الوثيقة", "Document location")} disabled={!canEdit} defaultValue={st?.location ?? ""}
                        onBlur={(e) => e.target.value !== (st?.location ?? "") && update(d, { location: e.target.value.trim() || null })} />
                      <div className="flex gap-1">
                        {Object.entries(L.DOC_STATUS).map(([k, l]) => (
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
