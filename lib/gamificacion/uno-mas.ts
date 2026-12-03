// Reglas del «uno más» del Resumen de Mi progreso (2026-11-29; decisiones del responsable del 28 nov, lienzo
// «Resumen con mejoras»): qué metas están a pocos aportes de cumplirse y con cuánto se les marca. Lógica pura, sin base
// de datos ni imports de servidor (solo tipos): la usan lib/gamificacion/resumen-del-dia.ts y los componentes de
// components/gamificacion/resumen.
//
// Cuidado de fondo: esto premia enviar. Solo se marca lo que de verdad está cerca y solo con avance real (nada regalado):
// una meta lejana con su parte rayada diminuta desanima, y marcar todo vuelve ruido. De ahí los topes de abajo. Un aporte
// aquí es «uno que se acepta»: la EXP, los logros y los rangos cuentan al aceptarse, no al enviar.

import type { MisionVigente } from "./misiones";
import type { MedallaCercaDeSubir } from "./medallas";
import { redondearExp, type ParametrosDeGamificacion, type TipoDeAporte } from "./exp-reglas";
import type { AvanceDeRequisito } from "./rangos";

/** Una meta se marca «a N aportes» solo si faltan N o menos (decisión del 28 nov: metas a ≤3 aportes). */
export const MAXIMO_DE_APORTES_PARA_MARCAR = 3;
/** Cuántas metas se marcan como máximo en una misma sección (decisión del 28 nov). */
export const MAXIMO_DE_MARCAS_POR_SECCION = 3;
/** Personas que deben haber aportado hoy a una campaña para decirlo (norma social local: con pocas diría lo contrario). */
export const UMBRAL_DE_APORTANTES_HOY = 5;
/** La ficha «Rango N» del encabezado sale cuando el rango se completa con este número de aportes o menos (decisión del 28 nov: uno). */
export const APORTES_PARA_FICHA_DE_RANGO = 1;
/** Además, la ficha solo sale si ya cumples al menos esta fracción de lo que pide el rango (decisión del 30 nov: la mitad). */
export const FRACCION_MINIMA_PARA_FICHA_DE_RANGO = 0.5;

/**
 * Medidas de misión en las que un aporte aceptado o enviado puede subir el avance, como máximo, una unidad. Quedan fuera
 * las que no avanzan con un aporte (guardar, inscribirse), las de días (un segundo aporte del mismo día no suma) y las
 * cuotas (dependen de otros aportes).
 */
const MEDIDAS_DE_MISION_POR_APORTE: ReadonlySet<string> = new Set([
  "aportes",
  "tipos_distintos",
  "campanas_distintas",
  "campanas_nuevas",
  "tematicas_distintas",
  "tematicas_nuevas",
]);

/**
 * Medidas de logro en las que un aporte aceptado sube la cifra una unidad. Quedan fuera las que dependen de la
 * calificación (Excepcionales), de la racha, de la EXP, del orden de llegada (pioneras), de tener un potenciador o de
 * una campaña completa: ahí «a N aportes» no sería cierto.
 */
const MEDIDAS_DE_LOGRO_POR_APORTE: ReadonlySet<string> = new Set([
  "aportes_aceptados",
  "multimedia_aceptados",
  "textos_descritos",
  "aceptados_consecutivos",
  "campanas_distintas",
  "tematicas_distintas",
  "tipos_distintos",
]);

/** Aportes que faltan para completar una misión; null si no se puede decir en aportes o ya está completa. */
export function aportesParaCompletarMision(
  m: Pick<MisionVigente, "mide" | "progreso" | "objetivo" | "completada" | "exigeFiltro">,
): number | null {
  // Las que piden una calificación, una descripción larga o una campaña de interés no se cumplen «con un aporte» seguro.
  if (m.completada || m.exigeFiltro || !MEDIDAS_DE_MISION_POR_APORTE.has(m.mide)) return null;
  const faltan = m.objetivo - m.progreso;
  return faltan > 0 ? faltan : null;
}

/** Aportes que faltan para el siguiente nivel de un logro; null si la medida no avanza de uno en uno con un aporte. */
export function aportesParaSubirLogro(m: Pick<MedallaCercaDeSubir, "mide" | "valor" | "umbral">): number | null {
  if (!m.mide || !MEDIDAS_DE_LOGRO_POR_APORTE.has(m.mide)) return null;
  const faltan = m.umbral - m.valor;
  return faltan > 0 ? faltan : null;
}

/**
 * Aportes que faltan para completar el rango, o null si no se puede decir. Solo cuando lo que falta son aportes aceptados
 * o EXP (la EXP, por lo mínimo que da un aporte: así «a 1 aporte» nunca promete de más). Sobresalientes, Excepcionales,
 * racha y misiones no se cumplen «con un aporte» seguro.
 */
export function aportesParaCompletarRango(requisitos: readonly AvanceDeRequisito[], expMinimaPorAporte: number): number | null {
  const pendientes = requisitos.filter((r) => !r.cumplido);
  if (pendientes.length === 0) return null;
  let mayor = 0;
  for (const r of pendientes) {
    if (r.clave === "aportes") mayor = Math.max(mayor, r.faltan);
    else if (r.clave === "exp" && expMinimaPorAporte > 0) mayor = Math.max(mayor, Math.ceil(r.faltan / expMinimaPorAporte));
    else return null;
  }
  return mayor > 0 ? mayor : null;
}

/** ¿Se marca esta meta «a N aportes»? Solo si falta poco. */
export function estaCerca(aportes: number | null): aportes is number {
  return aportes !== null && aportes >= 1 && aportes <= MAXIMO_DE_APORTES_PARA_MARCAR;
}

/**
 * De una lista en orden de importancia, deja marcadas solo las que están cerca y como mucho `MAXIMO_DE_MARCAS_POR_SECCION`;
 * a las demás les quita la marca (`aportes` en null) sin quitarlas de la lista.
 */
export function limitarMarcas<T extends { aportes: number | null }>(elementos: readonly T[]): T[] {
  let marcadas = 0;
  return elementos.map((e) => {
    if (estaCerca(e.aportes) && marcadas < MAXIMO_DE_MARCAS_POR_SECCION) {
      marcadas += 1;
      return e;
    }
    return { ...e, aportes: null };
  });
}

/** Parte de la barra (0 a 1) que sumaría el próximo aporte: una unidad de la meta. */
export function parteDelProximoAporte(objetivo: number): number {
  return objetivo > 0 ? 1 / objetivo : 0;
}

const TIPOS_DE_APORTE: readonly TipoDeAporte[] = ["texto", "foto", "documento", "audio", "video"];
const CALIFICACIONES = ["1", "2", "3", "4", "5"] as const;

/** Lo que suma un aporte de un tipo según su calificación (sin potenciador): de la 1 a la 5. null si el tipo no da EXP. */
export function expPorAporteDe(parametros: ParametrosDeGamificacion, tipo: TipoDeAporte): { minima: number; maxima: number } | null {
  const base = parametros.expBase[tipo];
  if (!base || base <= 0) return null;
  const valores = CALIFICACIONES.map((c) => redondearExp(base * parametros.multiplicadorCalificacion[c]));
  return { minima: Math.min(...valores), maxima: Math.max(...valores) };
}

/** Lo menos que puede dar un aporte aceptado de cualquier tipo; 0 si los parámetros no dan EXP. */
export function expMinimaPorAporte(parametros: ParametrosDeGamificacion): number {
  const minimas = TIPOS_DE_APORTE.map((t) => expPorAporteDe(parametros, t)?.minima ?? 0).filter((m) => m > 0);
  return minimas.length > 0 ? Math.min(...minimas) : 0;
}

/** Porcentaje entero para decir «ya llevas el 82 %»: nunca 100 % si falta algo. */
export function porcentajeHecho(actual: number, meta: number): number {
  if (meta <= 0) return 0;
  const p = Math.round((actual / meta) * 100);
  return actual >= meta ? 100 : Math.min(99, Math.max(0, p));
}

/** Posición (0 en adelante) de la frase del día: la misma toda la jornada, cambia cada día. `hoy`: «AAAA-MM-DD». */
export function indiceDeFraseDelDia(hoy: string, cuantas: number): number {
  if (cuantas <= 0) return 0;
  const dias = Math.floor(new Date(`${hoy}T00:00:00Z`).getTime() / 86_400_000);
  return ((dias % cuantas) + cuantas) % cuantas;
}

/** «5 h», «40 min»: lo que queda del día para que la racha cuente. Las horas se redondean hacia abajo: nunca dice que queda más. */
export function textoParaMedianoche(minutos: number): string {
  const m = Math.max(1, Math.floor(minutos));
  if (m >= 60) return `${Math.floor(m / 60)} h`;
  return `${m} min`;
}
