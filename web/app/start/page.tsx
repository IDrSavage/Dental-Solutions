"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { errMsg, supabase } from "@/lib/supabase";
import { useLang } from "@/components/lang";

/** بعد الدخول: فريق المكتب للوحة، والعميل لمنشأته، والحساب الجديد لتسجيل المنشأة */
export default function Start() {
  const router = useRouter();
  const { t } = useLang();
  const [err, setErr] = useState("");
  useEffect(() => {
    (async () => {
      const sb = supabase();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return router.replace("/login");
      const [m, c] = await Promise.all([
        sb.from("org_members").select("org_id").eq("user_id", user.id).limit(1),
        sb.from("client_users").select("client_id").eq("user_id", user.id).limit(1),
      ]);
      if (m.error || c.error) return setErr(errMsg(m.error || c.error));
      if (m.data?.length) return router.replace("/dashboard");
      if (c.data?.length) return router.replace("/portal");
      const { data: office } = await sb.rpc("office_exists");
      router.replace(office === false ? "/setup" : "/register");
    })();
  }, [router]);
  return <div className="grid min-h-screen place-items-center text-muted">{err || t("جارٍ التحميل...", "Loading...")}</div>;
}
