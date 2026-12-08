"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { errMsg, supabase } from "@/lib/supabase";
import { Brand } from "@/components/ui";

const POINTS: [string, string][] = [
  ["01", "قيّم منشأتك بنفسك على معايير الاعتماد"],
  ["02", "اعرف مستواك وكم باقي لك"],
  ["03", "نكمل معك حتى يوم الزيارة"],
];

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("in");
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
      else setMsg({ t: "ok", m: "تم إنشاء الحساب. افتح الرسالة اللي وصلت بريدك لتأكيده ثم سجّل دخول." });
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
          <h1 className="text-[24px] font-bold leading-[1.6] lg:text-[29px]">نجهّز منشأتك لاعتماد سباهي، من أول تقييم إلى يوم الزيارة</h1>
          <p className="mt-4 text-[14px] leading-7 text-white/65">
            لمراكز الأسنان والمجمعات الطبية. ابدأ بتقييم منشأتك بنفسك، وفريقنا يكمل معك.
          </p>
          <ol className="mt-10 hidden border-y border-white/10 text-[14px] lg:block">
            {POINTS.map(([k, l], i) => (
              <li key={k} className={`flex items-baseline gap-4 py-3.5 ${i ? "border-t border-white/10" : ""}`}>
                <span className="code w-8 shrink-0 text-[11px] text-accent-300">{k}</span>
                <span className="flex-1 text-white/80">{l}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="relative hidden text-[12px] text-white/40 lg:block">حلول الأسنان للاستشارات وتطوير الأعمال</div>
      </aside>

      {/* النموذج */}
      <div className="flex items-center justify-center bg-canvas px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="tabs mb-9" role="tablist">
            {(["in", "up"] as const).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} className="tab text-[14px]"
                onClick={() => { setMode(m); setMsg(null); }}>
                {m === "in" ? "تسجيل الدخول" : "سجّل منشأتك"}
              </button>
            ))}
          </div>
          <h2 className="text-xl font-bold">{mode === "in" ? "الدخول إلى المنصة" : "حساب جديد لمنشأتك"}</h2>
          <p className="mb-7 mt-1.5 text-[13px] text-muted">
            {mode === "in" ? "ادخل ببريدك وكلمة المرور." : "أنشئ الحساب، وبعدها تسجّل بيانات منشأتك وتبدأ التقييم."}
          </p>
          <form onSubmit={submit} className="space-y-4">
            {mode === "up" && (
              <div>
                <label className="label">اسمك</label>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
            )}
            <div>
              <label className="label">البريد الإلكتروني</label>
              <input className="input en" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            </div>
            <div>
              <label className="label">كلمة المرور</label>
              <input className="input en" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6}
                autoComplete={mode === "in" ? "current-password" : "new-password"} />
            </div>
            {msg && <div className={`border-s-2 px-3 py-2 text-sm ${msg.t === "err" ? "border-bad bg-bad-soft text-bad" : "border-ok bg-ok-soft text-ok"}`}>{msg.m}</div>}
            <button className="btn btn-primary h-10 w-full" disabled={busy}>{busy ? "..." : mode === "in" ? "دخول" : "إنشاء الحساب"}</button>
          </form>
          <p className="mt-10 border-t border-line pt-4 text-[11.5px] text-muted">المنصة لا تطلب ولا تحفظ أي بيانات مرضى. <Link href="/" className="text-brand-700 hover:underline">الصفحة الرئيسية</Link></p>
        </div>
      </div>
    </div>
  );
}
