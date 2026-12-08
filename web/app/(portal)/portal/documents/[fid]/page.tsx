"use client";
import { useParams } from "next/navigation";
import { useClient } from "@/components/client-session";
import { BackLink, ErrorBox, Notice } from "@/components/ui";
import { DocumentsBoard } from "@/components/documents-board";
import { useLang } from "@/components/lang";

/** الوثائق المطلوبة كما يراها العميل: يرفع ملفاته ويتابع مراجعة المكتب */
export default function PortalDocuments() {
  const { fid } = useParams<{ fid: string }>();
  const { c } = useClient();
  const { t } = useLang();
  const fac = c.facilities.find((f) => f.id === fid);
  if (!fac) return <ErrorBox msg={t("المنشأة غير موجودة أو ليست لديك صلاحية الوصول إليها", "Facility not found, or you do not have access to it")} />;
  return (
    <>
      <BackLink href="/portal" label={t("منشأتي", "My facility")} />
      <div className="mt-2 mb-6 border-b border-line pb-5">
        <div className="eyebrow mb-1">{fac.name}</div>
        <h1 className="text-[22px] font-bold leading-snug">{t("الوثائق المطلوبة", "Required documents")}</h1>
        <p className="mt-1 max-w-3xl text-[13.5px] leading-7 text-muted">
          {t("الوثائق التي يطلبها دليل عملية الاعتماد. ارفعوا ما يتوفر لديكم منها، وسجّلوا تاريخ اعتماد كل وثيقة وموعد مراجعتها.",
            "The documents required by the accreditation process guide. Upload what you have, and record each document's approval date and review date.")}
        </p>
      </div>
      {fac.client_shared
        ? <DocumentsBoard facility={{ id: fac.id, org_id: fac.org_id, facility_type: fac.facility_type }} mode="client" canEdit userId={c.userId} />
        : <Notice tone="info">{t("لم تُشارَك قائمة الوثائق معكم بعد. تظهر هنا بعد أن يبدأ فريقنا العمل مع منشأتكم.", "The document list has not been shared with you yet. It appears here once our team starts working with your facility.")}</Notice>}
    </>
  );
}
