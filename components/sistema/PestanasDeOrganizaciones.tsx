// Pestañas de la sección Organizaciones del panel (2026-11-29): Tablero · Catálogo · Por revisar
// (PESTANAS_ORGANIZACIONES de lib/usuarios/dashboard-de-organizaciones.ts), con el número de organizaciones que
// esperan revisión junto a "Por revisar". Server Component: cuenta y se lo pasa a sistema/subtabs.

import Subtabs from "@/components/sistema/subtabs";
import { PESTANAS_ORGANIZACIONES, RUTA_POR_REVISAR } from "@/lib/usuarios/dashboard-de-organizaciones";
import { contarOrganizacionesPorRevisar } from "@/lib/usuarios/organizaciones";

export default async function PestanasDeOrganizaciones() {
  const porRevisar = await contarOrganizacionesPorRevisar().catch(() => 0);
  return (
    <Subtabs
      etiquetaAria="Secciones de organizaciones"
      pestanas={PESTANAS_ORGANIZACIONES.map((p) =>
        p.href === RUTA_POR_REVISAR ? { ...p, numero: porRevisar, textoDelNumero: "organizaciones por revisar" } : p,
      )}
      distribuidasEnMovil
    />
  );
}
