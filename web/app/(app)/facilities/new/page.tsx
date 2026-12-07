"use client";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "@/components/session";
import { FacilityForm, emptyFacility } from "@/components/facility-form";
import { Loading, PageHeader } from "@/components/ui";

function NewFacility() {
  const { s } = useSession();
  const router = useRouter();
  const client = useSearchParams().get("client") ?? undefined;
  if (!client) return <div className="text-muted">اختر العميل أولاً من صفحة العملاء.</div>;
  return (
    <div className="max-w-2xl">
      <PageHeader title="منشأة جديدة" back={{ href: "/clients", label: "العملاء" }} />
      <div className="card p-6">
        <FacilityForm initial={emptyFacility} orgId={s.orgId} clientId={client} onSaved={(id) => router.replace(`/facilities/${id}`)} />
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<Loading />}><NewFacility /></Suspense>;
}
