"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { errMsg, supabase } from "@/lib/supabase";
import { Brand } from "@/components/ui";

const PROGRAMS: [string, string, string][] = [
  ["DENTAL 2022", "المعايير الوطنية لمراكز الأسنان", "78 معياراً"],
  ["AMBULATORY", "المعايير الوطنية للمراكز والمجمعات الطبية الخارجية", "133 معياراً"],
  ["THRESHOLD", "حد الاجتياز مع اكتمال المعايير الأساسية", "75%"],
];

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: "err" | "ok"; m: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const sb = supabase();
    if (mode === "in") {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (error) return setMsg({ t: "err", m: errMsg(error) });
      router.replace("/");
    } else {
      const { data, error } = await sb.auth.signUp({
        email, password, options: { data: { full_name: name }, emailRedirectTo: `${location.origin}/` },
      });
      setBusy(false);
      if (error) return setMsg({ t: "err", m: errMsg(error) });
      if (data.session) router.replace("/");
      else setMsg({ t: "ok", m: "تم إنشاء الحساب. افتح الرسالة اللي وصلت بريدك لتأكيده ثم سجّل دخول." });
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* لوحة الهوية */}
      <aside className="relative flex flex-col justify-between gap-10 overflow-hidden bg-brand-900 px-8 py-10 text-white lg:px-14 lg:py-14">
        <div className="pointer-events-none absolute inset-0 opacity-[.06]"
          style={{ backgroundImage: "linear-gradient(to left, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)", backgroundSize: "56px 56px" }} />
        <div className="relative"><Brand tone="light" size="lg" /></div>
        <div className="relative max-w-md">
          <div className="mb-6 h-px w-14 bg-accent-300" />
          <h1 className="text-[24px] font-bold leading-[1.6] lg:text-[29px]">جاهزية اعتماد سباهي لمراكز الأسنان والمجمعات الطبية</h1>
          <p className="mt-4 text-[14px] leading-7 text-white/65">
            منصة عمل مستشاري المكتب: تقييم المنشأة بنداً بنداً، وحساب نسبة الجاهزية بمنهجية سباهي، وخطة عمل لإغلاق الفجوات قبل الزيارة.
          </p>
          <dl className="mt-10 hidden border-y border-white/10 text-[13px] lg:block">
            {PROGRAMS.map(([k, l, v], i) => (
              <div key={k} className={`flex items-baseline gap-4 py-3.5 ${i ? "border-t border-white/10" : ""}`}>
                <dt className="code w-28 shrink-0 text-[11px] text-accent-300">{k}</dt>
                <dd className="flex-1 text-white/80">{l}</dd>
                <dd className="num whitespace-nowrap text-white/50">{v}</dd>
              </div>
            ))}
          </dl>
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
                {m === "in" ? "تسجيل الدخول" : "حساب جديد"}
              </button>
            ))}
          </div>
          <h2 className="text-xl font-bold">{mode === "in" ? "الدخول إلى المنصة" : "حساب مستشار جديد"}</h2>
          <p className="mb-7 mt-1.5 text-[13px] text-muted">
            {mode === "in" ? "ادخل ببريدك وكلمة المرور." : "يُضاف المستشار لفريق المكتب من صفحة «فريق المكتب» بعد تسجيله."}
          </p>
          <form onSubmit={submit} className="space-y-4">
            {mode === "up" && (
              <div>
                <label className="label">الاسم</label>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} required placeholder="د. ..." />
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
          <p className="mt-10 border-t border-line pt-4 text-[11.5px] text-muted">المنصة للمستشارين فقط ولا تحتوي بيانات مرضى.</p>
        </div>
      </div>
    </div>
  );
}
