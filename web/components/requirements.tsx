"use client";
import { useLang } from "@/components/lang";
import type { RefResolver } from "@/lib/use-refs";

/** شرح الوثيقة أو السياسة، وتحته ما يطلبه المعيار المرتبط بها (يُفتح عند الضغط) */
export function Explain({ ar, en, refs, resolve }: { ar: string | null; en: string | null; refs: string | null; resolve: RefResolver }) {
  const { t, c: ct } = useLang();
  const desc = ar || en ? ct(ar, en) : null;
  const items = resolve(refs);
  return (
    <>
      {desc && <p className={`${desc.cls} mt-1 max-w-3xl text-[13px] leading-relaxed text-muted`}>{desc.text}</p>}
      {items.length > 0 && (
        <details className="mt-1.5 max-w-3xl text-[12.5px]">
          <summary className="cursor-pointer select-none font-semibold text-brand-700">
            {t("ما يطلبه المعيار", "What the standard requires")} <span dir="ltr" className="code font-normal text-muted">{refs}</span>
          </summary>
          <ul className="mt-2 space-y-1.5 border-s-2 border-line ps-3">
            {items.map((x, i) => {
              const v = ct(x.ar, x.en);
              return (
                <li key={x.code + i} className={x.head ? "font-semibold text-ink" : "text-muted"}>
                  <span dir="ltr" className="code text-[11px] text-brand-700">{x.code}</span> <span className={v.cls}>{v.text}</span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </>
  );
}
