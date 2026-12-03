import type { Pestana } from "@/components/sistema/subtabs";

/*
 * Constantes, tipos y formato de la sección Campañas del panel del
 * SuperUsuario. Sin imports de servidor: lo usan también componentes
 * cliente (filtros.tsx). Las consultas están en ./sistema.ts.
 */

export const PESTANAS_CAMPANAS: Pestana[] = [
  { href: "/sistema/campanas/dashboard", etiqueta: "Tablero" },
  { href: "/sistema/campanas", etiqueta: "Listado" },
];

export const POR_PAGINA = 20;

/* ── modelo ─────────────────────────────────────────────────────────────── */

export type EstadoDeCampana =
  | "activa"
  | "aceptada"
  | "pausada"
  | "en_revision"
  | "borrador"
  | "rechazada"
  | "finalizada";

export type TipoDeDato = "foto" | "video" | "audio" | "documento" | "texto";

type TonoDeEtiqueta = "default" | "ok" | "warn" | "danger";

export const ETIQUETA_DE_CAMPANA: Record<EstadoDeCampana, { texto: string; tono: TonoDeEtiqueta }> = {
  activa: { texto: "Activa", tono: "ok" },
  // Aceptada por la supervisión: espera a que el creador la active o, ya programada, a su fecha de inicio
  // (2026-10-31; antes decía "Programada", porque solo la había con inicio futuro).
  aceptada: { texto: "Aceptada", tono: "ok" },
  pausada: { texto: "Pausada", tono: "warn" },
  en_revision: { texto: "En revisión", tono: "warn" },
  borrador: { texto: "Borrador", tono: "default" },
  rechazada: { texto: "Rechazada", tono: "danger" },
  finalizada: { texto: "Finalizada", tono: "default" },
};

export const ORDEN_DE_ESTADOS: EstadoDeCampana[] = [
  "activa",
  "aceptada",
  "pausada",
  "en_revision",
  "borrador",
  "rechazada",
  "finalizada",
];

export const NOMBRE_DE_TIPO: Record<TipoDeDato, string> = {
  foto: "Foto",
  video: "Video",
  audio: "Audio",
  documento: "Archivo",
  texto: "Texto",
};

export const VIGENCIAS = [
  { valor: "7d", etiqueta: "Vence en menos de 7 días" },
  { valor: "30d", etiqueta: "Vence en menos de 30 días" },
  { valor: "mas30", etiqueta: "Más de 30 días" },
];

export const ORDENES_DE_CAMPANA = [
  { valor: "participantes", etiqueta: "Más participantes" },
  { valor: "aportes", etiqueta: "Más aportes" },
  { valor: "avance", etiqueta: "Mayor avance" },
  // 2026-11-04, a pedido del usuario: las que más necesitan aportes.
  { valor: "menor_avance", etiqueta: "Menor avance" },
  { valor: "menos_aportes", etiqueta: "Menos aportes" },
  { valor: "vence", etiqueta: "Vence antes" },
];

/**
 * Estados del listado: sin borradores, que son privados de su creador hasta
 * que los envía a revisión.
 */
export const ESTADOS_DEL_LISTADO: EstadoDeCampana[] = ORDEN_DE_ESTADOS.filter((e) => e !== "borrador");

export function esEstado(v?: string): EstadoDeCampana | undefined {
  return ORDEN_DE_ESTADOS.includes(v as EstadoDeCampana) ? (v as EstadoDeCampana) : undefined;
}

export function esTipo(v?: string): TipoDeDato | undefined {
  return v && v in NOMBRE_DE_TIPO ? (v as TipoDeDato) : undefined;
}

/**
 * Filtro de tipo de dato con varios a la vez (2026-11-03): en la URL y en las barras de filtros son los
 * tipos separados por comas ("foto,video"). Devuelve los conocidos, sin repetir y en el orden de
 * NOMBRE_DE_TIPO; lo demás se ignora. Cada tipo marcado reduce la lista: salen las campañas que los
 * piden todos, aunque pidan alguno más.
 */
export function tiposDesde(v?: string | string[] | null): TipoDeDato[] {
  const elegidos = String(v ?? "").split(",");
  return (Object.keys(NOMBRE_DE_TIPO) as TipoDeDato[]).filter((t) => elegidos.includes(t));
}

/** Marca o desmarca un tipo en el filtro; devuelve el valor nuevo ("" = todos). */
export function alternarTipo(actual: string | undefined, tipo: string): string {
  const elegidos: string[] = tiposDesde(actual);
  const siguiente = elegidos.includes(tipo) ? elegidos.filter((t) => t !== tipo) : [...elegidos, tipo];
  return tiposDesde(siguiente.join(",")).join(",");
}

/** Nombres de los tipos del filtro para un texto: "Foto y Video". */
export function nombresDeTipos(v?: string | null): string {
  const nombres = tiposDesde(v).map((t) => NOMBRE_DE_TIPO[t]);
  return nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}` : (nombres[0] ?? "");
}

/**
 * Lista vacía por el filtro de tipo de dato (2026-11-24, a pedido del usuario; el mismo texto en todas las
 * pantallas que filtran campañas por tipo). `cosas` es lo que se lista ("campañas", "conjuntos de datos").
 * Quien lo usa lo muestra solo si sin el filtro de tipo sí habría resultados: si no, la causa es otra.
 */
export function mensajeSinTiposDeDato(
  tipo: string | null | undefined,
  cosas = "campañas",
  modo: "todos" | "alguno" = "todos",
): string {
  const tipos = tiposDesde(tipo);
  if (tipos.length === 0) return "";
  return tipos.length === 1
    ? `No hay ${cosas} con ese tipo de dato (${nombresDeTipos(tipo)}).`
    : modo === "alguno"
      ? `No hay ${cosas} con alguno de estos tipos de dato (${nombresDeTipos(tipo)}).`
      : `No hay ${cosas} con esos tipos de datos a la vez (${nombresDeTipos(tipo)}).`;
}

export type FilaDeCampana = {
  id: string;
  nombre: string;
  tematica: string;
  creador: string;
  tiposDeDato: TipoDeDato[];
  estado: EstadoDeCampana;
  participantes: number;
  aportes: number;
  /** Los que cuentan para la meta (./meta.ts). */
  aprobados: number;
  meta: number;
  /** "YYYY-MM-DD"; null si la campaña no tiene fecha de cierre. */
  venceEn: string | null;
  /** Para la tarjeta de /supervisar en el listado (2026-11-26): banner (`camposDelBanner`), supervisor y ubicación. */
  hasBanner: boolean;
  bannerVersion?: string;
  bannerScale: number;
  bannerPositionX: number;
  bannerPositionY: number;
  /** "SuperUsuario", el nombre del supervisor o null si nadie la supervisa. */
  supervisadaPor: string | null;
  todoElPais: boolean;
  municipio: string;
  estadoGeografico: string;
};

export type DashboardDeCampanas = {
  activas: number;
  registradas: number;
  participantesUnicos: number;
  aportesRecibidos: number;
  avanceMedio: number;
  porTematica: { etiqueta: string; valor: number }[];
  porTipoDeDato: { etiqueta: string; valor: number }[];
  porEstado: Record<EstadoDeCampana, number>;
  vigencia: {
    menosDe7: number;
    entre7y30: number;
    masDe30: number;
    sinFecha: number;
    duracionMediaEnDias: number | null;
    antiguedadMediaEnDias: number | null;
  };
  /** Las 5 activas con más participantes (2026-11-30; antes 3). */
  masParticipacion: FilaDeCampana[];
  /** Activas que todavía no reciben ningún aporte (2026-11-30). */
  activasSinAportes: number;
  /** Finalizadas con meta, y cuántas la alcanzaron (aprobados >= meta) (2026-11-30). */
  finalizadas: { conMeta: number; alcanzaronMeta: number };
  cortadoEn: Date;
};

/* ── formato ────────────────────────────────────────────────────────────── */

// La regla de la meta (solo aprobados) vive en ./meta.ts.
export { porcentajeDeMeta } from "./meta";

/** "YYYY-MM-DD" de hoy en la hora local del servidor, igual que lib/campaign-date. */
export function hoyLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function diasRestantes(venceEn: string | null): number | null {
  if (!venceEn) return null;
  return Math.max(0, Math.round((Date.parse(venceEn) - Date.parse(hoyLocal())) / 86_400_000));
}

export function formatearFechaCampana(fecha: string | null, conAnio = true): string {
  if (!fecha) return "—";
  const [y, m, d] = fecha.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    ...(conAnio ? { year: "numeric" } : {}),
  });
}
