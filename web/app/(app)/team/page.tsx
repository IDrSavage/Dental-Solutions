"use client";
import { useCallback, useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { ErrorBox, Loading, PageHeader, Notice } from "@/components/ui";
import { useLang } from "@/components/lang";

type Member = { user_id: string; role: string; profiles: { full_name: string; email: string | null } | null };

export default function TeamPage() {
  const { s } = useSession();
  const { t, L } = useLang();
  const [list, setList] = useState<Member[] | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("consultant");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const owner = s.role === "owner";

  const load = useCallback(async () => {
    const { data, error } = await supabase().from("org_members").select("user_id, role, profiles(full_name, email)").eq("org_id", s.orgId).order("created_at");
    if (error) return setErr(errMsg(error));
    setList(data as unknown as Member[]);
  }, [s.orgId]);
  useEffect(() => { load(); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setOk("");
    const { error } = await supabase().rpc("add_org_member", { p_org: s.orgId, p_email: email, p_role: role });
    if (error) return setErr(errMsg(error));
    setOk(t("تمت الإضافة. عيّنه بعد ذلك على المنشآت من صفحة كل منشأة.", "Added. Next, assign them to facilities from each facility page.")); setEmail(""); load();
  }

  async function changeRole(uid: string, r: string) {
    const { error } = await supabase().from("org_members").update({ role: r }).eq("org_id", s.orgId).eq("user_id", uid);
    if (error) setErr(errMsg(error)); load();
  }
  async function remove(uid: string) {
    if (!confirm(t("هل تريد إزالة العضو من المكتب؟ سيفقد الوصول إلى جميع المنشآت.", "Remove this member from the office? They lose access to all facilities."))) return;
    const { error } = await supabase().from("org_members").delete().eq("org_id", s.orgId).eq("user_id", uid);
    if (error) setErr(errMsg(error)); load();
  }

  if (!list) return err ? <ErrorBox msg={err} /> : <Loading />;
  return (
    <div>
      <PageHeader eyebrow={t("الإدارة", "Administration")} title={t("فريق المكتب", "Office team")} sub={s.orgName} />
      <ErrorBox msg={err} />
      {ok && <Notice tone="ok">{ok}</Notice>}
      <div className="card mb-6 divide-y divide-line">
        {list.map((m) => (
          <div key={m.user_id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
            <div className="flex-1"><div className="font-semibold">{m.profiles?.full_name}</div><div className="en text-xs text-muted">{m.profiles?.email}</div></div>
            {owner && m.user_id !== s.userId ? (
              <>
                <select className="input w-auto" value={m.role} onChange={(e) => changeRole(m.user_id, e.target.value)}>
                  {Object.entries(L.ROLE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
                <button className="text-xs text-bad hover:underline" onClick={() => remove(m.user_id)}>{t("إزالة", "Remove")}</button>
              </>
            ) : <span className="chip bg-info-soft text-brand-700">{L.ROLE[m.role]}</span>}
          </div>
        ))}
      </div>
      {owner && (
        <form onSubmit={add} className="card space-y-3 p-5">
          <div className="display font-bold">{t("إضافة عضو", "Add a member")}</div>
          <p className="text-xs text-muted">{t("يسجّل الشخص حساباً في المنصة أولاً بالبريد نفسه، ثم تضيفه هنا.", "The person signs up on the platform first with the same email, then you add them here.")}</p>
          <div className="flex flex-wrap gap-2">
            <input className="input en min-w-60 flex-1" type="email" required placeholder="email@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <select className="input w-auto" value={role} onChange={(e) => setRole(e.target.value)}>
              {Object.entries(L.ROLE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <button className="btn btn-primary">{t("إضافة", "Add")}</button>
          </div>
          <div className="text-xs text-muted">{t("المدير: يدير كل شيء ويطّلع على جميع المنشآت، ويمكن أن يكون للمكتب أكثر من مدير. المستشار: يقيّم المنشآت المعيَّن عليها. المشاهد: للقراءة فقط.", "Manager: runs everything and sees all facilities, and there can be more than one. Consultant: assesses the facilities assigned to them. Viewer: read only.")}</div>
        </form>
      )}
    </div>
  );
}
