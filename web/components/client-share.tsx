"use client";
import { useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { useLang } from "@/components/lang";

/** شريط في صفحات المكتب: هل خطة العمل والوثائق ظاهرة للعميل في بوابته. يغيّره المدير فقط. */
export function ClientShare({ facilityId }: { facilityId: string }) {
  const { s } = useSession();
  const { t } = useLang();
  const [on, setOn] = useState<boolean | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    supabase().from("facilities").select("client_shared").eq("id", facilityId).maybeSingle()
      .then(({ data }) => { if (live && data) setOn(!!data.client_shared); });
    return () => { live = false; };
  }, [facilityId]);

  async function toggle() {
    if (on == null) return;
    setBusy(true); setErr("");
    const { data, error } = await supabase().from("facilities").update({ client_shared: !on }).eq("id", facilityId).select("client_shared").maybeSingle();
    setBusy(false);
    if (error || !data) return setErr(errMsg(error) || t("تعذّر تغيير المشاركة", "Sharing could not be changed"));
    setOn(!!data.client_shared);
  }

  if (on == null) return null;
  return (
    <div className="no-print mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 border border-line bg-paper px-4 py-3 text-[13px]">
      <span className={`chip ${on ? "bg-ok-soft text-ok" : "bg-canvas text-muted"}`}>{on ? t("ظاهرة للعميل", "Visible to the client") : t("غير ظاهرة للعميل", "Hidden from the client")}</span>
      <span className="min-w-56 flex-1 text-muted">
        {on
          ? t("يرى العميل في بوابته خطة العمل وقائمة الوثائق، ويرفع ملفاته ويحدّد المسؤول والموعد لكل بند.", "The client sees the action plan and the document list in their portal, uploads files, and sets an owner and a due date for each item.")
          : t("خطة العمل والوثائق للمكتب فقط. عند المشاركة تظهر للعميل في بوابته ويتمكن من رفع ملفاته.", "The action plan and documents are office-only. Once shared, the client sees them in their portal and can upload files.")}
      </span>
      {s.role === "owner" && (
        <button className="btn btn-ghost h-8 px-3 text-xs" disabled={busy} onClick={toggle}>
          {on ? t("إيقاف المشاركة", "Stop sharing") : t("المشاركة مع العميل", "Share with the client")}
        </button>
      )}
      {err && <span className="w-full text-bad">{err}</span>}
    </div>
  );
}
