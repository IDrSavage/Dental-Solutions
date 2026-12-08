"use client";
import { useParams } from "next/navigation";
import { useSession } from "@/components/session";
import { AssessmentWorkspace } from "@/components/assessment-workspace";

export default function AssessmentPage() {
  const { id } = useParams<{ id: string }>();
  const { s } = useSession();
  return (
    <AssessmentWorkspace id={id} userId={s.userId} canEdit={s.role !== "viewer"} mode="staff"
      backHref={(f) => `/facilities/${f}`} reportHref={`/assessments/${id}/report`} stickyClass="top-[105px] md:top-16" />
  );
}
