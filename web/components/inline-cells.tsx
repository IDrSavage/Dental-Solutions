"use client";
import { useRef, useState } from "react";

/** خانة تعديل داخل جدول أو قائمة: تبدو نصاً عادياً حتى يمرّ عليها المؤشر */
export const CELL_BASE = "rounded-sm border border-transparent bg-transparent px-1.5 py-1 text-xs outline-none placeholder:text-muted/70 hover:border-line-strong focus:border-brand-700 focus:bg-paper";
/** الخانة بعرض العمود كاملاً */
export const CELL = `block w-full ${CELL_BASE}`;

/**
 * تاريخ داخل جدول: زر نصي ما دام فارغاً، وخانة تاريخ بعد الضغط أو عند وجود قيمة.
 * الكتابة باليد تمرّ بتواريخ ناقصة (سنة 0002 ثم 0020...)، فلا يُحفظ التاريخ إلا بعد توقف الكتابة أو مغادرة الخانة.
 */
export function DateCell({ value, label, empty, onChange, disabled = false, className = "w-36" }: {
  value: string | null; label: string; empty: string; onChange: (v: string | null) => void; disabled?: boolean; className?: string;
}) {
  const [open, setOpen] = useState(false);   // فُتحت من الزر النصي
  const [focus, setFocus] = useState(false);
  const [draft, setDraft] = useState<string | null | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = draft !== undefined ? draft : value;

  function commit(v: string | null) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setDraft(undefined);
    if (v !== value) onChange(v);
  }

  if (!shown && !open && !focus) return <button type="button" disabled={disabled} className={`${CELL_BASE} text-start text-muted/70`} onClick={() => setOpen(true)}>{empty}</button>;
  return (
    <input type="date" min="1990-01-01" max="2100-12-31" autoFocus={open} disabled={disabled} className={`${CELL_BASE} ${className}`} value={shown ?? ""} aria-label={label}
      onFocus={(e) => { setFocus(true); if (open) try { e.currentTarget.showPicker(); } catch { /* المتصفح لا يدعم فتح التقويم برمجياً */ } }}
      onChange={(e) => {
        const v = e.target.value || null;
        setDraft(v);
        if (timer.current) clearTimeout(timer.current);
        // التاريخ الناقص أثناء الكتابة لا يُحفظ. المسح يُحفظ عند مغادرة الخانة.
        timer.current = v ? setTimeout(() => commit(v), 800) : null;
      }}
      onBlur={() => { if (draft !== undefined) commit(draft); setFocus(false); setOpen(false); }} />
  );
}
