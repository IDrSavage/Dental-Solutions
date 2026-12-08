"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { errMsg, supabase } from "@/lib/supabase";
import { useSession } from "@/components/session";
import { ErrorBox, Loading, PageHeader } from "@/components/ui";
import { FacilityNav } from "@/components/facility-nav";
import { useLang } from "@/components/lang";
import { ClientShare } from "@/components/client-share";
import { DocumentsBoard } from "@/components/documents-board";

export default function DocumentsPage() {
  const { id } = useParams<{ id: string }>();
  const { s } = useSession();
  const { t } = useLang();
  const [fac, setFac] = useState<{ name: string; org_id: string; facility_type: string } | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    supabase().from("facilities").select("name, org_id, facility_type").eq("id", id).maybeSingle().then(({ data, error }) => {
      if (!live) return;
      if (error || !data) setErr(errMsg(error) || "missing"); else setFac(data);
    });
    return () => { live = false; };
  }, [id]);

  if (!fac) return err ? <ErrorBox msg={err === "missing" ? t("المنشأة غير موجودة", "Facility not found") : err} /> : <Loading />;
  return (
    <>
      <PageHeader tabs={<FacilityNav id={id} />} title={fac.name} sub={t("الوثائق المطلوبة من دليل عملية الاعتماد", "Documents required by the accreditation process guide")} back={{ href: "/dashboard", label: t("لوحة المتابعة", "Dashboard") }} />
      <ClientShare facilityId={id} />
      <DocumentsBoard facility={{ id, org_id: fac.org_id, facility_type: fac.facility_type }} mode="staff" canEdit={s.role !== "viewer"} userId={s.userId} />
    </>
  );
}
