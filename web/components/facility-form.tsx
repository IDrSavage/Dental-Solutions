"use client";
import { useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { SERVICES_FOR } from "@/lib/labels";
import { useLang } from "@/components/lang";
import { ErrorBox } from "@/components/ui";

export type FacilityValues = {
  name: string; facility_type: string; city: string; moh_license_no: string; cbahi_registration_no: string;
  target_survey_date: string; services: string[];
};

export const emptyFacility: FacilityValues = {
  name: "", facility_type: "dental_center", city: "", moh_license_no: "", cbahi_registration_no: "",
  target_survey_date: "", services: ["dental"],
};

/** نموذج المنشأة: يحفظ المنشأة وخدماتها، ويرجع المعرّف */
export function FacilityForm({ initial, orgId, clientId, facilityId, onSaved, lockType }: {
  initial: FacilityValues; orgId: string; clientId?: string; facilityId?: string;
  onSaved: (id: string) => void; lockType?: boolean;
}) {
  const { t, L } = useLang();
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  function toggle(svc: string) {
    setV({ ...v, services: v.services.includes(svc) ? v.services.filter((x) => x !== svc) : [...v.services, svc] });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const sb = supabase();
    const row = {
      name: v.name.trim(), facility_type: v.facility_type, city: v.city.trim() || null,
      moh_license_no: v.moh_license_no.trim() || null, cbahi_registration_no: v.cbahi_registration_no.trim() || null,
      target_survey_date: v.target_survey_date || null,
    };
    let id = facilityId;
    if (id) {
      const { error } = await sb.from("facilities").update(row).eq("id", id);
      if (error) { setBusy(false); return setErr(errMsg(error)); }
    } else {
      const { data, error } = await sb.from("facilities").insert({ ...row, org_id: orgId, client_id: clientId }).select("id").single();
      if (error) { setBusy(false); return setErr(errMsg(error)); }
      id = data.id;
    }
    const allowed = v.services.filter((s) => SERVICES_FOR[v.facility_type].includes(s));
    await sb.from("facility_services").delete().eq("facility_id", id!);
    if (allowed.length) {
      const { error } = await sb.from("facility_services").insert(allowed.map((service) => ({ facility_id: id, service })));
      if (error) { setBusy(false); return setErr(errMsg(error)); }
    }
    setBusy(false);
    onSaved(id!);
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <ErrorBox msg={err} />
      <div><label className="label">{t("اسم المنشأة", "Facility name")}</label>
        <input className="input" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
      <div>
        <label className="label">{t("نوع المنشأة (يحدد كتاب المعايير)", "Facility type (decides which standards book applies)")}</label>
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(L.FACILITY_TYPE).map(([k, l]) => (
            <button type="button" key={k} disabled={lockType}
              onClick={() => setV({ ...v, facility_type: k, services: k === "dental_center" ? ["dental"] : ["dental", "dermatology"] })}
              className={`rounded-sm border p-3 text-start text-sm ${v.facility_type === k ? "border-brand-700 bg-brand-50 font-semibold text-brand-700 shadow-[inset_0_0_0_1px_var(--color-brand-700)]" : "border-line-strong bg-paper"}`}>
              {l}
              <div className="mt-1 text-xs font-normal text-muted">
                {k === "dental_center" ? t("معايير مراكز الأسنان 2022", "Dental center standards 2022") : t("مجمع أسنان وجلدية: معايير المجمعات 2020", "Dental and dermatology complex: ambulatory care standards 2020")}
              </div>
            </button>
          ))}
        </div>
        {lockType && <div className="mt-1 text-xs text-muted">{t("لا يمكن تغيير نوع المنشأة بعد الإنشاء لأن التقييمات مبنية عليه.", "The facility type is fixed after creation because assessments are built on it.")}</div>}
      </div>
      <div>
        <label className="label">{t("الخدمات المقدمة (تحدد الفصول المنطبقة)", "Services provided (decide which chapters apply)")}</label>
        <div className="flex flex-wrap gap-2">
          {SERVICES_FOR[v.facility_type].map((svc) => (
            <label key={svc} className={`chip cursor-pointer border px-3 py-1.5 text-[13px] ${v.services.includes(svc) ? "border-brand-700 bg-brand-700 text-white" : "border-line-strong bg-paper text-muted"}`}>
              <input type="checkbox" className="hidden" checked={v.services.includes(svc)} onChange={() => toggle(svc)} />
              {L.SERVICE[svc]}
            </label>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label">{t("المدينة", "City")}</label>
          <input className="input" value={v.city} onChange={(e) => setV({ ...v, city: e.target.value })} /></div>
        <div><label className="label">{t("موعد زيارة سباهي المتوقع", "Expected CBAHI survey date")}</label>
          <input className="input" type="date" value={v.target_survey_date} onChange={(e) => setV({ ...v, target_survey_date: e.target.value })} /></div>
        <div><label className="label">{t("رقم ترخيص وزارة الصحة", "MOH license number")}</label>
          <input className="input en" value={v.moh_license_no} onChange={(e) => setV({ ...v, moh_license_no: e.target.value })} /></div>
        <div><label className="label">{t("رقم التسجيل في سباهي", "CBAHI registration number")}</label>
          <input className="input en" value={v.cbahi_registration_no} onChange={(e) => setV({ ...v, cbahi_registration_no: e.target.value })} /></div>
      </div>
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? "..." : t("حفظ المنشأة", "Save facility")}</button>
    </form>
  );
}
