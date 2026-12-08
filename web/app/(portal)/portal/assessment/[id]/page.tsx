"use client";
import { useParams } from "next/navigation";
import { useClient } from "@/components/client-session";
import { AssessmentWorkspace } from "@/components/assessment-workspace";

export default function SelfAssessment() {
  const { id } = useParams<{ id: string }>();
  const { c } = useClient();
  return (
    <AssessmentWorkspace id={id} userId={c.userId} canEdit mode="client"
      backHref={() => "/portal"} reportHref={`/portal/result/${id}`} stickyClass="top-16"
      intro={
      <div className="mb-5 border-s-2 border-accent bg-accent-100/60 px-4 py-3 text-[13px] leading-7">
        قيّم كل بند حسب وضع منشأتك الحالي. إذا ما تقدر تحكم على بند، اختر <b>«يحتاج مستشار»</b> ونكمله نحن.
        كل اختيار ينحفظ مباشرة، وتقدر تكمل وقت ما تبغى.
      </div>} />
  );
}
