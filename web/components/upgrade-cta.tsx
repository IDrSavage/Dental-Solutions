"use client";
import { useState } from "react";
import { Modal } from "@/components/ui";
import { RequestForm } from "@/components/request-form";
import { useClient } from "@/components/client-session";
import { useLang } from "@/components/lang";
import { WHATSAPP, waLink } from "@/lib/contact";
import { fmtPhone } from "@/lib/labels";

/** دعوة العميل: عرض الوصول للاعتماد أو زيارة تقييم */
export function UpgradeCta({ facilityId, facilityName, onSent }: { facilityId: string; facilityName: string; onSent?: () => void }) {
  const { c } = useClient();
  const { t } = useLang();
  const [kind, setKind] = useState<"upgrade" | "visit" | null>(null);
  return (
    <div className="relative overflow-hidden bg-brand-900 p-6 text-white sm:p-8">
      <div className="mb-4 h-px w-12 bg-accent-300" />
      <h2 className="text-xl font-bold leading-relaxed">{t("هل ترغبون في الوصول إلى الاعتماد؟", "Want us to take you to accreditation?")}</h2>
      <p className="mt-2 max-w-xl text-[14px] leading-7 text-white/70">
        {t("يراجع فريقنا تقييمكم، ويستكمل البنود التي تحتاج إلى مستشار، ثم يقدّم لكم خطة عمل وعرضاً.",
          "Our team reviews your assessment, completes the items that need a consultant, and gives you a plan and a quote.")}
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <button className="btn h-10 bg-accent-300 px-5 text-brand-900 hover:bg-white" onClick={() => setKind("upgrade")}>{t("طلب عرض الوصول إلى الاعتماد", "Request a quote")}</button>
        <button className="btn h-10 border border-white/30 px-5 text-white hover:border-white/70" onClick={() => setKind("visit")}>{t("طلب زيارة تقييم", "Request an assessment visit")}</button>
        {WHATSAPP && (
          <a className="btn h-10 px-3 text-white/80 hover:text-white" target="_blank" rel="noopener noreferrer"
            href={waLink(t(`السلام عليكم، معكم ${c.fullName} من ${facilityName}، أرغب في معرفة المزيد عن الوصول إلى الاعتماد`, `Hello, this is ${c.fullName} from ${facilityName}. I would like to know about the path to accreditation`))}>{t("واتساب", "WhatsApp")}</a>
        )}
      </div>
      <Modal open={!!kind} onClose={() => setKind(null)} title={kind === "visit" ? t("طلب زيارة تقييم", "Request an assessment visit") : t("طلب عرض الوصول إلى الاعتماد", "Request a quote for the path to accreditation")}>
        {kind && (
          <RequestForm key={kind} defaultKind={kind} onDone={onSent}
            prefill={{ name: c.fullName, phone: c.phone ? fmtPhone(c.phone).replace(/\s/g, "") : "", facility: facilityName, facilityId }} />
        )}
      </Modal>
    </div>
  );
}
