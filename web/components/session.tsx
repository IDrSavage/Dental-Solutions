"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/components/lang";
import { supabase } from "@/lib/supabase";

export type Session = {
  userId: string; email: string; fullName: string;
  orgId: string; orgName: string; role: "owner" | "consultant" | "viewer";
};

const Ctx = createContext<{ s: Session; reload: () => void } | null>(null);

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession outside SessionProvider");
  return v;
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { t } = useLang();
  const [s, setS] = useState<Session | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const sb = supabase();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { router.replace("/login"); return; }
    const { data: mem, error } = await sb
      .from("org_members").select("org_id, role, organizations(name)")
      .eq("user_id", user.id).order("created_at").limit(1).maybeSingle();
    if (error) { setErr(error.message); return; }
    if (!mem) { router.replace("/start"); return; }
    const { data: prof } = await sb.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
    const org = mem.organizations as unknown as { name: string } | null;
    setS({
      userId: user.id, email: user.email ?? "", fullName: prof?.full_name ?? user.email ?? "",
      orgId: mem.org_id, orgName: org?.name ?? "", role: mem.role,
    });
  }, [router]);

  useEffect(() => {
    load();
    const { data } = supabase().auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") router.replace("/login"); });
    return () => data.subscription.unsubscribe();
  }, [load, router]);

  if (err) return <div className="p-10 text-bad">{err}</div>;
  if (!s) return <div className="grid min-h-screen place-items-center text-muted">{t("جارٍ التحميل...", "Loading...")}</div>;
  return <Ctx.Provider value={{ s, reload: load }}>{children}</Ctx.Provider>;
}
