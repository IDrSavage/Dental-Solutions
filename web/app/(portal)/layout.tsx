"use client";
import Link from "next/link";
import { ClientProvider, useClient } from "@/components/client-session";
import { Brand } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { WHATSAPP, waLink } from "@/lib/contact";
import { LangToggle, useLang } from "@/components/lang";

function Shell({ children }: { children: React.ReactNode }) {
  const { c } = useClient();
  const { t } = useLang();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print sticky top-0 z-40 border-b border-line bg-paper">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 md:px-8">
          <Link href="/portal" className="shrink-0"><Brand /></Link>
          <div className="ms-auto flex items-center gap-4">
            {WHATSAPP && (
              <a href={waLink(t(`السلام عليكم، معكم ${c.fullName} من ${c.facilities[0]?.name ?? c.clientName}`, `Hello, this is ${c.fullName} from ${c.facilities[0]?.name ?? c.clientName}`))} target="_blank" rel="noopener noreferrer"
                className="hidden text-[13px] font-semibold text-brand-700 hover:underline sm:block">{t("التواصل عبر واتساب", "WhatsApp us")}</a>
            )}
            <div className="hidden text-end leading-tight sm:block">
              <div className="text-[13px] font-semibold">{c.fullName}</div>
              <div className="text-[11px] text-muted">{c.facilities[0]?.name ?? c.clientName}</div>
            </div>
            <LangToggle />
            <button className="border border-line-strong px-3 py-1 text-xs font-semibold text-muted hover:border-ink hover:text-ink"
              onClick={() => supabase().auth.signOut()}>{t("تسجيل الخروج", "Sign out")}</button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 md:px-8">{children}</main>
      <footer className="no-print border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-4 py-4 text-[11.5px] text-muted md:px-8">
          <span>{t("حلول الأسنان للاستشارات وتطوير الأعمال", "Dental Solutions for Consulting and Business Development")}</span>
          <span>{t("جهة استشارية مستقلة، غير تابعة للمركز السعودي لاعتماد المنشآت الصحية.", "An independent consulting firm, not affiliated with the Saudi Central Board for Accreditation of Healthcare Institutions.")}</span>
          <span>{t("المنصة لا تطلب ولا تحفظ أي بيانات مرضى", "The platform does not ask for or store any patient data")}</span>
        </div>
      </footer>
    </div>
  );
}

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return <ClientProvider><Shell>{children}</Shell></ClientProvider>;
}
