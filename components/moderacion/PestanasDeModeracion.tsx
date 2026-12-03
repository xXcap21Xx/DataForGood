// Pestañas de arriba en las dos zonas de supervisión: Tablero / Campañas / Reportes (Amonestaciones
// en /supervision). Las sanciones se abren desde un caso, sin pestaña propia para el supervisor común.
// Rutas en lib/moderacion/rutas.ts; las pestañas son components/sistema/subtabs.

import Subtabs from "@/components/sistema/subtabs";
import { pestanasDeModeracion, type ZonaDeModeracion } from "@/lib/moderacion/rutas";

export default function PestanasDeModeracion({ zona }: { zona: ZonaDeModeracion }) {
  const pestanas = pestanasDeModeracion(zona);
  // Tres caben en una fila del teléfono (Subtabs la arma con 3 columnas).
  return pestanas.length > 3 ? (
    <Subtabs pestanas={pestanas} etiquetaAria="Secciones de supervisión" distribuidasEnMovil />
  ) : (
    <Subtabs pestanas={pestanas} etiquetaAria="Secciones de supervisión" unaFilaEnMovil />
  );
}
