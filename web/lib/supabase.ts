"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { currentLang } from "./lang-store";

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL و NEXT_PUBLIC_SUPABASE_ANON_KEY غير مضبوطة");
  }
  client = createBrowserClient(url, key);
  return client;
}

/** رسائل Supabase الإنجليزية: [جزء من النص، عربي، إنجليزي] */
const AUTH: [string, string, string][] = [
  ["Invalid login credentials", "البريد أو كلمة المرور غير صحيحة", "Wrong email or password"],
  ["Email not confirmed", "يجب تأكيد البريد أولاً من الرسالة المرسلة إليك", "Confirm your email first from the message we sent you"],
  ["User already registered", "هذا البريد مسجل مسبقاً. سجّل الدخول", "This email is already registered. Sign in instead"],
  ["row-level security", "ليست لديك صلاحية لهذا الإجراء", "You do not have permission for this action"],
  ["Password should be", "يجب ألا تقل كلمة المرور عن 6 أحرف", "Password must be at least 6 characters"],
  ["should be different from the old password", "اختر كلمة مرور مختلفة عن السابقة", "Choose a password different from the old one"],
  ["rate limit", "طلبات كثيرة. انتظر دقيقة ثم حاول مجدداً", "Too many requests. Wait a minute and try again"],
  ["For security purposes", "طلبات كثيرة. انتظر دقيقة ثم حاول مجدداً", "Too many requests. Wait a minute and try again"],
  ["Auth session missing", "الرابط غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً", "The link is invalid or expired. Request a new one"],
];

/** رسائل قاعدة البيانات (عربية في الأصل) ومقابلها الإنجليزي */
const DB_EN: [string, string][] = [
  ["ليست لديك صلاحية على هذه المنشأة", "You do not have access to this facility"],
  ["ليست لديك صلاحية على هذا البند", "You do not have access to this item"],
  ["هذا البند مغلق من المكتب", "This item has been closed by the consultant"],
  ["الحالة غير متاحة", "That status is not available"],
  ["الوثيقة غير موجودة", "Document not found"],
  ["المنشأة غير موجودة أو ليس لك صلاحية عليها", "Facility not found, or you do not have access to it"],
  ["مكتبة المعايير لهذا النوع غير محمّلة", "The standards for this facility type are not loaded yet"],
  ["المعايير لهذا النوع غير محمّلة", "The standards for this facility type are not loaded yet"],
  ["رقم الجوال غير صحيح", "Invalid mobile number. Use the format 05xxxxxxxx"],
  ["يلزم تسجيل الدخول", "Please sign in first"],
  ["هذا الحساب من فريق المكتب", "This account belongs to the team and does not need a facility registration"],
  ["منشأتك مسجلة مسبقاً", "Your facility is already registered"],
  ["التسجيل غير متاح حالياً", "Registration is not available right now"],
  ["تأكد من الاسم واسم المنشأة", "Check your name and the facility name"],
  ["ليس لك صلاحية على هذه المنشأة", "You do not have access to this facility"],
  ["استقبال الطلبات غير متاح حالياً", "Requests are not being accepted right now"],
  ["نوع الطلب غير معروف", "Unknown request type"],
  ["اكتب اسمك", "Enter your name"],
  ["النص أطول من المسموح", "The text is longer than allowed"],
  ["البريد غير صحيح", "Invalid email address"],
  ["وصلتنا طلباتك", "We already have your requests and will contact you soon"],
  ["حاول بعد دقائق", "Please try again in a few minutes"],
  ["اسم المكتب مطلوب", "Office name is required"],
  ["إنشاء مكتب جديد غير متاح", "Creating a new office is not available"],
  ["حسابك مرتبط بمكتب مسبقاً", "Your account is already linked to an office"],
  ["هذا الإجراء للمدير فقط", "Only a manager can do this"],
  ["لا يوجد حساب بهذا البريد", "No account with this email. Ask the person to sign up on the platform first"],
];

/** رسائل قاعدة البيانات التي تُعرض للمستخدم بصياغة رسمية: [جزء من نص القاعدة، النص المعروض] */
const DB_AR: [string, string][] = [
  ["المنشأة غير موجودة أو ليس لك صلاحية عليها", "المنشأة غير موجودة أو ليست لديك صلاحية الوصول إليها"],
  ["ليس لك صلاحية على هذه المنشأة", "ليست لديك صلاحية على هذه المنشأة"],
  ["رقم الجوال غير صحيح", "رقم الجوال غير صحيح. أدخله بصيغة 05xxxxxxxx"],
  ["هذا الحساب من فريق المكتب", "هذا الحساب تابع للفريق ولا يحتاج إلى تسجيل منشأة"],
  ["هذا البند مغلق من المكتب", "أغلق المستشار هذا البند"],
  ["مكتبة المعايير لهذا النوع غير محمّلة", "المعايير لهذا النوع غير محمّلة بعد"],
  ["تأكد من الاسم واسم المنشأة", "يرجى التحقق من الاسم واسم المنشأة"],
  ["اكتب اسمك", "يرجى إدخال الاسم"],
  ["وصلتنا طلباتك", "تم استلام طلباتك وسنتواصل معك قريباً"],
  ["حاول بعد دقائق", "يرجى المحاولة بعد بضع دقائق"],
  ["لا يوجد حساب بهذا البريد", "لا يوجد حساب بهذا البريد. يجب أن يسجّل الشخص في المنصة أولاً"],
];

/** يحول خطأ Supabase/Postgres لرسالة مفهومة بلغة الواجهة */
export function errMsg(e: unknown): string {
  if (!e) return "";
  const m = (e as { message?: string }).message ?? String(e);
  const en = currentLang() === "en";
  for (const [k, ar, eng] of AUTH) if (m.includes(k)) return en ? eng : ar;
  if (en) for (const [ar, eng] of DB_EN) if (m.includes(ar)) return eng;
  if (!en) for (const [k, ar] of DB_AR) if (m.includes(k)) return ar;
  return m;
}
