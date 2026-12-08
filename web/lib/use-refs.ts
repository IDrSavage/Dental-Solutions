"use client";
// يحوّل رموز المعايير المرتبطة بوثيقة أو سياسة (مثل "LD.22" أو "MOI.1.6, MOI.5.1") إلى نصوصها من مكتبة المعايير.
// رمز المعيار الكامل يعرض المعيار وكل فروعه، ورمز الفرع يعرض الفرع وحده.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";

export type RefItem = { code: string; ar: string | null; en: string; head: boolean };
export type RefResolver = (refs: string | null | undefined) => RefItem[];
type Maps = { std: Map<string, RefItem & { id: string }>; subs: Map<string, RefItem[]>; sub: Map<string, RefItem> };

async function loadMaps(programId: string): Promise<Maps> {
  const sb = supabase();
  const m: Maps = { std: new Map(), subs: new Map(), sub: new Map() };
  const ch = await sb.from("chapters").select("id").eq("program_id", programId);
  if (!ch.data?.length) return m;
  const st = await sb.from("standards").select("id, code, statement_en, statement_ar").in("chapter_id", ch.data.map((c) => c.id)).order("sort_order").range(0, 4999);
  if (!st.data?.length) return m;
  const byId = new Map<string, string>();
  for (const s of st.data) { m.std.set(s.code, { id: s.id, code: s.code, ar: s.statement_ar, en: s.statement_en, head: true }); byId.set(s.id, s.code); }
  const su = await sb.from("substandards").select("standard_id, code, text_en, text_ar").in("standard_id", st.data.map((s) => s.id)).order("sort_order").range(0, 4999);
  for (const x of su.data ?? []) {
    const item: RefItem = { code: x.code, ar: x.text_ar, en: x.text_en, head: false };
    if (!m.sub.has(x.code)) m.sub.set(x.code, item);
    const parent = byId.get(x.standard_id)!;
    if (!m.subs.has(parent)) m.subs.set(parent, []);
    m.subs.get(parent)!.push(item);
  }
  return m;
}

export function useRefResolver(programId: string | null | undefined): RefResolver {
  const [maps, setMaps] = useState<Maps | null>(null);
  useEffect(() => {
    if (!programId) return;
    let live = true;
    loadMaps(programId).then((m) => { if (live) setMaps(m); });
    return () => { live = false; };
  }, [programId]);
  return useCallback((refs) => {
    if (!maps || !refs) return [];
    const out: RefItem[] = [];
    for (const code of refs.split(",").map((x) => x.trim()).filter(Boolean)) {
      const s = maps.std.get(code);
      if (s) { out.push(s, ...(maps.subs.get(code) ?? [])); continue; }
      const x = maps.sub.get(code);
      if (x) out.push(x);
    }
    return out;
  }, [maps]);
}
