"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function FacilityNav({ id }: { id: string }) {
  const path = usePathname();
  const tabs = [
    { href: `/facilities/${id}`, label: "نظرة عامة" },
    { href: `/facilities/${id}/actions`, label: "خطة العمل" },
    { href: `/facilities/${id}/documents`, label: "الوثائق المطلوبة" },
    { href: `/facilities/${id}/policies`, label: "السياسات" },
  ];
  return (
    <div className="tabs no-print" role="tablist">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} role="tab" aria-selected={path === t.href} className="tab">{t.label}</Link>
      ))}
    </div>
  );
}
