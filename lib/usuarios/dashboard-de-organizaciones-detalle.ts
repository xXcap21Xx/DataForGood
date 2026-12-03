// Datos nuevos del tablero /sistema/organizaciones/dashboard (2026-11-30, a pedido del usuario: de lo general a lo
// específico y "agrega todo lo que propones"). Complementan obtenerDashboardDeOrganizaciones
// (lib/usuarios/dashboard-de-organizaciones.ts), que junta los nombres por claveDeCatalogo.
// Ojo: no verifica la sesión raíz; depende de la página (exigirSesionRoot).
//
// De dónde sale cada dato:
//   - Revisión del periodo: propuestas nuevas (organizaciones de origen 'usuario' creadas en el periodo; las que ya
//     rechazaste se borraron y no cuentan aquí), aprobadas y rechazadas (bitácora organizacion.aprobar / rechazar).
//     La que más espera: la más vieja sin aprobar.
//   - Campañas (hoy, sin borradores): con y sin organización (campanas.organizer), activas con organización, las que
//     coinciden con la organización de su creador (sin mayúsculas ni espacios de más) y las temáticas de las que tienen.
//   - Miembros (hoy, sin cuentas dadas de baja): con organización en su perfil; cuántos crearon una campaña, aportaron
//     alguna vez o tienen el rol de supervisor.
//   - Participación del periodo: aportes enviados a campañas con organización según su estado de hoy, y participantes
//     únicos (cuenta o dispositivo sin cuenta).

import { pool } from "@/lib/db";
import type { Periodo } from "@/lib/periodo";
import { condicionDePeriodo, parametrosDelPeriodo } from "@/lib/series-de-tiempo";
import { condicionDeRol } from "@/lib/usuarios/tabla-roles";

export type DetallesDeOrganizaciones = {
  revision: {
    propuestasNuevas: number;
    aprobadas: number;
    rechazadas: number;
    laQueMasEspera: { nombre: string; esperaEnSegundos: number } | null;
  };
  campanas: {
    total: number;
    conOrganizacion: number;
    activasConOrganizacion: number;
    coincidenConSuCreador: number;
    tematicas: { etiqueta: string; valor: number }[];
  };
  miembros: { total: number; crearonCampana: number; aportaron: number; supervisores: number };
  participacion: { enRevision: number; aprobados: number; rechazados: number; participantes: number };
};

const VACIO: DetallesDeOrganizaciones = {
  revision: { propuestasNuevas: 0, aprobadas: 0, rechazadas: 0, laQueMasEspera: null },
  campanas: { total: 0, conOrganizacion: 0, activasConOrganizacion: 0, coincidenConSuCreador: 0, tematicas: [] },
  miembros: { total: 0, crearonCampana: 0, aportaron: 0, supervisores: 0 },
  participacion: { enRevision: 0, aprobados: 0, rechazados: 0, participantes: 0 },
};

const enElPeriodo = (columna: string) => condicionDePeriodo(columna, "$1", "$2");
/** Campaña que cuenta (sin borradores) y con organización; `c` es la fila de campanas. */
const CON_ORGANIZACION = `c.status <> 'borrador' AND btrim(COALESCE(c.organizer, '')) <> ''`;

export async function obtenerDetallesDeOrganizaciones(periodo: Periodo): Promise<DetallesDeOrganizaciones> {
  const limites = parametrosDelPeriodo(periodo);
  const n = (v: unknown) => Number(v ?? 0);
  try {
    const [generales, espera, tematicas] = await Promise.all([
      pool.query<Record<string, string | null>>(
        `SELECT
           (SELECT COUNT(*) FROM organizaciones WHERE origen = 'usuario' AND ${enElPeriodo("created_at")}) AS propuestas,
           (SELECT COUNT(*) FROM audit_log WHERE accion = 'organizacion.aprobar' AND ${enElPeriodo("created_at")}) AS aprobadas,
           (SELECT COUNT(*) FROM audit_log WHERE accion = 'organizacion.rechazar' AND ${enElPeriodo("created_at")}) AS rechazadas,
           (SELECT COUNT(*) FROM campanas c WHERE c.status <> 'borrador') AS campanas,
           (SELECT COUNT(*) FROM campanas c WHERE ${CON_ORGANIZACION}) AS con_organizacion,
           (SELECT COUNT(*) FROM campanas c WHERE ${CON_ORGANIZACION} AND c.status = 'activa') AS activas_con_organizacion,
           (SELECT COUNT(*) FROM campanas c JOIN usuarios u ON u.id = c.creator_id
             WHERE ${CON_ORGANIZACION} AND lower(btrim(c.organizer)) = lower(btrim(COALESCE(u.organizacion, '')))) AS coinciden,
           (SELECT COUNT(*) FROM usuarios u
             WHERE u.eliminada_en IS NULL AND btrim(COALESCE(u.organizacion, '')) <> '') AS miembros,
           (SELECT COUNT(*) FROM usuarios u
             WHERE u.eliminada_en IS NULL AND btrim(COALESCE(u.organizacion, '')) <> ''
               AND EXISTS (SELECT 1 FROM campanas c WHERE c.creator_id = u.id AND c.status <> 'borrador')) AS crearon,
           (SELECT COUNT(*) FROM usuarios u
             WHERE u.eliminada_en IS NULL AND btrim(COALESCE(u.organizacion, '')) <> ''
               AND EXISTS (SELECT 1 FROM aportes a WHERE a.user_id = u.id)) AS aportaron,
           (SELECT COUNT(*) FROM usuarios u
             WHERE u.eliminada_en IS NULL AND btrim(COALESCE(u.organizacion, '')) <> ''
               AND ${condicionDeRol("u", "'supervisor'")}) AS supervisores,
           (SELECT COUNT(*) FROM aportes a JOIN campanas c ON c.id = a.campaign_id
             WHERE ${CON_ORGANIZACION} AND ${enElPeriodo("a.submitted_at")}
               AND a.status IN ('pendiente', 'espera_final')) AS en_revision,
           (SELECT COUNT(*) FROM aportes a JOIN campanas c ON c.id = a.campaign_id
             WHERE ${CON_ORGANIZACION} AND ${enElPeriodo("a.submitted_at")} AND a.status = 'aceptado') AS aprobados,
           (SELECT COUNT(*) FROM aportes a JOIN campanas c ON c.id = a.campaign_id
             WHERE ${CON_ORGANIZACION} AND ${enElPeriodo("a.submitted_at")} AND a.status = 'rechazado') AS rechazados,
           (SELECT COUNT(DISTINCT COALESCE('u' || a.user_id::text, 'a' || a.anonimo_id)) FROM aportes a
             JOIN campanas c ON c.id = a.campaign_id
             WHERE ${CON_ORGANIZACION} AND ${enElPeriodo("a.submitted_at")}) AS participantes`,
        limites,
      ),
      pool.query<{ nombre: string; espera: string }>(
        `SELECT nombre, EXTRACT(EPOCH FROM NOW() - created_at) AS espera
         FROM organizaciones WHERE NOT aprobada ORDER BY created_at, id LIMIT 1`,
      ),
      pool.query<{ tematica: string; n: string }>(
        `SELECT COALESCE(NULLIF(c.tematica, ''), NULLIF(c.tag, ''), 'Sin temática') AS tematica, COUNT(*) AS n
         FROM campanas c WHERE ${CON_ORGANIZACION}
         GROUP BY 1 ORDER BY n DESC, 1 LIMIT 5`,
      ),
    ]);

    const g = generales.rows[0] ?? {};
    const e = espera.rows[0];
    return {
      revision: {
        propuestasNuevas: n(g.propuestas),
        aprobadas: n(g.aprobadas),
        rechazadas: n(g.rechazadas),
        laQueMasEspera: e ? { nombre: e.nombre, esperaEnSegundos: Math.max(0, n(e.espera)) } : null,
      },
      campanas: {
        total: n(g.campanas),
        conOrganizacion: n(g.con_organizacion),
        activasConOrganizacion: n(g.activas_con_organizacion),
        coincidenConSuCreador: n(g.coinciden),
        tematicas: tematicas.rows.map((t) => ({ etiqueta: t.tematica, valor: n(t.n) })),
      },
      miembros: {
        total: n(g.miembros),
        crearonCampana: n(g.crearon),
        aportaron: n(g.aportaron),
        supervisores: n(g.supervisores),
      },
      participacion: {
        enRevision: n(g.en_revision),
        aprobados: n(g.aprobados),
        rechazados: n(g.rechazados),
        participantes: n(g.participantes),
      },
    };
  } catch (error) {
    console.error("Error obteniendo los detalles del tablero de organizaciones", error);
    return VACIO;
  }
}
