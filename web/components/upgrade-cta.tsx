"use client";
import { useState } from "react";
import { Modal } from "@/components/ui";
import { RequestForm } from "@/components/request-form";
import { useClient } from "@/components/client-session";
import { WHATSAPP, waLink } from "@/lib/contact";
import { fmtPhone } from "@/lib/labels";

/** دعوة العميل: عرض الوصول للاعتماد أو زيارة تقييم */
export function UpgradeCta({ facilityId, facilityName, onSent }: { facilityId: string; facilityName: string; onSent?: () => void }) {
  const { c } = useClient();
  const [kind, setKind] = useState<"upgrade" | "visit" | null>(null);
  return (
    <div className="relative overflow-hidden bg-brand-900 p-6 text-white sm:p-8">
      <div className="mb-4 h-px w-12 bg-accent-300" />
      <h2 className="text-xl font-bold leading-relaxed">تبغى نوصلك للاعتماد؟</h2>
      <p className="mt-2 max-w-xl text-[14px] leading-7 text-white/70">
        فريقنا يراجع تقييمك، ويكمل البنود اللي تحتاج مستشار، ويقدم لك خطة وعرضاً على قد الشغل المطلوب.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <button className="btn h-10 bg-accent-300 px-5 text-brand-900 hover:bg-white" onClick={() => setKind("upgrade")}>اطلب عرض الوصول للاعتماد</button>
        <button className="btn h-10 border border-white/30 px-5 text-white hover:border-white/70" onClick={() => setKind("visit")}>اطلب زيارة تقييم</button>
        {WHATSAPP && (
          <a className="btn h-10 px-3 text-white/80 hover:text-white" target="_blank" rel="noopener noreferrer"
            href={waLink(`السلام عليكم، معك ${c.fullName} من ${facilityName}، أبغى أعرف عن الوصول للاعتماد`)}>واتساب</a>
        )}
      </div>
      <Modal open={!!kind} onClose={() => setKind(null)} title={kind === "visit" ? "طلب زيارة تقييم" : "طلب عرض الوصول للاعتماد"}>
        {kind && (
          <RequestForm key={kind} defaultKind={kind} onDone={onSent}
            prefill={{ name: c.fullName, phone: c.phone ? fmtPhone(c.phone).replace(/\s/g, "") : "", facility: facilityName, facilityId }} />
        )}
      </Modal>
    </div>
  );
}
