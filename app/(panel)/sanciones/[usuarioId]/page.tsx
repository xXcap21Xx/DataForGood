// Pantalla /sanciones/[usuarioId] (2026-11-28; antes /supervisar/sanciones/[usuarioId]): dar un aviso o banear a una
// persona; con ?reportes=<clave> confirma los reportes de esa campaña o aporte (se llega desde Reportes del modo
// supervisor). Acceso: sesión raíz (exigirModerador).
// Contenido y acción en components/moderacion/PantallaDeSancionar.tsx (compartido con la otra zona).

import type { Metadata } from "next";

import PantallaDeSancionar, { tituloDeSancionar } from "@/components/moderacion/PantallaDeSancionar";
import { exigirModerador } from "@/lib/moderacion/moderador";
import { exigirSesionRoot } from "@/lib/supervision/root";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ usuarioId: string }> }): Promise<Metadata> {
  await exigirSesionRoot();
  const { usuarioId } = await params;
  return { title: await tituloDeSancionar(usuarioId) };
}

export default async function SancionarPage({
  params,
  searchParams,
}: {
  params: Promise<{ usuarioId: string }>;
  searchParams: Promise<{ reportes?: string }>;
}) {
  await exigirSesionRoot();
  const moderador = await exigirModerador("supervisar");
  const { usuarioId } = await params;
  const { reportes } = await searchParams;
  return <PantallaDeSancionar zona="supervisar" moderador={moderador} usuarioId={usuarioId} reportes={reportes} />;
}
