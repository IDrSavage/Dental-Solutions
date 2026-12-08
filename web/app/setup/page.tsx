"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { errMsg, supabase } from "@/lib/supabase";
import { LangToggle, useLang } from "@/components/lang";

/** أول تشغيل فقط: ما فيه مكتب في قاعدة البيانات، فأول حساب ينشئه ويصير مديره */
export default function Setup() {
  const router = useRouter();
  const { t, en } = useLang();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    supabase().auth.getUser().then(({ data }) => {
      if (!data.user) router.replace("/login");
      else setEmail(data.user.email ?? "");
    });
  }, [router]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const { error } = await supabase().rpc("create_organization", { p_name: name });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    router.replace("/dashboard");
  }

  return (
    <div className="grid min-h-screen place-items-center bg-canvas p-4">
      <div className="w-full max-w-lg space-y-4">
        <div className="flex justify-end"><LangToggle /></div>
        <form onSubmit={create} className="card space-y-4 p-6">
          <h1 className="text-xl font-bold">{t("أنشئ مكتبك الاستشاري", "Create your consulting office")}</h1>
          <p className="text-sm text-muted">{t("ستكون مدير المكتب، ويمكنك بعد ذلك إضافة بقية المديرين والمستشارين من صفحة الفريق.", "You become the office manager, then add the other managers and consultants from the team page.")}</p>
          <div>
            <label className="label">{t("اسم المكتب", "Office name")}</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          {err && <div className="border-s-2 border-bad bg-bad-soft px-3 py-2 text-sm text-bad">{err}</div>}
          <button className="btn btn-primary w-full" disabled={busy}>{t("إنشاء المكتب", "Create office")}</button>
        </form>
        <div className="card p-5 text-sm text-muted">
          <div className="font-semibold text-ink">{t("أو انضم إلى مكتب قائم", "Or join an existing office")}</div>
          {en
            ? <>Ask the office manager to add your email <span className="en font-semibold text-ink">{email}</span> from the team page, then refresh this page.</>
            : <>اطلب من مدير المكتب إضافة بريدك <span className="en font-semibold text-ink">{email}</span> من صفحة الفريق، ثم حدّث هذه الصفحة.</>}
          <div className="mt-3 flex gap-2">
            <button className="btn btn-ghost" onClick={() => router.replace("/start")}>{t("تحديث", "Refresh")}</button>
            <button className="btn btn-ghost" onClick={() => supabase().auth.signOut().then(() => router.replace("/"))}>{t("تسجيل الخروج", "Sign out")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
