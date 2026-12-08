"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang } from "@/components/lang";

export function FacilityNav({ id }: { id: string }) {
  const path = usePathname();
  const { t } = useLang();
  const tabs = [
    { href: `/facilities/${id}`, label: t("نظرة عامة", "Overview") },
    { href: `/facilities/${id}/actions`, label: t("خطة العمل", "Action plan") },
    { href: `/facilities/${id}/documents`, label: t("الوثائق المطلوبة", "Required documents") },
    { href: `/facilities/${id}/policies`, label: t("السياسات", "Policies") },
  ];
  return (
    <div className="tabs no-print" role="tablist">
      {tabs.map((x) => (
        <Link key={x.href} href={x.href} role="tab" aria-selected={path === x.href} className="tab">{x.label}</Link>
      ))}
    </div>
  );
}
