"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SessionProvider, useSession } from "@/components/session";
import { Brand } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { LangToggle, useLang } from "@/components/lang";

const NAV = [
  { href: "/dashboard", ar: "لوحة المتابعة", en: "Dashboard" },
  { href: "/clients", ar: "العملاء والمنشآت", en: "Clients and facilities" },
  { href: "/requests", ar: "الطلبات", en: "Requests" },
  { href: "/library", ar: "مكتبة المعايير", en: "Standards library" },
  { href: "/team", ar: "فريق المكتب", en: "Office team" },
];

function Shell({ children }: { children: React.ReactNode }) {
  const { s } = useSession();
  const { t, L, lang } = useLang();
  const path = usePathname();
  const [fresh, setFresh] = useState(0);
  useEffect(() => {
    supabase().from("service_requests").select("id", { count: "exact", head: true }).eq("status", "new")
      .then(({ count }) => setFresh(count ?? 0));
  }, [path]);
  const badge = (href: string) => href === "/requests" && fresh > 0 &&
    <span className="num ms-1.5 bg-accent-300 px-1.5 text-[11px] leading-[18px] text-brand-900">{fresh}</span>;
  const isActive = (href: string) => path.startsWith(href) ||
    (href === "/clients" && (path.startsWith("/facilities") || path.startsWith("/assessments")));
  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print sticky top-0 z-40 bg-brand-900 text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-4 md:px-8">
          <Link href="/dashboard" className="shrink-0"><Brand tone="light" /></Link>
          <nav className="hidden h-full items-stretch gap-6 md:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href}
                className={`flex items-center border-b-2 pt-0.5 text-[13.5px] font-semibold transition-colors ${isActive(n.href) ? "border-accent-300 text-white" : "border-transparent text-white/60 hover:text-white"}`}>
                {n[lang]}{badge(n.href)}
              </Link>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-4">
            <div className="hidden text-end leading-tight sm:block">
              <div className="text-[13px] font-semibold">{s.fullName}</div>
              <div className="text-[11px] text-white/55">{L.ROLE[s.role]} · {s.orgName}</div>
            </div>
            <LangToggle tone="light" />
            <button className="border border-white/25 px-3 py-1 text-xs font-semibold text-white/80 hover:border-white/60 hover:text-white"
              onClick={() => supabase().auth.signOut()}>{t("تسجيل الخروج", "Sign out")}</button>
          </div>
        </div>
        <nav className="flex gap-5 overflow-x-auto border-t border-white/10 px-4 md:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}
              className={`whitespace-nowrap border-b-2 py-2.5 text-[13px] font-semibold ${isActive(n.href) ? "border-accent-300 text-white" : "border-transparent text-white/60"}`}>
              {n[lang]}{badge(n.href)}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 md:px-8">{children}</main>
      <footer className="no-print border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-2 px-4 py-4 text-[11.5px] text-muted md:px-8">
          <span>{t("حلول الأسنان للاستشارات وتطوير الأعمال", "Dental Solutions for Consulting and Business Development")}</span>
          <span>{t("لوحة المكتب · لا تتضمن بيانات مرضى", "Office workspace · holds no patient data")}</span>
        </div>
      </footer>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <SessionProvider><Shell>{children}</Shell></SessionProvider>;
}
