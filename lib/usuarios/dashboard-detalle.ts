// Datos nuevos del tablero /usuarios/dashboard (2026-11-30, a pedido del usuario: organizarlo de lo general a lo
// específico y "agrega todo lo que propones"). Van aparte de obtenerDashboardDeUsuarios (lib/usuarios/dashboard.ts)
// porque esa también la usa el inicio del panel (/sistema), que no los necesita.
// Ojo: no verifica la sesión raíz; depende de la página (exigirSesionRoot).
//
// De dónde sale cada dato:
//   - Activos en el periodo: aportaron, crearon una campaña, se inscribieron a una o iniciaron sesión en el periodo.
//     Las sesiones se borran al cerrarlas (lib/session.ts), así que solo cuentan las que siguen guardadas.
//   - Cómo se registraron: password_hash y google_id (las dos = pueden entrar de las dos formas).
//   - Nunca han participado: sin aportes, sin campañas creadas y sin inscripciones, nunca. (No hay registro fiable de
//     "nunca inició sesión": usuarios.primer_inicio_sesion_en es de la gamificación y las cuentas viejas lo tienen
//     vacío.)
//   - Permisos quitados: sin el rol creador / aportador en usuario_roles (como ?rol=sin_creador del directorio).
//   - Revisores activos: decidieron al menos un aporte en el periodo (aportes.first_pass_by_user_id y reviewed_at;
//     con el creador queda vacío). Supervisores activos: dictaminaron (audit_log supervision.dictaminar).
//   - Especialidad: usuarios.specialty agrupada sin mayúsculas ni espacios de más; enfoque: usuarios.enfoque con los
//     nombres de la tabla enfoques (la elección del registro, de Andrey).

import { pool } from "@/lib/db";
import type { Periodo } from "@/lib/periodo";
import { condicionDePeriodo, parametrosDelPeriodo } from "@/lib/series-de-tiempo";
import { condicionDeRol } from "@/lib/usuarios/tabla-roles";

export type DetallesDeUsuarios = {
  altasEnPeriodo: number;
  activosEnPeriodo: number;
  /** De las altas del periodo, cuántas ya mandaron algún aporte. */
  altasQueAportaron: number;
  /** Mediana de días del registro al primer aporte, de las altas del periodo que ya aportaron; null si ninguna. */
  medianaDiasAlPrimerAporte: number | null;
  registro: { correo: number; google: number; ambos: number };
  nuncaParticiparon: number;
  bloqueadasPorIntentos: number;
  bajasEnCurso: number;
  eliminadas: number;
  conAvisosEnElTelefono: number;
  sinPermisoDeCrear: number;
  sinPermisoDeAportar: number;
  /** Las 5 especialidades con más personas. */
  especialidades: { etiqueta: string; valor: number }[];
  especialidadesDistintas: number;
  sinEspecialidad: number;
  conOrganizacion: number;
  enfoques: { etiqueta: string; valor: number }[];
  sinEnfoque: number;
  participacion: {
    crearonCampana: number;
    seInscribieron: number;
    guardaronCampana: number;
    revisoresActivos: number;
    supervisoresActivos: number;
  };
};

const VACIO: DetallesDeUsuarios = {
  altasEnPeriodo: 0,
  activosEnPeriodo: 0,
  altasQueAportaron: 0,
  medianaDiasAlPrimerAporte: null,
  registro: { correo: 0, google: 0, ambos: 0 },
  nuncaParticiparon: 0,
  bloqueadasPorIntentos: 0,
  bajasEnCurso: 0,
  eliminadas: 0,
  conAvisosEnElTelefono: 0,
  sinPermisoDeCrear: 0,
  sinPermisoDeAportar: 0,
  especialidades: [],
  especialidadesDistintas: 0,
  sinEspecialidad: 0,
  conOrganizacion: 0,
  enfoques: [],
  sinEnfoque: 0,
  participacion: { crearonCampana: 0, seInscribieron: 0, guardaronCampana: 0, revisoresActivos: 0, supervisoresActivos: 0 },
};

/** `columna` dentro del periodo ($1 y $2 de parametrosDelPeriodo). */
const enElPeriodo = (columna: string) => condicionDePeriodo(columna, "$1", "$2");

export async function obtenerDetallesDeUsuarios(periodo: Periodo): Promise<DetallesDeUsuarios> {
  const limites = parametrosDelPeriodo(periodo);
  try {
    const [padron, activos, primerAporte, especialidades, enfoques, participacion] = await Promise.all([
      pool.query<Record<string, string>>(
        `SELECT
           COUNT(*) FILTER (WHERE ${enElPeriodo("u.created_at")}) AS altas,
           COUNT(*) FILTER (WHERE ${enElPeriodo("u.created_at")}
                              AND EXISTS (SELECT 1 FROM aportes a WHERE a.user_id = u.id)) AS altas_que_aportaron,
           COUNT(*) FILTER (WHERE u.password_hash IS NOT NULL AND u.google_id IS NULL) AS correo,
           COUNT(*) FILTER (WHERE u.password_hash IS NULL AND u.google_id IS NOT NULL) AS google,
           COUNT(*) FILTER (WHERE u.password_hash IS NOT NULL AND u.google_id IS NOT NULL) AS ambos,
           COUNT(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM aportes a WHERE a.user_id = u.id)
                              AND NOT EXISTS (SELECT 1 FROM campanas c WHERE c.creator_id = u.id)
                              AND NOT EXISTS (SELECT 1 FROM campana_inscripciones i WHERE i.usuario_id = u.id))
             AS nunca_participaron,
           COUNT(*) FILTER (WHERE u.locked_until > NOW()) AS bloqueadas,
           COUNT(*) FILTER (WHERE u.baja_solicitada_en IS NOT NULL AND u.eliminada_en IS NULL) AS bajas,
           COUNT(*) FILTER (WHERE u.eliminada_en IS NOT NULL) AS eliminadas,
           COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM push_suscripciones p WHERE p.usuario_id = u.id)) AS con_push,
           COUNT(*) FILTER (WHERE NOT ${condicionDeRol("u", "'creador'")}) AS sin_crear,
           COUNT(*) FILTER (WHERE NOT ${condicionDeRol("u", "'aportador'")}) AS sin_aportar,
           COUNT(*) FILTER (WHERE btrim(COALESCE(u.specialty, '')) = '') AS sin_especialidad,
           COUNT(DISTINCT lower(btrim(u.specialty))) FILTER (WHERE btrim(COALESCE(u.specialty, '')) <> '')
             AS especialidades_distintas,
           COUNT(*) FILTER (WHERE btrim(COALESCE(u.organizacion, '')) <> '') AS con_organizacion,
           COUNT(*) FILTER (WHERE u.enfoque IS NULL) AS sin_enfoque
         FROM usuarios u`,
        limites,
      ),
      pool.query<{ n: string }>(
        `SELECT COUNT(DISTINCT id) AS n FROM (
           SELECT user_id AS id FROM aportes WHERE user_id IS NOT NULL AND ${enElPeriodo("submitted_at")}
           UNION SELECT creator_id FROM campanas WHERE ${enElPeriodo("created_at")}
           UNION SELECT usuario_id FROM campana_inscripciones WHERE ${enElPeriodo("aceptada_en")}
           UNION SELECT usuario_id FROM sessions WHERE ${enElPeriodo("created_at")}
         ) x`,
        limites,
      ),
      pool.query<{ mediana: string | null }>(
        `SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM p.primero - u.created_at) / 86400) AS mediana
         FROM usuarios u
         JOIN (SELECT user_id, MIN(submitted_at) AS primero FROM aportes WHERE user_id IS NOT NULL GROUP BY 1) p
           ON p.user_id = u.id
         WHERE ${enElPeriodo("u.created_at")}`,
        limites,
      ),
      pool.query<{ nombre: string; n: string }>(
        `SELECT MIN(btrim(specialty)) AS nombre, COUNT(*) AS n
         FROM usuarios
         WHERE btrim(COALESCE(specialty, '')) <> ''
         GROUP BY lower(btrim(specialty))
         ORDER BY n DESC, nombre
         LIMIT 5`,
      ),
      pool.query<{ nombre: string; n: string }>(
        `SELECT e.nombre, COUNT(u.id) AS n
         FROM enfoques e LEFT JOIN usuarios u ON u.enfoque = e.clave
         WHERE e.activo
         GROUP BY e.nombre, e.orden
         ORDER BY e.orden`,
      ),
      pool.query<Record<string, string>>(
        `SELECT
           (SELECT COUNT(DISTINCT creator_id) FROM campanas WHERE ${enElPeriodo("created_at")}) AS crearon,
           (SELECT COUNT(DISTINCT usuario_id) FROM campana_inscripciones WHERE ${enElPeriodo("aceptada_en")}) AS inscritos,
           (SELECT COUNT(DISTINCT usuario_id) FROM campanas_guardadas WHERE ${enElPeriodo("created_at")}) AS guardaron,
           (SELECT COUNT(DISTINCT first_pass_by_user_id) FROM aportes
             WHERE first_pass_by_user_id IS NOT NULL AND ${enElPeriodo("reviewed_at")}) AS revisores,
           (SELECT COUNT(DISTINCT actor_id) FROM audit_log
             WHERE accion = 'supervision.dictaminar' AND actor_tipo = 'usuario' AND ${enElPeriodo("created_at")}) AS supervisores`,
        limites,
      ),
    ]);

    const p = padron.rows[0] ?? {};
    const n = (v: string | undefined) => Number(v ?? 0);
    const q = participacion.rows[0] ?? {};
    const mediana = primerAporte.rows[0]?.mediana;
    return {
      altasEnPeriodo: n(p.altas),
      activosEnPeriodo: n(activos.rows[0]?.n),
      altasQueAportaron: n(p.altas_que_aportaron),
      medianaDiasAlPrimerAporte: mediana === null || mediana === undefined ? null : Math.round(Number(mediana) * 10) / 10,
      registro: { correo: n(p.correo), google: n(p.google), ambos: n(p.ambos) },
      nuncaParticiparon: n(p.nunca_participaron),
      bloqueadasPorIntentos: n(p.bloqueadas),
      bajasEnCurso: n(p.bajas),
      eliminadas: n(p.eliminadas),
      conAvisosEnElTelefono: n(p.con_push),
      sinPermisoDeCrear: n(p.sin_crear),
      sinPermisoDeAportar: n(p.sin_aportar),
      especialidades: especialidades.rows.map((r) => ({ etiqueta: r.nombre, valor: n(r.n) })),
      especialidadesDistintas: n(p.especialidades_distintas),
      sinEspecialidad: n(p.sin_especialidad),
      conOrganizacion: n(p.con_organizacion),
      enfoques: enfoques.rows.map((r) => ({ etiqueta: r.nombre, valor: n(r.n) })),
      sinEnfoque: n(p.sin_enfoque),
      participacion: {
        crearonCampana: n(q.crearon),
        seInscribieron: n(q.inscritos),
        guardaronCampana: n(q.guardaron),
        revisoresActivos: n(q.revisores),
        supervisoresActivos: n(q.supervisores),
      },
    };
  } catch (error) {
    console.error("Error obteniendo los detalles del tablero de usuarios", error);
    return VACIO;
  }
}
