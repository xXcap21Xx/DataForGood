// Pantalla /sanciones del panel (2026-11-28; del 2026-10-13 a esa fecha era /supervisar/sanciones del modo supervisor,
// y /usuarios/sanciones era una copia de solo consulta): primera pestaña de la sección Sanciones (Sanciones · Tickets ·
// Apelaciones), donde el SuperUsuario toma la decisión final. Lista de sanciones con "Restaurar", lista negra,
// dispositivos bloqueados y buscador para sancionar a cualquier usuario. Acceso: sesión raíz (exigirModerador).
// Contenido y acciones en components/moderacion/PantallaDeSanciones.tsx (compartido con /supervision/sanciones).

import type { Metadata } from "next";

import PantallaDeSanciones from "@/components/moderacion/PantallaDeSanciones";
import { exigirModerador } from "@/lib/moderacion/moderador";

export const metadata: Metadata = { title: "Sanciones" };
export const dynamic = "force-dynamic";

export default async function SancionesDelPanelPage({ searchParams }: { searchParams: Promise<{ buscar?: string; q?: string; tipo?: string; vigencia?: string }> }) {
  const moderador = await exigirModerador("supervisar");
  const { buscar, q, tipo, vigencia } = await searchParams;
  return <PantallaDeSanciones zona="supervisar" moderador={moderador} buscar={typeof buscar === "string" ? buscar : ""} filtros={{ q, tipo, vigencia }} />;
}
