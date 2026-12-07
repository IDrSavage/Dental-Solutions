"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SessionProvider, useSession } from "@/components/session";
import { Brand } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { ROLE } from "@/lib/labels";

const NAV = [
  { href: "/", label: "لوحة المتابعة" },
  { href: "/clients", label: "العملاء والمنشآت" },
  { href: "/library", label: "مكتبة المعايير" },
  { href: "/team", label: "فريق المكتب" },
];

function Shell({ children }: { children: React.ReactNode }) {
  const { s } = useSession();
  const path = usePathname();
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href)) ||
    (href === "/clients" && (path.startsWith("/facilities") || path.startsWith("/assessments")));
  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print sticky top-0 z-40 bg-brand-900 text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-4 md:px-8">
          <Link href="/" className="shrink-0"><Brand tone="light" /></Link>
          <nav className="hidden h-full items-stretch gap-6 md:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href}
                className={`flex items-center border-b-2 pt-0.5 text-[13.5px] font-semibold transition-colors ${isActive(n.href) ? "border-accent-300 text-white" : "border-transparent text-white/60 hover:text-white"}`}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-4">
            <div className="hidden text-left leading-tight sm:block">
              <div className="text-[13px] font-semibold">{s.fullName}</div>
              <div className="text-[11px] text-white/55">{ROLE[s.role]} · {s.orgName}</div>
            </div>
            <button className="border border-white/25 px-3 py-1 text-xs font-semibold text-white/80 hover:border-white/60 hover:text-white"
              onClick={() => supabase().auth.signOut()}>خروج</button>
          </div>
        </div>
        <nav className="flex gap-5 overflow-x-auto border-t border-white/10 px-4 md:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}
              className={`whitespace-nowrap border-b-2 py-2.5 text-[13px] font-semibold ${isActive(n.href) ? "border-accent-300 text-white" : "border-transparent text-white/60"}`}>
              {n.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 md:px-8">{children}</main>
      <footer className="no-print border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-2 px-4 py-4 text-[11.5px] text-muted md:px-8">
          <span>حلول الأسنان للاستشارات وتطوير الأعمال</span>
          <span>أداة داخلية للمستشارين · لا تحتوي بيانات مرضى</span>
        </div>
      </footer>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <SessionProvider><Shell>{children}</Shell></SessionProvider>;
}
