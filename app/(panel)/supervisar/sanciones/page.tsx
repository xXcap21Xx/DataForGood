// /supervisar/sanciones: desde el 2026-11-28 las sanciones del SuperUsuario están en /sanciones (sección
// Sanciones del panel; a pedido del usuario). Se deja para que los enlaces viejos sigan funcionando.
// Server Component sin contenido: redirige conservando la consulta.

import { redirect } from "next/navigation";

export default async function SancionesDelModoSupervisorRedirige({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const consulta = new URLSearchParams();
  for (const [clave, valor] of Object.entries(await searchParams)) {
    for (const v of Array.isArray(valor) ? valor : valor === undefined ? [] : [valor]) consulta.append(clave, v);
  }
  const qs = consulta.toString();
  redirect(`/sanciones${qs ? `?${qs}` : ""}`);
}
