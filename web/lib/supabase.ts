"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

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

/** يحول خطأ Supabase/Postgres لرسالة مفهومة */
export function errMsg(e: unknown): string {
  if (!e) return "";
  const m = (e as { message?: string }).message ?? String(e);
  if (m.includes("Invalid login credentials")) return "البريد أو كلمة المرور غير صحيحة";
  if (m.includes("Email not confirmed")) return "لازم تأكيد البريد أولاً من الرسالة اللي وصلتك";
  if (m.includes("User already registered")) return "هذا البريد مسجل مسبقاً، سجّل دخول";
  if (m.includes("row-level security")) return "ما عندك صلاحية لهذا الإجراء";
  if (m.includes("Password should be")) return "كلمة المرور لازم تكون 6 أحرف أو أكثر";
  return m;
}
