// Alcance temático de un supervisor (2026-11-28, a pedido del usuario): qué campañas en revisión ve y dictamina.
// El supervisor ve y dictamina campañas en revisión solo de las temáticas asignadas a su especialidad por el
// SuperUsuario en Usuarios › Especialidades, aunque ya las hubiera tomado. Sin especialidad o sin grupo no ve
// campañas en revisión. El SuperUsuario (/supervisar) ve todas.
// Una regla, un lugar: la usan lib/campanas/visibilidad.ts (lista y ficha), lib/supervision/decision.ts (tomar y
// dictaminar), los avisos campana_por_revisar, el tablero de /supervision, sus pendientes y GET /api/supervision/alcance.
// Las temáticas se comparan por su clave (claveDeTematica: sin acentos, mayúsculas ni signos); en SQL, con
// sqlClaveDeTematicaDeCampana.

import { pool } from "@/lib/db";
import { claveDeCatalogo } from "@/lib/perfil-opciones";
import { claveDeTematica } from "@/lib/tematicas/analizar";
import { condicionDeRol } from "@/lib/usuarios/tabla-roles";
import { SQL_SANCION_BLOQUEANTE } from "@/lib/sanciones";

export type FuenteDeAlcance = "especialidad" | "ninguna";

export type AlcanceDeSupervision = {
  fuente: FuenteDeAlcance;
  /** La especialidad del perfil, aunque no tenga temáticas (para el aviso). */
  especialidad: string | null;
  /** Nombres del catálogo, de la A a la Z. */
  tematicas: string[];
};

/** Claves de las temáticas asignadas a la especialidad del supervisor. */
export type ClavesVisibles = { propias: string[] };

/** Supervisor que puede recibir avisos y dictaminar (la misma regla que los avisos a supervisores). */
export function sqlSupervisorActivo(u = "u"): string {
  return `${condicionDeRol(u, "'supervisor'")}
      AND ${u}.email_verificado
      AND ${u}.eliminada_en IS NULL AND ${u}.baja_solicitada_en IS NULL
      AND NOT ${SQL_SANCION_BLOQUEANTE.replaceAll("u.id", `${u}.id`)}`;
}

/**
 * La clave de la temática de una campaña en SQL, igual que claveDeTematica(): minúsculas, sin acentos y lo que
 * no es letra como un espacio. `alias` es la tabla campanas.
 */
export function sqlClaveDeTematicaDeCampana(alias: string): string {
  const crudo = `COALESCE(NULLIF(${alias}.tematica, ''), ${alias}.tag, '')`;
  return `btrim(regexp_replace(translate(lower(${crudo}), 'áàâäãéèêëíìîïóòôöõúùûüñçÁÀÂÄÃÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÑÇ', 'aaaaaeeeeiiiiooooouuuuncaaaaaeeeeiiiiooooouuuunc'), '[^a-z]+', ' ', 'g'))`;
}

/**
 * Condición SQL: la temática de la campaña pertenece al grupo de la especialidad.
 */
export function sqlEnAlcance(alias: string, propias: string): string {
  const clave = sqlClaveDeTematicaDeCampana(alias);
  return `${clave} = ANY(${propias}::text[])`;
}

/** Lo mismo en JavaScript, para filtrar filas ya leídas. */
export function campanaEnAlcance(tematica: string, visibles: ClavesVisibles): boolean {
  const clave = claveDeTematica(tematica);
  return visibles.propias.includes(clave);
}

type Datos = {
  /** Clave de especialidad → nombres de sus temáticas. */
  porEspecialidad: Map<string, string[]>;
};

async function leerDatos(): Promise<Datos> {
  const grupos = await pool.query<{ clave: string; nombre: string }>(
    `SELECT e.clave, t.nombre
       FROM especialidad_tematicas et
       JOIN especialidades e ON e.id = et.especialidad_id
       JOIN tematicas t ON t.id = et.tematica_id
      WHERE t.aprobada`,
  );
  const porEspecialidad = new Map<string, string[]>();
  for (const g of grupos.rows) porEspecialidad.set(g.clave, [...(porEspecialidad.get(g.clave) ?? []), g.nombre]);
  return { porEspecialidad };
}

function alcanceDe(perfil: { specialty: string | null }, datos: Datos): AlcanceDeSupervision {
  const especialidad = perfil.specialty?.trim() || null;
  const ordenar = (lista: string[]) => [...new Set(lista)].sort((a, b) => a.localeCompare(b, "es"));
  const deEspecialidad = especialidad ? datos.porEspecialidad.get(claveDeCatalogo(especialidad)) ?? [] : [];
  if (deEspecialidad.length > 0) return { fuente: "especialidad", especialidad, tematicas: ordenar(deEspecialidad) };
  return { fuente: "ninguna", especialidad, tematicas: [] };
}

/** El alcance de un supervisor (o de cualquier cuenta: no comprueba el rol). */
export async function alcanceDelSupervisor(usuarioId: number): Promise<AlcanceDeSupervision> {
  const [datos, perfil] = await Promise.all([
    leerDatos(),
    pool.query<{ specialty: string | null }>(`SELECT specialty FROM usuarios WHERE id = $1`, [usuarioId]),
  ]);
  return alcanceDe(perfil.rows[0] ?? { specialty: null }, datos);
}

/** El alcance de cada supervisor activo, por id. */
export async function alcancesDeSupervisores(): Promise<Map<number, AlcanceDeSupervision>> {
  const [datos, supervisores] = await Promise.all([
    leerDatos(),
    pool.query<{ id: number; specialty: string | null }>(
      `SELECT u.id, u.specialty FROM usuarios u WHERE ${sqlSupervisorActivo("u")}`,
    ),
  ]);
  return new Map(supervisores.rows.map((s) => [Number(s.id), alcanceDe(s, datos)]));
}

function clavesDe(alcance: AlcanceDeSupervision): string[] {
  return alcance.tematicas.map(claveDeTematica);
}

/** Lo que ve un supervisor: solo las temáticas de su especialidad. */
export async function clavesVisiblesPara(usuarioId: number): Promise<ClavesVisibles> {
  const propio = await alcanceDelSupervisor(usuarioId);
  return { propias: clavesDe(propio) };
}

/** Los supervisores activos que tienen en su alcance una campaña de esa temática (para los avisos). */
export async function supervisoresParaLaTematica(tematica: string): Promise<number[]> {
  const todos = await alcancesDeSupervisores();
  return [...todos.entries()]
    .filter(([, a]) => campanaEnAlcance(tematica, { propias: clavesDe(a) }))
    .map(([id]) => id);
}

/**
 * Si un supervisor puede tomar o dictaminar una campaña: null si sí, o el motivo. El SuperUsuario no pasa
 * por aquí. También se comprueba la campaña que ya tomó cuando continúa en revisión.
 */
export async function errorDeAlcance(usuarioId: number, tematica: string): Promise<string | null> {
  const visibles = await clavesVisiblesPara(usuarioId);
  if (campanaEnAlcance(tematica, visibles)) return null;
  if (visibles.propias.length === 0) {
    return "Tu especialidad no tiene temáticas asignadas para supervisar. Consulta al SuperUsuario";
  }
  return `Esta campaña es de «${tematica || "sin temática"}», fuera de las temáticas que supervisas`;
}
