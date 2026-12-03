// Reglas de la revisión de organizaciones (2026-11-29) que usan también las pantallas: sin imports de servidor.
// Las aplican lib/usuarios/acciones-organizaciones.ts (rechazarOrganizacion) y
// components/sistema/catalogo/OrganizacionesPorRevisar.

/** Largo del motivo al rechazar una organización: lo reciben en su aviso las personas y los creadores afectados. */
export const LARGO_MINIMO_MOTIVO_DE_RECHAZO = 10;
export const LARGO_MAXIMO_MOTIVO_DE_RECHAZO = 500;

/** Búsqueda en la web para investigar una organización (la abre el SuperUsuario, en otra pestaña). */
export function busquedaEnLaWeb(nombre: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(`"${nombre}"`)}`;
}
