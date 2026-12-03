// Rutas de la moderación (reportes y sanciones) según la zona desde la que se modera (2026-10-13):
// el SuperUsuario en modo supervisor (/supervisar/...) o un usuario con rol de supervisor
// (/supervision/...). Sin imports de servidor: lo usan las pantallas y los componentes cliente
// de components/moderacion. Las mismas pantallas se muestran en las dos zonas.
// Desde el 2026-11-28 (a pedido del usuario: "reorganizar el sistema de sanciones") las sanciones del SuperUsuario
// ya no están en el modo supervisor: viven en Usuarios › Sanciones (/sanciones; Tickets y Apelaciones son pestañas de
// Usuarios al lado). La zona "supervisar" sigue diciendo qué sesión modera (la raíz).

export type ZonaDeModeracion = "supervisar" | "supervision";

export const ZONAS_DE_MODERACION = new Set<string>(["supervisar", "supervision"]);

/** Nombre visible del caso; los nombres de rutas y datos conservan «reportes». */
export function nombreDeReporte(zona: ZonaDeModeracion, cantidad: number): string {
  return zona === "supervision"
    ? cantidad === 1 ? "amonestación" : "amonestaciones"
    : cantidad === 1 ? "reporte" : "reportes";
}

export function rutasDeModeracion(zona: ZonaDeModeracion) {
  const base = `/${zona}`;
  return {
    /**
     * La primera pestaña, el dashboard: /supervision (2026-11-13) y /supervisar/dashboard (2026-11-26, a pedido del
     * usuario: "lo mismo que se ve en el supervisor de usuario común"; /supervisar sigue siendo la lista de campañas).
     */
    dashboard: zona === "supervision" ? base : `${base}/dashboard`,
    /** Las listas de campañas (por supervisar, supervisadas...): en /supervision su propia pestaña desde el 2026-11-13. */
    campanas: zona === "supervision" ? `${base}/campanas` : base,
    reportes: `${base}/reportes`,
    reportesResueltos: `${base}/reportes?estado=resueltos`,
    /** El SuperUsuario en /sanciones (2026-11-28; antes /supervisar/sanciones); el supervisor en /supervision/sanciones. */
    sanciones: zona === "supervisar" ? "/sanciones" : `${base}/sanciones`,
    /** Dar un aviso o banear; con `reportes` confirma los reportes de esa clave. */
    sancionar: (usuarioId: string, reportes?: string) =>
      `${zona === "supervisar" ? "" : base}/sanciones/${usuarioId}${reportes ? `?reportes=${encodeURIComponent(reportes)}` : ""}`,
    /** Ficha de una campaña: la del panel para el SuperUsuario, la pública de la app para un supervisor. */
    campana: (campanaId: string) => (zona === "supervisar" ? `/sistema/campanas/${campanaId}` : `/campanas/${campanaId}`),
    /** Ficha de supervisión de una campaña reportada, conservando el caso para sancionarlo desde ahí. */
    campanaReportada: (campanaId: string, reportes?: string) =>
      `/${zona}/${campanaId}${reportes ? `?reportes=${encodeURIComponent(reportes)}` : ""}`,
  };
}

/**
 * Pestañas de arriba: Tablero / Campañas / Reportes. Las sanciones se abren desde un caso o, para el
 * SuperUsuario, desde la sección Sanciones del panel.
 */
export function pestanasDeModeracion(zona: ZonaDeModeracion) {
  const r = rutasDeModeracion(zona);
  return [
    { href: r.dashboard, etiqueta: "Tablero" },
    { href: r.campanas, etiqueta: "Campañas" },
    { href: r.reportes, etiqueta: zona === "supervision" ? "Amonestaciones" : "Reportes" },
  ];
}
