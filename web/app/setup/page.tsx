"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { errMsg, supabase } from "@/lib/supabase";

/** أول تشغيل فقط: ما فيه مكتب في قاعدة البيانات، فأول حساب ينشئه ويصير مديره */
export default function Setup() {
  const router = useRouter();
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
        <form onSubmit={create} className="card space-y-4 p-6">
          <h1 className="text-xl font-bold">أنشئ مكتبك الاستشاري</h1>
          <p className="text-sm text-muted">تصير أنت مدير المكتب، وتضيف بعدها باقي المدراء والمستشارين من صفحة الفريق.</p>
          <div>
            <label className="label">اسم المكتب</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          {err && <div className="border-s-2 border-bad bg-bad-soft px-3 py-2 text-sm text-bad">{err}</div>}
          <button className="btn btn-primary w-full" disabled={busy}>إنشاء المكتب</button>
        </form>
        <div className="card p-5 text-sm text-muted">
          <div className="font-semibold text-ink">أو انضم لمكتب موجود</div>
          اطلب من مدير المكتب يضيف بريدك <span className="en font-semibold text-ink">{email}</span> من صفحة الفريق، ثم حدّث هذه الصفحة.
          <div className="mt-3 flex gap-2">
            <button className="btn btn-ghost" onClick={() => router.replace("/start")}>تحديث</button>
            <button className="btn btn-ghost" onClick={() => supabase().auth.signOut().then(() => router.replace("/"))}>تسجيل خروج</button>
          </div>
        </div>
      </div>
    </div>
  );
}
