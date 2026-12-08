"use client";
import { useParams } from "next/navigation";
import { useClient } from "@/components/client-session";
import { AssessmentWorkspace } from "@/components/assessment-workspace";
import { useLang } from "@/components/lang";

export default function SelfAssessment() {
  const { id } = useParams<{ id: string }>();
  const { c } = useClient();
  const { en } = useLang();
  return (
    <AssessmentWorkspace id={id} userId={c.userId} canEdit mode="client"
      backHref={() => "/portal"} reportHref={`/portal/result/${id}`} stickyClass="top-16"
      intro={
      <div className="mb-5 border-s-2 border-accent bg-accent-100/60 px-4 py-3 text-[13px] leading-7">
        {en
          ? <>Rate each item by how your facility stands today. If you cannot judge an item, choose <b>“Needs consultant”</b> and we will complete it. Every choice is saved right away, and you can continue any time.</>
          : <>قيّم كل بند بحسب وضع منشأتك الحالي. إذا تعذّر عليك الحكم على بند فاختر <b>«يحتاج إلى مستشار»</b> وسيستكمله فريقنا. يُحفظ كل اختيار مباشرة، ويمكنك استكمال التقييم في أي وقت.</>}
      </div>} />
  );
}
