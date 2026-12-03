import type { Metadata } from "next";
import DetalleDeAporteReportado from "@/components/moderacion/DetalleDeAporteReportado";

export const metadata: Metadata = { title: "Revisar aporte reportado" };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ aporteId: string }> }) {
  const { aporteId } = await params;
  return <DetalleDeAporteReportado zona="supervision" aporteId={aporteId} />;
}
