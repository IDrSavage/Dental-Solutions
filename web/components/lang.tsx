"use client";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { LABELS, fmtDate as fmtDateRaw, type Labels } from "@/lib/labels";
import { LANG_COOKIE, rememberLang, type Lang } from "@/lib/lang-store";

/** نص من قاعدة البيانات بلغة الواجهة، مع الرجوع للغة الثانية إذا ما توفر */
export type Content = { text: string; ltr: boolean; cls: string };

type LangCtx = {
  lang: Lang; en: boolean;
  /** نص الواجهة: عربي أو إنجليزي */
  t: (ar: string, en: string) => string;
  /** التسميات الثابتة (أنواع، حالات...) بلغة الواجهة */
  L: Labels;
  fmtDate: (d?: string | null) => string;
  /** محتوى قاعدة البيانات: يختار الحقل المناسب للغة، ويعطي الاتجاه الصحيح للنص */
  c: (ar: string | null | undefined, en: string | null | undefined) => Content;
  /** عنوان التقييم: العناوين التلقائية (المكتوبة بالعربي في قاعدة البيانات) تُعرض بلغة الواجهة */
  asmTitle: (title: string | null | undefined) => string;
  setLang: (l: Lang) => void;
};

const Ctx = createContext<LangCtx | null>(null);

export function useLang() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLang outside LangProvider");
  return v;
}

export function LangProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const router = useRouter();
  const [lang, setL] = useState<Lang>(initial);
  if (typeof window !== "undefined") rememberLang(lang);

  const setLang = useCallback((l: Lang) => {
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = l;
    document.documentElement.dir = l === "en" ? "ltr" : "rtl";
    rememberLang(l);
    setL(l);
    router.refresh();
  }, [router]);

  const value = useMemo<LangCtx>(() => {
    const en = lang === "en";
    return {
      lang, en,
      t: (a, e) => (en ? e : a),
      L: LABELS[lang],
      fmtDate: (d) => fmtDateRaw(d, lang),
      c: (a, e) => {
        const useEn = en ? !!e || !a : !a;
        const text = (useEn ? e : a) ?? "";
        return { text, ltr: useEn, cls: useEn ? "en" : "ar" };
      },
      asmTitle: (x) => !x ? "" : !en ? x : x === "التقييم الذاتي" ? "Self-assessment" : x.replace(/^تقييم (\d{4}-\d{2}-\d{2})$/, "Assessment $1"),
      setLang,
    };
  }, [lang, setLang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** زر تبديل اللغة: يظهر اسم اللغة الثانية */
export function LangToggle({ tone = "dark", className = "" }: { tone?: "dark" | "light"; className?: string }) {
  const { en, setLang } = useLang();
  const look = tone === "light"
    ? "border-white/25 text-white/80 hover:border-white/60 hover:text-white"
    : "border-line-strong text-muted hover:border-ink hover:text-ink";
  return (
    <button type="button" onClick={() => setLang(en ? "ar" : "en")} aria-label={en ? "التحويل إلى العربية" : "Switch to English"}
      className={`no-print shrink-0 border px-2.5 py-1 text-xs font-semibold transition-colors ${look} ${className}`}
      style={{ fontFamily: en ? "var(--font-arabic)" : "var(--font-latin)" }}>
      {en ? "العربية" : "English"}
    </button>
  );
}
