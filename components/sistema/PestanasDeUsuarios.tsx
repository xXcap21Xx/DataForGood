// Pestañas de la sección Usuarios del panel (2026-11-28): Tablero · Directorio · Supervisores · Especialidades ·
// Tickets · Apelaciones · Sanciones (PESTANAS_USUARIOS de lib/usuarios/dashboard.ts), con el número de tickets y de
// apelaciones por resolver junto a sus pestañas. Por orden del PM todo lo de sanciones vive aquí, en una sola fila:
// el mismo día Sanciones fue una opción del menú lateral con Tickets y Apelaciones como sub-pestañas.
// Server Component: cuenta los pendientes y se los pasa a sistema/subtabs, con las mismas opciones de móvil.

import Subtabs from "@/components/sistema/subtabs";
import { contarApelacionesPendientes } from "@/lib/apelaciones/apelaciones";
import { contarTicketsPendientes } from "@/lib/tickets/consultas";
import { PESTANAS_USUARIOS } from "@/lib/usuarios/dashboard";

export default async function PestanasDeUsuarios({
  listaEnMovil = false,
  menuInicialMovil = false,
  volverAlMenuEnMovil = true,
}: {
  /** Solo el directorio con ?movil=menu: el menú de Usuarios del teléfono. */
  listaEnMovil?: boolean;
  menuInicialMovil?: boolean;
  volverAlMenuEnMovil?: boolean;
}) {
  const [tickets, apelaciones] = await Promise.all([
    contarTicketsPendientes().catch(() => 0),
    contarApelacionesPendientes().catch(() => 0),
  ]);
  const numeros: Record<string, { numero: number; textoDelNumero: string }> = {
    "/tickets": { numero: tickets, textoDelNumero: "tickets por resolver" },
    "/apelaciones": { numero: apelaciones, textoDelNumero: "apelaciones por resolver" },
  };
  return (
    <Subtabs
      etiquetaAria="Secciones de usuarios"
      pestanas={PESTANAS_USUARIOS.map((p) => ({ ...p, ...numeros[p.href] }))}
      listaEnMovil={listaEnMovil}
      menuInicialMovil={menuInicialMovil}
      volverAlMenuEnMovil={volverAlMenuEnMovil}
    />
  );
}
