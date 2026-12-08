import type { Lang } from "./lang-store";

type Map = Record<string, string>;

const AR = {
  FACILITY_TYPE: { dental_center: "مركز أسنان", ambulatory_center: "مجمع طبي (أسنان + جلدية)" } as Map,
  SERVICE: {
    dental: "الأسنان", dermatology: "الجلدية والتجميل", laboratory: "المختبر", radiology: "الأشعة",
    pharmacy: "الصيدلية", day_procedure: "وحدة اليوم الواحد", dental_lab: "معمل الأسنان",
  } as Map,
  EVIDENCE: {
    document: "وثيقة", observation: "ملاحظة", interview: "مقابلة", record_review: "مراجعة ملفات",
    personnel_file: "ملف موظف", tour: "جولة",
  } as Map,
  ASSESSMENT_TYPE: { baseline: "تقييم مبدئي", follow_up: "متابعة", mock_survey: "مسح تجريبي" } as Map,
  ASSESSMENT_STATUS: { draft: "مسودة", in_progress: "جارٍ", completed: "مكتمل", archived: "مؤرشف" } as Map,
  DOC_STATUS: { exists: "موجودة", needs_update: "تحتاج تحديث", missing: "غير موجودة" } as Map,
  ACTION_STATUS: { open: "مفتوح", in_progress: "قيد التنفيذ", done: "منجز", verified: "تم التحقق", cancelled: "ملغى" } as Map,
  PRIORITY: { critical: "حرج", high: "عالٍ", medium: "متوسط", low: "منخفض" } as Map,
  POLICY_STATUS: { draft: "مسودة", approved: "معتمدة", needs_review: "تحتاج مراجعة", retired: "ملغاة" } as Map,
  ROLE: { owner: "مدير", consultant: "مستشار", viewer: "مشاهد" } as Map,
  DOC_SOURCE: { offsite: "ترسل قبل الزيارة", binder1: "الملف 1", binder2: "الملف 2" } as Map,
  REQUEST_KIND: { visit: "زيارة تقييم", upgrade: "الوصول إلى الاعتماد", consult: "استفسار" } as Map,
  REQUEST_STATUS: { new: "جديد", contacted: "تم التواصل", scheduled: "تم تحديد موعد", done: "منجز", closed: "مغلق" } as Map,
};

export type Labels = typeof AR;

const EN: Labels = {
  FACILITY_TYPE: { dental_center: "Dental center", ambulatory_center: "Medical complex (dental + dermatology)" },
  SERVICE: {
    dental: "Dental", dermatology: "Dermatology and aesthetics", laboratory: "Laboratory", radiology: "Radiology",
    pharmacy: "Pharmacy", day_procedure: "Day procedure unit", dental_lab: "Dental lab",
  },
  EVIDENCE: {
    document: "Document", observation: "Observation", interview: "Interview", record_review: "Record review",
    personnel_file: "Personnel file", tour: "Tour",
  },
  ASSESSMENT_TYPE: { baseline: "Baseline assessment", follow_up: "Follow-up", mock_survey: "Mock survey" },
  ASSESSMENT_STATUS: { draft: "Draft", in_progress: "In progress", completed: "Completed", archived: "Archived" },
  DOC_STATUS: { exists: "Available", needs_update: "Needs update", missing: "Missing" },
  ACTION_STATUS: { open: "Open", in_progress: "In progress", done: "Done", verified: "Verified", cancelled: "Cancelled" },
  PRIORITY: { critical: "Critical", high: "High", medium: "Medium", low: "Low" },
  POLICY_STATUS: { draft: "Draft", approved: "Approved", needs_review: "Needs review", retired: "Retired" },
  ROLE: { owner: "Manager", consultant: "Consultant", viewer: "Viewer" },
  DOC_SOURCE: { offsite: "Sent before the visit", binder1: "Binder 1", binder2: "Binder 2" },
  REQUEST_KIND: { visit: "Assessment visit", upgrade: "Path to accreditation", consult: "Enquiry" },
  REQUEST_STATUS: { new: "New", contacted: "Contacted", scheduled: "Scheduled", done: "Done", closed: "Closed" },
};

/** التسميات الثابتة بكل لغة. تُقرأ من useLang().L */
export const LABELS: Record<Lang, Labels> = { ar: AR, en: EN };

/** الخدمات المنطقية لكل نوع منشأة */
export const SERVICES_FOR: Record<string, string[]> = {
  dental_center: ["dental", "dental_lab"],
  ambulatory_center: ["dental", "dermatology", "laboratory", "radiology", "pharmacy", "day_procedure"],
};

export function fmtDate(d: string | null | undefined, lang: Lang = "ar") {
  if (!d) return "-";
  return new Date(d).toLocaleDateString(lang === "en" ? "en-GB" : "ar-SA-u-ca-gregory-nu-latn", { year: "numeric", month: "short", day: "numeric" });
}

export function daysUntil(d?: string | null) {
  if (!d) return null;
  return Math.ceil((new Date(d).getTime() - Date.now()) / 86400000);
}

/** عدد الأيام بصيغة عربية سليمة: يوم واحد، يومين، 5 أيام، 20 يوماً، 100 يوم */
export function daysAr(n: number) {
  const a = Math.abs(n), h = a % 100;
  if (a === 1) return "يوم واحد";
  if (a === 2) return "يومين";
  if (h >= 3 && h <= 10) return `${a} أيام`;
  if (h >= 11) return `${a} يوماً`;
  return `${a} يوم`;
}

/** 966551234567 → 055 123 4567 */
export function fmtPhone(p?: string | null) {
  if (!p) return "-";
  const d = p.startsWith("966") ? "0" + p.slice(3) : p;
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : d;
}
