"use client";
import Link from "next/link";
import { barColor, pctColor } from "@/lib/scoring";
import { useLang } from "@/components/lang";

/** شعار المكتب: حرفان داخل إطار + الاسم بالعربي والإنجليزي */
export function Brand({ tone = "dark", size = "md" }: { tone?: "dark" | "light"; size?: "md" | "lg" }) {
  const light = tone === "light";
  const big = size === "lg";
  return (
    <div className="flex items-center gap-3">
      <svg width={big ? 44 : 32} height={big ? 44 : 32} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
        <rect x="0.75" y="0.75" width="30.5" height="30.5" fill="none" stroke="var(--color-accent-300)" strokeWidth="1.5" />
        <text x="16" y="20.5" textAnchor="middle" fontSize="12" fontWeight="600" letterSpacing="0.5"
          fill={light ? "#fff" : "var(--color-brand-700)"} style={{ fontFamily: "var(--font-latin)" }}>DS</text>
      </svg>
      <div className="leading-tight">
        <div className={`display font-bold ${big ? "text-2xl" : "text-[15px]"} ${light ? "text-white" : "text-brand-700"}`}>حلول الأسنان</div>
        <div className={`mt-0.5 font-semibold uppercase ${big ? "text-[11px] tracking-[.22em]" : "text-[9px] tracking-[.2em]"} ${light ? "text-accent-300" : "text-accent"}`}
          style={{ fontFamily: "var(--font-latin)" }}>Dental Solutions</div>
      </div>
    </div>
  );
}

function Chevron() {
  return <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className="ltr:rotate-180"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>;
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="no-print inline-flex items-center gap-1 text-[13px] font-semibold text-muted hover:text-brand-700">
      <Chevron />{label}
    </Link>
  );
}

export function PageHeader({ title, sub, actions, back, eyebrow, tabs }: {
  title: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string }; eyebrow?: React.ReactNode;
  tabs?: React.ReactNode;
}) {
  return (
    <div className={tabs ? "mb-7" : "mb-7 border-b border-line pb-5"}>
      {back && <div className="mb-3"><BackLink {...back} /></div>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
          <h1 className="text-[22px] font-bold leading-snug text-ink">{title}</h1>
          {sub && <div className="mt-1 text-[13.5px] text-muted">{sub}</div>}
        </div>
        {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
      </div>
      {tabs && <div className="mt-5">{tabs}</div>}
    </div>
  );
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 mt-9 flex items-end justify-between gap-3">
      <h2 className="text-[15px] font-bold text-ink">{children}</h2>
      {aside && <div className="text-xs text-muted">{aside}</div>}
    </div>
  );
}

export function Loading({ text }: { text?: string }) {
  const { t } = useLang();
  return <div className="py-16 text-center text-sm text-muted">{text ?? t("جاري التحميل...", "Loading...")}</div>;
}

export function ErrorBox({ msg }: { msg: string }) {
  if (!msg) return null;
  return <div className="mb-4 border-s-2 border-bad bg-bad-soft px-4 py-3 text-sm text-bad">{msg}</div>;
}

export function Notice({ tone = "ok", children }: { tone?: "ok" | "warn" | "bad" | "info"; children: React.ReactNode }) {
  const t = { ok: "border-ok bg-ok-soft text-ok", warn: "border-warn bg-warn-soft text-warn", bad: "border-bad bg-bad-soft text-bad", info: "border-info bg-info-soft text-ink" }[tone];
  return <div className={`mb-4 border-s-2 px-4 py-3 text-sm ${t}`}>{children}</div>;
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card px-6 py-14 text-center">
      <div className="display text-base font-semibold">{title}</div>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}

/** شريط ملخص: خلايا متجاورة داخل إطار واحد */
export function StatRow({ children, cols = 4 }: { children: React.ReactNode; cols?: 2 | 3 | 4 }) {
  const c = { 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-4" }[cols];
  return <div className={`card mb-8 grid grid-cols-2 ${c} [&>*]:border-line [&>*:not(:first-child)]:md:border-s max-md:[&>*:nth-child(even)]:border-s max-md:[&>*:nth-child(n+3)]:border-t`}>{children}</div>;
}

export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: string }) {
  return (
    <div className="px-5 py-4">
      <div className="eyebrow">{label}</div>
      <div className={`num mt-1.5 text-[26px] font-semibold leading-none ${tone ?? "text-ink"}`}>{value}</div>
      {hint && <div className="mt-2 truncate text-xs text-muted">{hint}</div>}
    </div>
  );
}

/** شريط النسبة مع علامة حد الاجتياز */
export function Bar({ value, threshold = 75, className = "" }: { value: number | null; threshold?: number; className?: string }) {
  const { t } = useLang();
  return (
    <div className={`relative h-1.5 w-full bg-line ${className}`}>
      <div className={`absolute inset-y-0 start-0 ${barColor(value, threshold)}`} style={{ width: `${Math.min(100, Math.max(0, value ?? 0))}%` }} />
      {threshold > 0 && <div className="absolute -inset-y-1 w-px bg-ink/50" style={{ insetInlineStart: `${threshold}%` }} title={t(`حد الاجتياز ${threshold}٪`, `Pass mark ${threshold}%`)} />}
    </div>
  );
}

export function Pct({ value, threshold = 75, className = "" }: { value: number | null; threshold?: number; className?: string }) {
  return <span className={`num font-semibold ${pctColor(value, threshold)} ${className}`}>{value == null ? "-" : `${value}%`}</span>;
}

export function Tag({ tone = "muted", children }: { tone?: "ok" | "warn" | "bad" | "info" | "muted" | "accent"; children: React.ReactNode }) {
  const t = {
    ok: "bg-ok-soft text-ok", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad",
    info: "bg-info-soft text-brand-700", muted: "bg-canvas text-muted", accent: "bg-accent-100 text-accent",
  }[tone];
  return <span className={`chip ${t}`}>{children}</span>;
}

/** القرار المتوقع. لا يُعرض «جاهزة» قبل اكتمال التقييم، لأن النسبة محسوبة على المقيَّم فقط */
export function Verdict({ pass, hasData, incomplete = false }: { pass: boolean; hasData: boolean; incomplete?: boolean }) {
  const { t } = useLang();
  const [tone, label] = !hasData ? ["muted", t("بدون تقييم", "Not assessed")] as const
    : incomplete ? ["warn", t("التقييم غير مكتمل", "Assessment incomplete")] as const
    : pass ? ["ok", t("جاهزة للاعتماد", "Ready for accreditation")] as const : ["bad", t("غير جاهزة", "Not ready")] as const;
  return (
    <Tag tone={tone}>
      <span className={`inline-block h-1.5 w-1.5 ${tone === "ok" ? "bg-ok" : tone === "bad" ? "bg-bad" : tone === "warn" ? "bg-warn" : "bg-muted"}`} />{label}
    </Tag>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const { t } = useLang();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-brand-900/40 p-4" onClick={onClose}>
      <div className="card max-h-[90vh] w-full max-w-lg overflow-auto shadow-[0_20px_50px_-20px_rgba(12,26,46,.45)]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-base font-bold">{title}</h2>
          <button onClick={onClose} className="text-muted hover:text-ink" aria-label={t("إغلاق", "Close")}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.6" /></svg>
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
