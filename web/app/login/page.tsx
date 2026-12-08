"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { errMsg, supabase } from "@/lib/supabase";
import { Brand } from "@/components/ui";
import { LangToggle, useLang } from "@/components/lang";

const POINTS: [string, string, string][] = [
  ["01", "تقييم ذاتي للمنشأة وفق معايير الاعتماد", "Assess your facility yourself against the accreditation standards"],
  ["02", "معرفة مستوى الجاهزية والمتبقي لبلوغ الاعتماد", "See your level and how far you have to go"],
  ["03", "متابعة مستمرة معكم حتى يوم الزيارة", "We stay with you until survey day"],
];

export default function LoginPage() {
  const router = useRouter();
  const { t, en } = useLang();
  const [mode, setMode] = useState<"in" | "up" | "forgot">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: "err" | "ok"; m: string } | null>(null);

  useEffect(() => {
    if (new URLSearchParams(location.search).get("mode") === "up") setMode("up");
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const sb = supabase();
    if (mode === "forgot") {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset` });
      setBusy(false);
      if (error) return setMsg({ t: "err", m: errMsg(error) });
      return setMsg({ t: "ok", m: t("إذا كان البريد مسجلاً لدينا فستصلك رسالة تتضمن رابطاً لتغيير كلمة المرور. افتح الرابط من الجهاز والمتصفح نفسيهما.", "If this email is registered, you will receive a message with a link to change your password. Open it on the same device and browser.") });
    }
    if (mode === "in") {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (error) return setMsg({ t: "err", m: errMsg(error) });
      router.replace("/start");
    } else {
      const { data, error } = await sb.auth.signUp({
        email, password, options: { data: { full_name: name }, emailRedirectTo: `${location.origin}/start` },
      });
      setBusy(false);
      if (error) return setMsg({ t: "err", m: errMsg(error) });
      if (data.session) router.replace("/start");
      else if (data.user && data.user.identities?.length === 0) setMsg({ t: "err", m: t("هذا البريد مسجل مسبقاً. سجّل الدخول أو استرجع كلمة المرور.", "This email is already registered. Sign in or reset your password.") });
      else setMsg({ t: "ok", m: t("تم إنشاء الحساب. افتح الرسالة المرسلة إلى بريدك لتأكيده، ثم سجّل الدخول.", "Account created. Open the message sent to your email to confirm it, then sign in.") });
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* لوحة الهوية */}
      <aside className="relative flex flex-col justify-between gap-10 overflow-hidden bg-brand-900 px-8 py-10 text-white lg:px-14 lg:py-14">
        <div className="pointer-events-none absolute inset-0 opacity-[.06]"
          style={{ backgroundImage: "linear-gradient(to left, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)", backgroundSize: "56px 56px" }} />
        <Link href="/" className="relative"><Brand tone="light" size="lg" /></Link>
        <div className="relative max-w-md">
          <div className="mb-6 h-px w-14 bg-accent-300" />
          <h1 className="hl text-[24px] font-bold lg:text-[29px]">{t("نُهيّئ منشأتكم لاعتماد سباهي، من التقييم الأول إلى يوم الزيارة", "We prepare your facility for CBAHI accreditation, from the first assessment to survey day")}</h1>
          <p className="mt-4 text-[14px] leading-7 text-white/65">
            {t("لمراكز الأسنان والمجمعات الطبية. ابدؤوا بالتقييم الذاتي لمنشأتكم، ويستكمل فريقنا العمل معكم.", "For dental centers and medical complexes. Start by assessing your facility yourself, and our team takes it from there with you.")}
          </p>
          <ol className="mt-10 hidden border-y border-white/10 text-[14px] lg:block">
            {POINTS.map(([k, ar, eng], i) => (
              <li key={k} className={`flex items-baseline gap-4 py-3.5 ${i ? "border-t border-white/10" : ""}`}>
                <span className="code w-8 shrink-0 text-[11px] text-accent-300">{k}</span>
                <span className="flex-1 text-white/80">{en ? eng : ar}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="relative hidden text-[12px] text-white/40 lg:block">{t("حلول الأسنان للاستشارات وتطوير الأعمال", "Dental Solutions for Consulting and Business Development")}</div>
      </aside>

      {/* النموذج */}
      <div className="relative flex items-center justify-center bg-canvas px-6 py-12">
        <LangToggle className="absolute end-5 top-5" />
        <div className="w-full max-w-sm">
          <div className="tabs mb-9" role="tablist">
            {(["in", "up"] as const).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m || (m === "in" && mode === "forgot")} className="tab text-[14px]"
                onClick={() => { setMode(m); setMsg(null); }}>
                {m === "in" ? t("تسجيل الدخول", "Sign in") : t("تسجيل المنشأة", "Register your facility")}
              </button>
            ))}
          </div>
          <h2 className="text-xl font-bold">{mode === "in" ? t("الدخول إلى المنصة", "Sign in to the platform") : mode === "up" ? t("حساب جديد للمنشأة", "A new account for your facility") : t("استرجاع كلمة المرور", "Reset your password")}</h2>
          <p className="mb-7 mt-1.5 text-[13px] text-muted">
            {mode === "in" ? t("أدخل بريدك الإلكتروني وكلمة المرور.", "Enter your email and password.") : mode === "up" ? t("أنشئ الحساب، ثم سجّل بيانات منشأتك وابدأ التقييم.", "Create the account, then enter your facility details and start the assessment.") : t("أدخل بريدك الإلكتروني وسنرسل إليك رابطاً لتغيير كلمة المرور.", "Enter your email and we will send you a link to change your password.")}
          </p>
          <form onSubmit={submit} className="space-y-4">
            {mode === "up" && (
              <div>
                <label className="label">{t("الاسم", "Your name")}</label>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
            )}
            <div>
              <label className="label">{t("البريد الإلكتروني", "Email")}</label>
              <input className="input en" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            </div>
            {mode !== "forgot" && (
              <div>
                <div className="flex items-baseline justify-between">
                  <label className="label">{t("كلمة المرور", "Password")}</label>
                  {mode === "in" && <button type="button" className="text-[12px] font-semibold text-brand-700 hover:underline" onClick={() => { setMode("forgot"); setMsg(null); }}>{t("نسيت كلمة المرور؟", "Forgot password?")}</button>}
                </div>
                <input className="input en" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6}
                  autoComplete={mode === "in" ? "current-password" : "new-password"} />
              </div>
            )}
            {msg && <div className={`border-s-2 px-3 py-2 text-sm ${msg.t === "err" ? "border-bad bg-bad-soft text-bad" : "border-ok bg-ok-soft text-ok"}`}>{msg.m}</div>}
            <button className="btn btn-primary h-10 w-full" disabled={busy}>{busy ? "..." : mode === "in" ? t("تسجيل الدخول", "Sign in") : mode === "up" ? t("إنشاء الحساب", "Create account") : t("إرسال رابط الاسترجاع", "Send reset link")}</button>
            {mode === "forgot" && <button type="button" className="w-full text-[13px] font-semibold text-muted hover:text-ink" onClick={() => { setMode("in"); setMsg(null); }}>{t("العودة إلى تسجيل الدخول", "Back to sign in")}</button>}
          </form>
          <p className="mt-10 border-t border-line pt-4 text-[11.5px] text-muted">{t("المنصة لا تطلب ولا تحفظ أي بيانات مرضى.", "The platform does not ask for or store any patient data.")} <Link href="/" className="text-brand-700 hover:underline">{t("الصفحة الرئيسية", "Home page")}</Link></p>
        </div>
      </div>
    </div>
  );
}
