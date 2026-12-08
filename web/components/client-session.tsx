"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/components/lang";
import { errMsg, supabase } from "@/lib/supabase";

export type ClientFacility = { id: string; name: string; facility_type: string; city: string | null; org_id: string; client_shared: boolean };
export type ClientSession = {
  userId: string; email: string; fullName: string;
  clientId: string; clientName: string; phone: string | null;
  facilities: ClientFacility[];
};

const Ctx = createContext<{ c: ClientSession; reload: () => void } | null>(null);

export function useClient() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useClient outside ClientProvider");
  return v;
}

export function ClientProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { t } = useLang();
  const [c, setC] = useState<ClientSession | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const sb = supabase();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { router.replace("/login"); return; }
    const { data: rows, error } = await sb.rpc("my_client");
    if (error) { setErr(errMsg(error)); return; }
    const cl = (rows as { client_id: string; name: string; contact_name: string | null; contact_phone: string | null }[] | null)?.[0];
    if (!cl) { router.replace("/start"); return; }
    const { data: facs, error: fe } = await sb.from("facilities")
      .select("id, name, facility_type, city, org_id, client_shared").eq("client_id", cl.client_id).order("created_at");
    if (fe) { setErr(errMsg(fe)); return; }
    setC({
      userId: user.id, email: user.email ?? "", fullName: cl?.contact_name ?? user.email ?? "",
      clientId: cl.client_id, clientName: cl?.name ?? "", phone: cl?.contact_phone ?? null,
      facilities: (facs ?? []) as ClientFacility[],
    });
  }, [router]);

  useEffect(() => {
    load();
    const { data } = supabase().auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") router.replace("/"); });
    return () => data.subscription.unsubscribe();
  }, [load, router]);

  if (err) return <div className="p-10 text-bad">{err}</div>;
  if (!c) return <div className="grid min-h-screen place-items-center text-muted">{t("جارٍ التحميل...", "Loading...")}</div>;
  return <Ctx.Provider value={{ c, reload: load }}>{children}</Ctx.Provider>;
}
