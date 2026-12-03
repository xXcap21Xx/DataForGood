// Tabla de líderes (2026-10-15): de dónde salen los datos. Server-only: aquí van las consultas a
// Postgres. La usan la landing (obtenerTablasPorPeriodo: las 6 primeras personas de cada categoría, hoy,
// este mes, este año y desde siempre; 2026-11-12) y /lideres (obtenerClasificacion: la tabla completa,
// paginada, desde siempre). El contrato está en tipos.ts.
//
// Reglas (decisiones del usuario, 2026-10-13; ver references/dominio.md § 7):
// - Aportes: aportes con status = 'aceptado' por user_id. Los anónimos (user_id NULL) no cuentan.
//   Desde siempre. Solo salen personas con al menos un aporte aprobado.
// - Rango (2026-11-12; antes «nivel» con usuarios.level y xp_total, datos heredados sin función; RF-GAM-89,
//   RA-GAM-20): usuario_progreso.rango_actual. Salen quienes ya subieron del rango 1. Es acumulado: no cambia con
//   el periodo. A igual rango ordena la EXP total, que nunca se muestra (RF-GAM-91, 94). El nombre del rango solo
//   viaja si quien consulta ya puede verlo (RF-GAM-92, RNF-GAM-14): hasta su rango siguiente. A un visitante sin
//   sesión (landing), solo el número (propuesta de DA-GAM-22).
// - Enfoque (decisión del 26 nov): en «rango» viaja el enfoque de cada persona, su nombre de rango lo lleva
//   («DataTracker en Ruta») y la opción `enfoque` filtra a quienes lo tienen.
// - Desempate en todas: sin fechas (RF-GAM-94). A igual valor, la EXP total sin mostrarla (propuesta de DA-GAM-20,
//   pendiente de confirmar) y después la cuenta más antigua (id).
// - Temática: aportes aprobados por persona dentro de las campañas de cada temática. Las campañas
//   viejas pueden traerla solo en campanas.tag, de ahí el COALESCE.
// - No salen: cuentas dadas de baja (eliminada_en), suspendidas o baneadas (SQL_SANCION_BLOQUEANTE), ni quien eligió
//   ocultarse desde Mi cuenta (usuario_preferencias.oculto_en_lideres, RF-GAM-95).
//   El SuperUsuario no tiene fila en `usuarios`.
// - Privacidad: nombre como "Carlos P." (nombreParaMostrar). Avatar: ícono predefinido o, desde el
//   2026-11-12 (a pedido del usuario; antes era privada y salía como iniciales), la foto de perfil:
//   es pública solo para quien aparece en la clasificación (apareceEnLaClasificacion).
//
// Estas consultas corren al prerenderizar la landing (revalidate) y `next build` no tiene base de
// datos (regla 12): ante un error devuelven la tabla vacía y la sección no se pinta.

import { pool } from "@/lib/db";
import { ZONA_DE_CAMPANAS } from "@/lib/fecha-de-tepic";
import { SQL_SANCION_BLOQUEANTE } from "@/lib/sanciones";
import { ENFOQUE_ACTIVO } from "./enfoque-activo";
import { nombreDeRangoConEnfoque } from "./rangos";
import { datosDeAvatar, type TipoDeAvatar } from "@/lib/usuarios/avatar-opciones";
import {
  LIDERES_POR_CATEGORIA,
  LIDERES_POR_PAGINA,
  PERIODOS_DE_CLASIFICACION,
  nombreParaMostrar,
  type CategoriaDeClasificacion,
  type Lider,
  type PeriodoDeClasificacion,
  type TablaDeLideres,
  type TablasPorPeriodo,
} from "./tipos";

/**
 * Quién cuenta para la tabla: sin baja (ni definitiva ni en su periodo de gracia: RF-GAM-60 pide ocultar el progreso
 * mientras corre el plazo; A2, 2026-11-13) y sin sanción bloqueante. Usa el alias `u` de `usuarios`.
 */
// Quien eligió ocultarse (usuario_preferencias.oculto_en_lideres, RF-GAM-95) no sale en ninguna tabla ni en la landing,
// y su foto deja de ser pública (apareceEnLaClasificacion usa esta misma condición).
const SQL_PERSONA_ELEGIBLE = `u.eliminada_en IS NULL AND u.baja_solicitada_en IS NULL AND NOT (${SQL_SANCION_BLOQUEANTE})
  AND NOT EXISTS (SELECT 1 FROM usuario_preferencias up WHERE up.usuario_id = u.id AND up.oculto_en_lideres)`;

/** Temática de una campaña (las viejas la traen solo en `tag`). Usa el alias `c` de `campanas`. */
const SQL_TEMATICA = `COALESCE(NULLIF(c.tematica, ''), c.tag)`;

/**
 * Desempate entre personas con el mismo valor (RF-GAM-94: nunca por fechas): la EXP total, que no se muestra, y luego
 * la cuenta más antigua. Usa el alias `p` de un LEFT JOIN a usuario_progreso. TODO(dominio): DA-GAM-20 sigue abierta.
 */
const SQL_EXP_PARA_DESEMPATE = `COALESCE(MAX(p.exp_total), 0)`;

/** Unidad de date_trunc de cada periodo; "siempre" no filtra. Constantes: no vienen del usuario. */
const UNIDAD_DEL_PERIODO: Record<Exclude<PeriodoDeClasificacion, "siempre">, string> = {
  dia: "day",
  mes: "month",
  anio: "year",
};

/**
 * Condición del periodo (2026-11-12) sobre el alias `a` de `aportes`: aprobado desde el inicio del día,
 * mes o año en hora de Tepic. Cuenta la fecha de aprobación (reviewed_at; submitted_at si no hay).
 * Empieza con AND; vacía para "siempre".
 */
function sqlDelPeriodo(periodo: PeriodoDeClasificacion): string {
  if (periodo === "siempre") return "";
  const zona = `'${ZONA_DE_CAMPANAS}'`;
  return `AND COALESCE(a.reviewed_at, a.submitted_at) >= date_trunc('${UNIDAD_DEL_PERIODO[periodo]}', NOW() AT TIME ZONE ${zona}) AT TIME ZONE ${zona}`;
}

type FilaDeLider = {
  id: number;
  nombre: string;
  apellidos: string;
  avatar: string | null;
  avatar_foto: string | null;
  valor: number;
  /** Solo en «rango», y solo si quien consulta puede verlo. */
  rango_nombre?: string | null;
  /** Solo en «rango». */
  enfoque_clave?: string | null;
  enfoque_nombre?: string | null;
};

const AVATARES: ReadonlySet<string> = new Set<TipoDeAvatar>(["masculino", "femenino", "otro", "foto"]);

function aLider(fila: FilaDeLider, categoria: CategoriaDeClasificacion): Lider {
  // Una "foto" sin archivo sale como iniciales (datosDeAvatar); cualquier otro valor raro, también.
  const datos = datosDeAvatar({ id: fila.id, nombre: fila.nombre, avatar: fila.avatar, avatar_foto: fila.avatar_foto });
  const avatar = datos.avatar && AVATARES.has(datos.avatar) ? datos.avatar : null;
  return {
    usuarioId: fila.id,
    nombre: nombreParaMostrar(fila.nombre, fila.apellidos),
    avatar,
    version: avatar === "foto" ? datos.version : null,
    valor: Number(fila.valor),
    ...(categoria === "rango" && fila.rango_nombre ? { detalle: nombreDeRangoConEnfoque(fila.rango_nombre, fila.enfoque_nombre) } : {}),
    ...(ENFOQUE_ACTIVO && categoria === "rango" && fila.enfoque_clave && fila.enfoque_nombre
      ? { enfoque: { clave: fila.enfoque_clave, nombre: fila.enfoque_nombre } }
      : {}),
  };
}

export type ClasificacionPaginada = {
  lideres: Lider[];
  /** Personas en la clasificación completa (no solo en la página). */
  total: number;
};

/**
 * La clasificación completa de una categoría, de mayor a menor, paginada. `tematica` solo cuenta en
 * la categoría "tematica". `pagina` empieza en 1. `periodo` (por defecto "siempre") no aplica a "rango".
 * `consultaUsuarioId`: quien mira, para saber qué nombres de rango puede ver (RF-GAM-92: hasta su rango siguiente);
 * sin él (visitante de la landing), ninguno. `enfoque` (clave) filtra «rango» a quienes tienen ese enfoque.
 */
export async function obtenerClasificacion(opciones: {
  categoria: CategoriaDeClasificacion;
  tematica?: string;
  enfoque?: string;
  pagina?: number;
  porPagina?: number;
  periodo?: PeriodoDeClasificacion;
  consultaUsuarioId?: number | null;
}): Promise<ClasificacionPaginada> {
  const { categoria, tematica } = opciones;
  const periodo = sqlDelPeriodo(opciones.periodo ?? "siempre");
  const porPagina = opciones.porPagina ?? LIDERES_POR_PAGINA;
  const pagina = Math.max(1, Math.floor(opciones.pagina ?? 1));
  const desplazamiento = (pagina - 1) * porPagina;

  try {
    if (categoria === "tematica" && !tematica) return { lideres: [], total: 0 };

    const filas =
      categoria === "rango"
        ? await pool.query<FilaDeLider & { total: number }>(
            `SELECT u.id, u.nombre, u.apellidos, u.avatar, u.avatar_foto, p.rango_actual AS valor,
                    CASE WHEN $3::int IS NOT NULL AND p.rango_actual <=
                      COALESCE((SELECT q.rango_actual FROM usuario_progreso q WHERE q.usuario_id = $3), 1) + 1
                    THEN r.nombre END AS rango_nombre,
                    e.clave AS enfoque_clave, e.nombre AS enfoque_nombre,
                    (COUNT(*) OVER ())::int AS total
             FROM usuario_progreso p
             JOIN usuarios u ON u.id = p.usuario_id
             LEFT JOIN rangos r ON r.numero = p.rango_actual
             LEFT JOIN enfoques e ON e.clave = u.enfoque
             WHERE p.rango_actual > 1 AND ${SQL_PERSONA_ELEGIBLE} AND ($4::text IS NULL OR u.enfoque = $4)
             ORDER BY p.rango_actual DESC, p.exp_total DESC, u.id ASC
             LIMIT $1 OFFSET $2`,
            [porPagina, desplazamiento, opciones.consultaUsuarioId ?? null, opciones.enfoque ?? null]
          )
        : categoria === "aportes"
          ? await pool.query<FilaDeLider & { total: number }>(
              `SELECT u.id, u.nombre, u.apellidos, u.avatar, u.avatar_foto, COUNT(a.id)::int AS valor,
                      (COUNT(*) OVER ())::int AS total
               FROM aportes a
               JOIN usuarios u ON u.id = a.user_id
               LEFT JOIN usuario_progreso p ON p.usuario_id = u.id
               WHERE a.status = 'aceptado' AND ${SQL_PERSONA_ELEGIBLE} ${periodo}
               GROUP BY u.id
               ORDER BY valor DESC, ${SQL_EXP_PARA_DESEMPATE} DESC, u.id ASC
               LIMIT $1 OFFSET $2`,
              [porPagina, desplazamiento]
            )
          : await pool.query<FilaDeLider & { total: number }>(
              `SELECT u.id, u.nombre, u.apellidos, u.avatar, u.avatar_foto, COUNT(a.id)::int AS valor,
                      (COUNT(*) OVER ())::int AS total
               FROM aportes a
               JOIN campanas c ON c.id = a.campaign_id
               JOIN usuarios u ON u.id = a.user_id
               LEFT JOIN usuario_progreso p ON p.usuario_id = u.id
               WHERE a.status = 'aceptado' AND ${SQL_TEMATICA} = $3 AND ${SQL_PERSONA_ELEGIBLE} ${periodo}
               GROUP BY u.id
               ORDER BY valor DESC, ${SQL_EXP_PARA_DESEMPATE} DESC, u.id ASC
               LIMIT $1 OFFSET $2`,
              [porPagina, desplazamiento, tematica ?? ""]
            );

    if (filas.rows.length > 0) {
      return { lideres: filas.rows.map((f) => aLider(f, categoria)), total: filas.rows[0].total };
    }
    // Página fuera de rango (o tabla vacía): el total real sirve para que la pantalla corrija la página.
    return { lideres: [], total: await contarClasificacion(categoria, tematica, periodo, opciones.enfoque) };
  } catch (error) {
    console.error("No se pudo leer la clasificación:", error);
    return { lideres: [], total: 0 };
  }
}

/** Personas en la clasificación completa, para cuando se pide una página que no existe. */
async function contarClasificacion(
  categoria: CategoriaDeClasificacion,
  tematica: string | undefined,
  periodo: string,
  enfoque?: string,
): Promise<number> {
  if (categoria === "rango") {
    const r = await pool.query<{ n: number }>(
      `SELECT COUNT(*)::int AS n
       FROM usuario_progreso p JOIN usuarios u ON u.id = p.usuario_id
       WHERE p.rango_actual > 1 AND ${SQL_PERSONA_ELEGIBLE} AND ($1::text IS NULL OR u.enfoque = $1)`,
      [enfoque ?? null]
    );
    return r.rows[0]?.n ?? 0;
  }
  const r = await pool.query<{ n: number }>(
    `SELECT COUNT(DISTINCT a.user_id)::int AS n
     FROM aportes a
     JOIN campanas c ON c.id = a.campaign_id
     JOIN usuarios u ON u.id = a.user_id
     WHERE a.status = 'aceptado' AND ${SQL_PERSONA_ELEGIBLE} ${periodo}
       ${categoria === "tematica" ? `AND ${SQL_TEMATICA} = $1` : ""}`,
    categoria === "tematica" ? [tematica ?? ""] : []
  );
  return r.rows[0]?.n ?? 0;
}

/**
 * Temáticas con al menos una persona en la clasificación, de la que tiene más aportes aprobados a la
 * que tiene menos. La primera es la que se muestra al abrir el selector.
 */
export async function obtenerTematicasConLideres(): Promise<string[]> {
  try {
    const r = await pool.query<{ tematica: string }>(
      `SELECT ${SQL_TEMATICA} AS tematica
       FROM aportes a
       JOIN campanas c ON c.id = a.campaign_id
       JOIN usuarios u ON u.id = a.user_id
       WHERE a.status = 'aceptado' AND ${SQL_PERSONA_ELEGIBLE}
         AND COALESCE(NULLIF(c.tematica, ''), c.tag) <> ''
       GROUP BY 1
       ORDER BY COUNT(a.id) DESC, 1 ASC`
    );
    return r.rows.map((f) => f.tematica);
  } catch (error) {
    console.error("No se pudieron leer las temáticas de la clasificación:", error);
    return [];
  }
}

/**
 * Las primeras personas de cada categoría (LIDERES_POR_CATEGORIA), ya ordenadas de mayor a menor,
 * para la landing, con los aportes del periodo. Las temáticas salen con una sola consulta (ROW_NUMBER por
 * temática). La landing es pública: en «rango» va solo el número (sin consultaUsuarioId).
 */
export async function obtenerTablaDeLideres(periodo: PeriodoDeClasificacion = "siempre"): Promise<TablaDeLideres> {
  const vacia: TablaDeLideres = { aportes: [], rango: [], tematicas: [] };
  try {
    const [aportes, rango, porTematica] = await Promise.all([
      obtenerClasificacion({ categoria: "aportes", porPagina: LIDERES_POR_CATEGORIA, periodo }),
      obtenerClasificacion({ categoria: "rango", porPagina: LIDERES_POR_CATEGORIA }),
      pool.query<FilaDeLider & { tematica: string }>(
        `WITH conteo AS (
           SELECT ${SQL_TEMATICA} AS tematica, u.id, u.nombre, u.apellidos, u.avatar, u.avatar_foto,
                  COUNT(a.id)::int AS valor, ${SQL_EXP_PARA_DESEMPATE} AS exp_desempate
           FROM aportes a
           JOIN campanas c ON c.id = a.campaign_id
           JOIN usuarios u ON u.id = a.user_id
           LEFT JOIN usuario_progreso p ON p.usuario_id = u.id
           WHERE a.status = 'aceptado' AND ${SQL_PERSONA_ELEGIBLE} ${sqlDelPeriodo(periodo)}
             AND COALESCE(NULLIF(c.tematica, ''), c.tag) <> ''
           GROUP BY 1, u.id
         ), ordenado AS (
           SELECT *,
                  ROW_NUMBER() OVER (PARTITION BY tematica ORDER BY valor DESC, exp_desempate DESC, id ASC) AS puesto,
                  SUM(valor) OVER (PARTITION BY tematica) AS aportes_de_la_tematica
           FROM conteo
         )
         SELECT tematica, id, nombre, apellidos, avatar, avatar_foto, valor
         FROM ordenado
         WHERE puesto <= $1
         ORDER BY aportes_de_la_tematica DESC, tematica ASC, puesto ASC`,
        [LIDERES_POR_CATEGORIA]
      ),
    ]);

    // Las filas llegan agrupadas por temática y ordenadas; basta con ir juntándolas.
    const tematicas: TablaDeLideres["tematicas"] = [];
    for (const fila of porTematica.rows) {
      let grupo = tematicas[tematicas.length - 1];
      if (!grupo || grupo.tematica !== fila.tematica) {
        grupo = { tematica: fila.tematica, lideres: [] };
        tematicas.push(grupo);
      }
      grupo.lideres.push(aLider(fila, "tematica"));
    }

    return { aportes: aportes.lideres, rango: rango.lideres, tematicas };
  } catch (error) {
    console.error("No se pudo armar la tabla de líderes:", error);
    return vacia;
  }
}

/**
 * ¿Sale esta persona en la clasificación? Elegible (sin baja ni sanción bloqueante) y con al menos un
 * aporte aprobado o con rango mayor a 1 (categoría «rango», 2026-11-12). Si sale, su foto de perfil es pública (2026-11-12, a pedido del usuario): la pide
 * GET /api/usuarios/[id]/avatar para el podio y la lista de líderes. Fuera de eso sigue privada.
 */
export async function apareceEnLaClasificacion(usuarioId: number): Promise<boolean> {
  if (!Number.isInteger(usuarioId)) return false;
  const r = await pool.query(
    `SELECT 1 FROM usuarios u
     WHERE u.id = $1 AND ${SQL_PERSONA_ELEGIBLE}
       AND (EXISTS (SELECT 1 FROM usuario_progreso p WHERE p.usuario_id = u.id AND p.rango_actual > 1)
            OR EXISTS (SELECT 1 FROM aportes a WHERE a.user_id = u.id AND a.status = 'aceptado'))`,
    [usuarioId]
  );
  return (r.rowCount ?? 0) > 0;
}

/** Datos visibles del perfil de una persona que participa en la clasificación. */
export async function obtenerPerfilDeParticipante(usuarioId: number) {
  if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0) return null;
  const { rows } = await pool.query<FilaDeLider & { aportes: number; campanas: number; rango: number; specialty: string | null; intereses: string[] }>(
    `SELECT u.id, u.nombre, u.apellidos, u.avatar, u.avatar_foto, u.specialty, u.intereses,
            COALESCE(p.rango_actual, 1)::int AS rango,
            (SELECT COUNT(*) FROM aportes a WHERE a.user_id = u.id AND a.status = 'aceptado')::int AS aportes,
            (SELECT COUNT(DISTINCT a.campaign_id) FROM aportes a WHERE a.user_id = u.id AND a.status = 'aceptado')::int AS campanas,
            0::int AS valor
       FROM usuarios u
       LEFT JOIN usuario_progreso p ON p.usuario_id = u.id
      WHERE u.id = $1 AND ${SQL_PERSONA_ELEGIBLE}
        AND (COALESCE(p.rango_actual, 1) > 1
          OR EXISTS (SELECT 1 FROM aportes a WHERE a.user_id = u.id AND a.status = 'aceptado'))`,
    [usuarioId]
  );
  const fila = rows[0];
  if (!fila) return null;
  const [tematicasResult, subtematicasResult] = await Promise.all([
    pool.query<{ nombre: string; aportes: number }>(
      `SELECT ${SQL_TEMATICA} AS nombre, COUNT(a.id)::int AS aportes
         FROM aportes a
         JOIN campanas c ON c.id = a.campaign_id
        WHERE a.user_id = $1 AND a.status = 'aceptado' AND ${SQL_TEMATICA} IS NOT NULL
        GROUP BY 1 ORDER BY aportes DESC, nombre ASC`,
      [usuarioId]
    ),
    pool.query<{ id: number; nombre: string; tematica: string }>(
      `SELECT e.id, e.nombre, t.nombre AS tematica
         FROM usuario_etiquetas ue
         JOIN etiquetas e ON e.id = ue.etiqueta_id
         JOIN tematicas t ON t.id = e.tematica_id
        WHERE ue.usuario_id = $1 AND e.aprobada AND NOT e.oculta AND t.aprobada AND NOT t.oculta
        ORDER BY t.nombre, e.clave`,
      [usuarioId]
    ),
  ]);
  const lider = aLider(fila, "aportes");
  return {
    ...lider,
    aportes: fila.aportes,
    campanas: fila.campanas,
    rango: fila.rango,
    especialidad: fila.specialty?.trim() || null,
    intereses: Array.isArray(fila.intereses) ? fila.intereses.filter((interes): interes is string => typeof interes === "string" && interes.trim().length > 0) : [],
    tematicas: tematicasResult.rows,
    subtematicas: subtematicasResult.rows,
  };
}

/** La tabla de la landing de cada periodo (2026-11-12), para cambiar de periodo sin recargar. */
export async function obtenerTablasPorPeriodo(): Promise<TablasPorPeriodo> {
  const tablas = await Promise.all(PERIODOS_DE_CLASIFICACION.map((p) => obtenerTablaDeLideres(p.valor)));
  return Object.fromEntries(PERIODOS_DE_CLASIFICACION.map((p, i) => [p.valor, tablas[i]])) as TablasPorPeriodo;
}

/** ¿Hay algo que mostrar en la landing? Sin datos, la sección no se pinta. */
export function tablaTieneDatos(tabla: TablaDeLideres): boolean {
  return tabla.aportes.length > 2 || tabla.rango.length > 2 || tabla.tematicas.length > 2;
}

/** Si la persona eligió no aparecer en Líderes (RF-GAM-95). false si falla la lectura. */
export async function estaOcultoEnLideres(usuarioId: number): Promise<boolean> {
  try {
    const { rows } = await pool.query<{ oculto: boolean }>(
      `SELECT oculto_en_lideres AS oculto FROM usuario_preferencias WHERE usuario_id = $1`,
      [usuarioId]
    );
    return rows[0]?.oculto ?? false;
  } catch (error) {
    console.error("No se pudo leer si la persona se ocultó de Líderes:", error);
    return false;
  }
}

/** Guarda si la persona aparece en Líderes (RF-GAM-95). Crea su fila de preferencias si faltara. */
export async function guardarAparecerEnLideres(usuarioId: number, aparece: boolean): Promise<void> {
  await pool.query(
    `INSERT INTO usuario_preferencias (usuario_id, oculto_en_lideres) VALUES ($1, $2)
     ON CONFLICT (usuario_id) DO UPDATE SET oculto_en_lideres = EXCLUDED.oculto_en_lideres`,
    [usuarioId, !aparece]
  );
}
