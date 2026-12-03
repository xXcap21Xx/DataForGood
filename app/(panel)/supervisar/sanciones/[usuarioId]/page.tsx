// /supervisar/sanciones/[usuarioId]: desde el 2026-11-28 es /sanciones/[usuarioId] (a pedido del usuario). Se deja
// para que los enlaces viejos (p. ej. desde un reporte) sigan funcionando, con su ?reportes=.
// Server Component sin contenido: redirige conservando la consulta.

import { redirect } from "next/navigation";

export default async function SancionarDelModoSupervisorRedirige({
  params,
  searchParams,
}: {
  params: Promise<{ usuarioId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { usuarioId } = await params;
  const consulta = new URLSearchParams();
  for (const [clave, valor] of Object.entries(await searchParams)) {
    for (const v of Array.isArray(valor) ? valor : valor === undefined ? [] : [valor]) consulta.append(clave, v);
  }
  const qs = consulta.toString();
  redirect(`/sanciones/${encodeURIComponent(usuarioId)}${qs ? `?${qs}` : ""}`);
}
