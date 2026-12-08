"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { errMsg, supabase } from "@/lib/supabase";
import { Brand } from "@/components/ui";
import { LangToggle, useLang } from "@/components/lang";

/** يفتحها رابط استرجاع كلمة المرور من البريد: يحدد المستخدم كلمة جديدة */
export default function ResetPassword() {
  const router = useRouter();
  const { t } = useLang();
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    // getSession ينتظر تبديل الرمز اللي في الرابط بجلسة دخول
    supabase().auth.getSession().then(({ data }) => setState(data.session ? "ready" : "invalid"));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (password !== again) return setErr(t("الكلمتان غير متطابقتين", "The two passwords do not match"));
    setBusy(true);
    const { error } = await supabase().auth.updateUser({ password });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    router.replace("/start");
  }

  return (
    <div className="grid min-h-screen place-items-center bg-canvas p-5">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-between"><Link href="/"><Brand /></Link><LangToggle /></div>
        {state === "checking" && <div className="text-muted">{t("جارٍ التحقق من الرابط...", "Checking the link...")}</div>}
        {state === "invalid" && (
          <div className="card p-6">
            <h1 className="text-lg font-bold">{t("الرابط غير صالح", "This link is not valid")}</h1>
            <p className="mt-2 text-[14px] leading-7 text-muted">
              {t("انتهت صلاحية الرابط، أو فُتح من جهاز أو متصفح غير الذي طُلب منه. اطلب رابطاً جديداً وافتحه من المتصفح نفسه.", "The link has expired, or it was opened on a different device or browser from the one you requested it on. Request a new link and open it in the same browser.")}
            </p>
            <Link href="/login" className="btn btn-primary mt-5 w-full">{t("العودة إلى تسجيل الدخول", "Back to sign in")}</Link>
          </div>
        )}
        {state === "ready" && (
          <form onSubmit={submit} className="card space-y-4 p-6">
            <h1 className="text-lg font-bold">{t("كلمة مرور جديدة", "New password")}</h1>
            <div><label className="label">{t("كلمة المرور الجديدة", "New password")}</label>
              <input className="input en" type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            <div><label className="label">{t("تأكيد كلمة المرور", "Repeat it")}</label>
              <input className="input en" type="password" required minLength={6} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></div>
            {err && <div className="border-s-2 border-bad bg-bad-soft px-3 py-2 text-sm text-bad">{err}</div>}
            <button className="btn btn-primary h-10 w-full" disabled={busy}>{busy ? "..." : t("حفظ والدخول", "Save and sign in")}</button>
          </form>
        )}
      </div>
    </div>
  );
}
