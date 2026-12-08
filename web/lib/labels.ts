export const FACILITY_TYPE: Record<string, string> = {
  dental_center: "مركز أسنان",
  ambulatory_center: "مجمع طبي (أسنان + جلدية)",
};

export const SERVICE: Record<string, string> = {
  dental: "الأسنان",
  dermatology: "الجلدية والتجميل",
  laboratory: "المختبر",
  radiology: "الأشعة",
  pharmacy: "الصيدلية",
  day_procedure: "وحدة اليوم الواحد",
  dental_lab: "معمل الأسنان",
};

/** الخدمات المنطقية لكل نوع منشأة */
export const SERVICES_FOR: Record<string, string[]> = {
  dental_center: ["dental", "dental_lab"],
  ambulatory_center: ["dental", "dermatology", "laboratory", "radiology", "pharmacy", "day_procedure"],
};

export const EVIDENCE: Record<string, string> = {
  document: "وثيقة",
  observation: "ملاحظة",
  interview: "مقابلة",
  record_review: "مراجعة ملفات",
  personnel_file: "ملف موظف",
  tour: "جولة",
};

export const ASSESSMENT_TYPE: Record<string, string> = {
  baseline: "تقييم مبدئي",
  follow_up: "متابعة",
  mock_survey: "مسح تجريبي",
};

export const ASSESSMENT_STATUS: Record<string, string> = {
  draft: "مسودة",
  in_progress: "جاري",
  completed: "مكتمل",
  archived: "مؤرشف",
};

export const DOC_STATUS: Record<string, string> = {
  exists: "موجودة",
  needs_update: "تحتاج تحديث",
  missing: "غير موجودة",
};

export const ACTION_STATUS: Record<string, string> = {
  open: "مفتوح",
  in_progress: "قيد التنفيذ",
  done: "منجز",
  verified: "تم التحقق",
  cancelled: "ملغي",
};

export const PRIORITY: Record<string, string> = {
  critical: "حرج",
  high: "عالي",
  medium: "متوسط",
  low: "منخفض",
};

export const POLICY_STATUS: Record<string, string> = {
  draft: "مسودة",
  approved: "معتمدة",
  needs_review: "تحتاج مراجعة",
  retired: "ملغاة",
};

export const ROLE: Record<string, string> = {
  owner: "مدير",
  consultant: "مستشار",
  viewer: "مشاهد",
};

export const DOC_SOURCE: Record<string, string> = {
  offsite: "ترسل قبل الزيارة",
  binder1: "الملف 1",
  binder2: "الملف 2",
};

export function fmtDate(d?: string | null) {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { year: "numeric", month: "short", day: "numeric" });
}

export function daysUntil(d?: string | null) {
  if (!d) return null;
  return Math.ceil((new Date(d).getTime() - Date.now()) / 86400000);
}

export const REQUEST_KIND: Record<string, string> = {
  visit: "زيارة تقييم",
  upgrade: "الوصول للاعتماد",
  consult: "استفسار",
};

export const REQUEST_STATUS: Record<string, string> = {
  new: "جديد",
  contacted: "تم التواصل",
  scheduled: "تم تحديد موعد",
  done: "منجز",
  closed: "مغلق",
};

/** 966551234567 → 055 123 4567 */
export function fmtPhone(p?: string | null) {
  if (!p) return "-";
  const d = p.startsWith("966") ? "0" + p.slice(3) : p;
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : d;
}
