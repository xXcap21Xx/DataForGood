// Datos nuevos del tablero /aportes/dashboard (2026-11-30, a pedido del usuario: de lo general a lo específico y "agrega
// todo lo que propones"). Van aparte de obtenerDashboardDeAportes (lib/aportes/dashboard.ts) porque esa también la usa
// el inicio del panel (/sistema), que no los necesita.
// Ojo: no verifica la sesión raíz; la página llama antes a obtenerDashboardDeAportes, que sí la exige.
//
// De dónde sale cada dato:
//   - Aportes del periodo: enviados en él (aportes.submitted_at), como el resto del tablero. Con cuenta = user_id; sin
//     cuenta = el resto; por enlace público = enlace_id.
//   - Revisión del periodo: aportes DECIDIDOS en él (reviewed_at). Quién decidió: con first_pass_by_user_id fue un
//     revisor; sin él, quien creó la campaña. Calificación: 1 a 5 estrellas (aportes.calificacion).
//   - Cola de hoy: pendiente y espera_final, sin importar el periodo.
//   - Cuándo llegan: día de la semana y hora en la hora de Tepic (ZONA_DE_CAMPANAS).
//   - Personas: una persona con cuenta, un correo o un dispositivo sin cuenta (como en las campañas). "Primera vez":
//     su primer aporte de toda la plataforma cae en el periodo.
//   - Espacio: archivos sin borrar (archivos.tamano_bytes), de hoy.

import { pool } from "@/lib/db";
import { ZONA_DE_CAMPANAS } from "@/lib/fecha-de-tepic";
import type { Periodo } from "@/lib/periodo";
import { condicionDePeriodo, parametrosDelPeriodo } from "@/lib/series-de-tiempo";

type Conteo = { etiqueta: string; valor: number };

export type DetallesDeAportes = {
  origen: { conCuenta: number; sinCuenta: number; porEnlace: number };
  revision: {
    porCreador: number;
    porRevisor: number;
    /** Mediana en horas del envío a la decisión; null si no se decidió ninguno en el periodo. */
    medianaEnHoras: number | null;
    calificados: number;
    /** Promedio de estrellas con un decimal; null sin calificados. */
    promedio: number | null;
    /** De 5 a 1 estrellas. */
    estrellas: Conteo[];
  };
  cola: { masViejoEnSegundos: number | null; conMasDe7Dias: number };
  conChecklist: number;
  espacioEnBytes: number;
  /** De lunes a domingo. */
  porDia: Conteo[];
  /** Madrugada, mañana, tarde y noche. */
  porFranja: Conteo[];
  /** La hora con más aportes ("13:00"); null sin aportes. */
  horaPico: { hora: string; valor: number } | null;
  moderacion: { conReportesPendientes: number; inapropiados: number; editados: number };
  personas: { total: number; primeraVez: number; aportes: number };
  masAportan: { id: string | null; nombre: string; aportes: number; aprobados: number }[];
};

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const FRANJAS = [
  { etiqueta: "Madrugada (0 a 6 h)", desde: 0, hasta: 5 },
  { etiqueta: "Mañana (6 a 12 h)", desde: 6, hasta: 11 },
  { etiqueta: "Tarde (12 a 18 h)", desde: 12, hasta: 17 },
  { etiqueta: "Noche (18 a 24 h)", desde: 18, hasta: 23 },
];

const VACIO: DetallesDeAportes = {
  origen: { conCuenta: 0, sinCuenta: 0, porEnlace: 0 },
  revision: { porCreador: 0, porRevisor: 0, medianaEnHoras: null, calificados: 0, promedio: null, estrellas: [] },
  cola: { masViejoEnSegundos: null, conMasDe7Dias: 0 },
  conChecklist: 0,
  espacioEnBytes: 0,
  porDia: [],
  porFranja: [],
  horaPico: null,
  moderacion: { conReportesPendientes: 0, inapropiados: 0, editados: 0 },
  personas: { total: 0, primeraVez: 0, aportes: 0 },
  masAportan: [],
};

const enElPeriodo = (columna: string) => condicionDePeriodo(columna, "$1", "$2");
const PERSONA = `COALESCE(a.user_id::text, a.participant_email, a.anonimo_id)`;
const EN_REVISION = `a.status IN ('pendiente', 'espera_final')`;

export async function obtenerDetallesDeAportes(periodo: Periodo): Promise<DetallesDeAportes> {
  const limites = parametrosDelPeriodo(periodo);
  const n = (v: unknown) => Number(v ?? 0);
  try {
    const [generales, revision, estrellas, horas, personas, masAportan] = await Promise.all([
      pool.query<Record<string, string | null>>(
        `SELECT
           (SELECT COUNT(*) FROM aportes a WHERE ${enElPeriodo("a.submitted_at")} AND a.user_id IS NOT NULL) AS con_cuenta,
           (SELECT COUNT(*) FROM aportes a WHERE ${enElPeriodo("a.submitted_at")} AND a.user_id IS NULL) AS sin_cuenta,
           (SELECT COUNT(*) FROM aportes a WHERE ${enElPeriodo("a.submitted_at")} AND a.enlace_id IS NOT NULL) AS por_enlace,
           (SELECT EXTRACT(EPOCH FROM NOW() - MIN(a.submitted_at)) FROM aportes a WHERE ${EN_REVISION}) AS mas_viejo,
           (SELECT COUNT(*) FROM aportes a WHERE ${EN_REVISION} AND a.submitted_at < NOW() - INTERVAL '7 days') AS mas_de_7,
           (SELECT COUNT(DISTINCT r.aporte_id) FROM aportes a JOIN aporte_respuestas r ON r.aporte_id = a.id
             WHERE ${enElPeriodo("a.submitted_at")}) AS con_checklist,
           (SELECT COALESCE(SUM(tamano_bytes), 0) FROM archivos WHERE borrado_en IS NULL) AS espacio,
           (SELECT COUNT(DISTINCT r.aporte_id) FROM reportes r WHERE r.tipo = 'aporte' AND r.estado = 'pendiente') AS reportados,
           (SELECT COUNT(*) FROM aportes WHERE inapropiado) AS inapropiados,
           (SELECT COUNT(*) FROM aportes WHERE contenido_version > 1) AS editados`,
        limites,
      ),
      pool.query<Record<string, string | null>>(
        `SELECT COUNT(*) FILTER (WHERE a.first_pass_by_user_id IS NULL) AS por_creador,
                COUNT(*) FILTER (WHERE a.first_pass_by_user_id IS NOT NULL) AS por_revisor,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM a.reviewed_at - a.submitted_at) / 3600) AS mediana
         FROM aportes a
         WHERE a.status IN ('aceptado', 'rechazado') AND a.reviewed_at IS NOT NULL AND ${enElPeriodo("a.reviewed_at")}`,
        limites,
      ),
      pool.query<{ calificacion: number; n: string }>(
        `SELECT a.calificacion, COUNT(*) AS n FROM aportes a
         WHERE a.calificacion BETWEEN 1 AND 5 AND a.reviewed_at IS NOT NULL AND ${enElPeriodo("a.reviewed_at")}
         GROUP BY 1`,
        limites,
      ),
      pool.query<{ dia: number; hora: number; n: string }>(
        `SELECT EXTRACT(ISODOW FROM a.submitted_at AT TIME ZONE '${ZONA_DE_CAMPANAS}')::int AS dia,
                EXTRACT(HOUR FROM a.submitted_at AT TIME ZONE '${ZONA_DE_CAMPANAS}')::int AS hora, COUNT(*) AS n
         FROM aportes a WHERE ${enElPeriodo("a.submitted_at")} GROUP BY 1, 2`,
        limites,
      ),
      pool.query<{ personas: string; primera_vez: string; aportes: string }>(
        `WITH del_periodo AS (
           SELECT ${PERSONA} AS persona, COUNT(*) AS n FROM aportes a WHERE ${enElPeriodo("a.submitted_at")} GROUP BY 1
         ),
         primeros AS (
           SELECT ${PERSONA} AS persona, MIN(a.submitted_at) AS primero FROM aportes a GROUP BY 1
         )
         SELECT COUNT(*) AS personas,
                COUNT(*) FILTER (WHERE ${enElPeriodo("p.primero")}) AS primera_vez,
                COALESCE(SUM(d.n), 0) AS aportes
         FROM del_periodo d JOIN primeros p ON p.persona = d.persona`,
        limites,
      ),
      // Con cuenta, su nombre y su ficha; sin cuenta, solo "Sin cuenta" (el SuperUsuario no ve correos).
      pool.query<{ usuario_id: number | null; nombre: string | null; aportes: string; aprobados: string }>(
        `SELECT a.user_id AS usuario_id, btrim(MIN(u.nombre) || ' ' || MIN(u.apellidos)) AS nombre, COUNT(*) AS aportes,
                COUNT(*) FILTER (WHERE a.status = 'aceptado') AS aprobados
         FROM aportes a LEFT JOIN usuarios u ON u.id = a.user_id
         WHERE ${enElPeriodo("a.submitted_at")}
         GROUP BY ${PERSONA}, a.user_id
         ORDER BY aportes DESC, aprobados DESC
         LIMIT 5`,
        limites,
      ),
    ]);

    const g = generales.rows[0] ?? {};
    const r = revision.rows[0] ?? {};

    const porEstrella = new Map(estrellas.rows.map((e) => [Number(e.calificacion), n(e.n)]));
    const calificados = [...porEstrella.values()].reduce((s, v) => s + v, 0);
    const suma = [...porEstrella].reduce((s, [k, v]) => s + k * v, 0);

    const porDia = DIAS.map((etiqueta) => ({ etiqueta, valor: 0 }));
    const porHora = Array.from({ length: 24 }, () => 0);
    for (const h of horas.rows) {
      if (h.dia >= 1 && h.dia <= 7) porDia[h.dia - 1].valor += n(h.n);
      if (h.hora >= 0 && h.hora <= 23) porHora[h.hora] += n(h.n);
    }
    const pico = porHora.reduce((mejor, v, i) => (v > porHora[mejor] ? i : mejor), 0);

    const p = personas.rows[0];
    const mediana = r.mediana;
    const masViejo = g.mas_viejo;
    return {
      origen: { conCuenta: n(g.con_cuenta), sinCuenta: n(g.sin_cuenta), porEnlace: n(g.por_enlace) },
      revision: {
        porCreador: n(r.por_creador),
        porRevisor: n(r.por_revisor),
        medianaEnHoras: mediana === null || mediana === undefined ? null : Number(mediana),
        calificados,
        promedio: calificados > 0 ? Math.round((suma / calificados) * 10) / 10 : null,
        estrellas: [5, 4, 3, 2, 1].map((k) => ({
          etiqueta: `${k} ${k === 1 ? "estrella" : "estrellas"}`,
          valor: porEstrella.get(k) ?? 0,
        })),
      },
      cola: {
        masViejoEnSegundos: masViejo === null || masViejo === undefined ? null : Math.max(0, Number(masViejo)),
        conMasDe7Dias: n(g.mas_de_7),
      },
      conChecklist: n(g.con_checklist),
      espacioEnBytes: n(g.espacio),
      porDia,
      porFranja: FRANJAS.map((f) => ({
        etiqueta: f.etiqueta,
        valor: porHora.slice(f.desde, f.hasta + 1).reduce((s, v) => s + v, 0),
      })),
      horaPico: porHora[pico] > 0 ? { hora: `${pico}:00`, valor: porHora[pico] } : null,
      moderacion: { conReportesPendientes: n(g.reportados), inapropiados: n(g.inapropiados), editados: n(g.editados) },
      personas: { total: n(p?.personas), primeraVez: n(p?.primera_vez), aportes: n(p?.aportes) },
      masAportan: masAportan.rows.map((m) => ({
        id: m.usuario_id === null ? null : String(m.usuario_id),
        nombre: m.usuario_id === null ? "Sin cuenta" : m.nombre || `Usuario #${m.usuario_id}`,
        aportes: n(m.aportes),
        aprobados: n(m.aprobados),
      })),
    };
  } catch (error) {
    console.error("Error obteniendo los detalles del tablero de aportes", error);
    return VACIO;
  }
}
