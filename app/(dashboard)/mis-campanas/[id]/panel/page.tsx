import { redirect } from "next/navigation";

// Conserva los enlaces anteriores al panel y sus filtros de periodo.
export default async function PanelCampanaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const filtros = await searchParams;
  const consulta = new URLSearchParams();
  for (const nombre of ["periodo", "desde", "hasta"]) {
    const valor = filtros[nombre];
    if (typeof valor === "string" && valor) consulta.set(nombre, valor);
  }
  const query = consulta.toString();
  redirect(`/mis-campanas/${encodeURIComponent(id)}${query ? `?${query}` : ""}`);
}
