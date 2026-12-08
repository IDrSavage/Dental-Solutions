import type { Metadata } from "next";
import { cookies } from "next/headers";
import { IBM_Plex_Mono, IBM_Plex_Sans, Noto_Kufi_Arabic, Noto_Sans_Arabic } from "next/font/google";
import { LangProvider } from "@/components/lang";
import { LANG_COOKIE, type Lang } from "@/lib/lang-store";
import "./globals.css";

const arabic = Noto_Sans_Arabic({ variable: "--font-arabic", subsets: ["arabic"], weight: ["400", "500", "600", "700"] });
const kufi = Noto_Kufi_Arabic({ variable: "--font-kufi", subsets: ["arabic"], weight: ["500", "600", "700"] });
const latin = IBM_Plex_Sans({ variable: "--font-latin", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const mono = IBM_Plex_Mono({ variable: "--font-mono-latin", subsets: ["latin"], weight: ["500", "600"] });

/** لغة الواجهة محفوظة في كوكي، والافتراضي عربي */
async function readLang(): Promise<Lang> {
  return (await cookies()).get(LANG_COOKIE)?.value === "en" ? "en" : "ar";
}

export async function generateMetadata(): Promise<Metadata> {
  const en = (await readLang()) === "en";
  return {
    title: en ? "Dental Solutions | حلول الأسنان" : "حلول الأسنان | Dental Solutions",
    description: en
      ? "Dental Solutions for consulting and business development: preparing dental centers and medical complexes for CBAHI accreditation"
      : "حلول الأسنان للاستشارات وتطوير الأعمال: تجهيز مراكز الأسنان والمجمعات الطبية لاعتماد سباهي",
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const lang = await readLang();
  return (
    <html lang={lang} dir={lang === "en" ? "ltr" : "rtl"} className={`${arabic.variable} ${kufi.variable} ${latin.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full"><LangProvider initial={lang}>{children}</LangProvider></body>
    </html>
  );
}
