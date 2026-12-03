// Datos nuevos del tablero /sistema/campanas/dashboard (2026-11-30, a pedido del usuario: de lo general a lo específico
// y "agrega todo lo que propones"). Van aparte de obtenerDashboardDeCampanas (lib/campanas/sistema.ts) porque esa
// también la usa el inicio del panel (/sistema), que no los necesita.
// Ojo: no verifica la sesión raíz; depende de la página (exigirSesionRoot), que llama antes a obtenerDashboardDeCampanas.
//
// De dónde sale cada dato:
//   - Del periodo: campañas creadas (campanas.created_at), aportes y participantes únicos (aportes.submitted_at; una
//     persona con cuenta, un correo o un dispositivo anónimo), dictámenes (campana_supervisores.created_at, aceptada o
//     rechazada; por_superusuario distingue los tuyos), mediana del envío a revisión al dictamen (en_revision_desde;
//     los dictámenes de antes del 2026-11-13 no la tienen), inscripciones (campana_inscripciones.aceptada_en) y
//     campañas guardadas (campanas_guardadas.created_at).
//   - De hoy: en revisión y la que más espera (en_revision_desde), campañas
//     con reportes de campaña pendientes (reportes tipo 'campana'), datos abiertos (campana_datos_abiertos.estado) y
//     cómo son las activas (propósito, ubicación, organización, aportes sin cuenta, revisor aceptado, checklists y
//     etiquetas), y los 5 creadores con más campañas (sin borradores).

import { pool } from "@/lib/db";
import type { Periodo } from "@/lib/periodo";
import { PROPOSITOS } from "@/lib/campanas/proposito";
import {
  condicionDePeriodo,
  parametrosDelPeriodo,
  serieDeTiempo,
  type SerieDeTiempo,
} from "@/lib/series-de-tiempo";

type Conteo = { etiqueta: string; valor: number };

export type DetallesDeCampanas = {
  creadasEnPeriodo: number;
  aportesEnPeriodo: number;
  participantesEnPeriodo: number;
  /** Campañas creadas por día, semana, mes o año del periodo; null si falló. */
  creadas: SerieDeTiempo | null;
  enRevision: { total: number; laQueMasEspera: { id: string; nombre: string; esperaEnSegundos: number } | null };
  dictamenes: {
    aceptadasPorSupervisores: number;
    rechazadasPorSupervisores: number;
    aceptadasPorTi: number;
    rechazadasPorTi: number;
    /** Mediana en horas del envío a revisión al dictamen; null si ningún dictamen del periodo la tiene. */
    medianaEnHoras: number | null;
  };
  conReportesPendientes: number;
  datosAbiertos: { porDecidir: number; publicadas: number; noPublicadas: number };
  activas: {
    porProposito: Conteo[];
    ubicacion: {
      estados: { estado: string; valor: number; municipios: { municipio: string | null; valor: number }[] }[];
      todoElPais: number;
      sinUbicacion: number;
    };
    conOrganizacion: number;
    aceptanSinCuenta: number;
    conRevisor: number;
    conChecklists: number;
    conEtiquetas: number;
  };
  participacion: { inscripciones: number; personasInscritas: number; guardadas: number };
  creadores: { id: string; nombre: string; campanas: number; activas: number }[];
};

const VACIO: DetallesDeCampanas = {
  creadasEnPeriodo: 0,
  aportesEnPeriodo: 0,
  participantesEnPeriodo: 0,
  creadas: null,
  enRevision: { total: 0, laQueMasEspera: null },
  dictamenes: {
    aceptadasPorSupervisores: 0,
    rechazadasPorSupervisores: 0,
    aceptadasPorTi: 0,
    rechazadasPorTi: 0,
    medianaEnHoras: null,
  },
  conReportesPendientes: 0,
  datosAbiertos: { porDecidir: 0, publicadas: 0, noPublicadas: 0 },
  activas: {
    porProposito: [],
    ubicacion: { estados: [], todoElPais: 0, sinUbicacion: 0 },
    conOrganizacion: 0,
    aceptanSinCuenta: 0,
    conRevisor: 0,
    conChecklists: 0,
    conEtiquetas: 0,
  },
  participacion: { inscripciones: 0, personasInscritas: 0, guardadas: 0 },
  creadores: [],
};

const enElPeriodo = (columna: string) => condicionDePeriodo(columna, "$1", "$2");
const NOMBRE_DE_PROPOSITO = new Map<string, string>(PROPOSITOS.map((p) => [p.valor, p.etiqueta]));

export async function obtenerDetallesDeCampanas(periodo: Periodo): Promise<DetallesDeCampanas> {
  const limites = parametrosDelPeriodo(periodo);
  const n = (v: unknown) => Number(v ?? 0);
  try {
    const [generales, creadas, revision, dictamenes, activas, propositos, ubicacion, creadores] = await Promise.all([
      pool.query<Record<string, string>>(
        `SELECT
           (SELECT COUNT(*) FROM campanas WHERE ${enElPeriodo("created_at")}) AS creadas,
           (SELECT COUNT(*) FROM aportes WHERE ${enElPeriodo("submitted_at")}) AS aportes,
           (SELECT COUNT(DISTINCT COALESCE(user_id::text, participant_email, anonimo_id)) FROM aportes
             WHERE ${enElPeriodo("submitted_at")}) AS participantes,
           (SELECT COUNT(DISTINCT campana_id) FROM reportes WHERE tipo = 'campana' AND estado = 'pendiente') AS reportadas,
           (SELECT COUNT(*) FROM campana_datos_abiertos WHERE estado = 'pendiente') AS datos_por_decidir,
           (SELECT COUNT(*) FROM campana_datos_abiertos WHERE estado = 'publicada') AS datos_publicadas,
           (SELECT COUNT(*) FROM campana_datos_abiertos WHERE estado = 'no_publicada') AS datos_no_publicadas,
           (SELECT COUNT(*) FROM campana_inscripciones WHERE ${enElPeriodo("aceptada_en")}) AS inscripciones,
           (SELECT COUNT(DISTINCT usuario_id) FROM campana_inscripciones WHERE ${enElPeriodo("aceptada_en")}) AS inscritos,
           (SELECT COUNT(*) FROM campanas_guardadas WHERE ${enElPeriodo("created_at")}) AS guardadas`,
        limites,
      ),
      serieDeTiempo({ fuente: `SELECT created_at AS t, 'creadas' AS s FROM campanas`, series: ["creadas"], periodo }).catch(
        () => null,
      ),
      pool.query<{ total: string; id: number | null; nombre: string | null; espera: string | null }>(
        `SELECT (SELECT COUNT(*) FROM campanas WHERE status = 'en_revision') AS total, c.id, c.name AS nombre,
                EXTRACT(EPOCH FROM NOW() - c.en_revision_desde) AS espera
         FROM (SELECT 1) uno
         LEFT JOIN LATERAL (
           SELECT id, name, COALESCE(en_revision_desde, updated_at) AS en_revision_desde FROM campanas
           WHERE status = 'en_revision' ORDER BY COALESCE(en_revision_desde, updated_at) LIMIT 1
         ) c ON true`,
      ),
      pool.query<Record<string, string | null>>(
        `SELECT
           COUNT(*) FILTER (WHERE accion = 'aceptada' AND NOT por_superusuario) AS acep_sup,
           COUNT(*) FILTER (WHERE accion = 'rechazada' AND NOT por_superusuario) AS rech_sup,
           COUNT(*) FILTER (WHERE accion = 'aceptada' AND por_superusuario) AS acep_root,
           COUNT(*) FILTER (WHERE accion = 'rechazada' AND por_superusuario) AS rech_root,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM created_at - en_revision_desde) / 3600)
             FILTER (WHERE en_revision_desde IS NOT NULL) AS mediana
         FROM campana_supervisores
         WHERE accion IN ('aceptada', 'rechazada') AND ${enElPeriodo("created_at")}`,
        limites,
      ),
      pool.query<Record<string, string>>(
        `SELECT
           COUNT(*) FILTER (WHERE btrim(COALESCE(c.organizer, '')) <> '') AS con_organizacion,
           COUNT(*) FILTER (WHERE c.permite_anonimos) AS sin_cuenta,
           COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM campana_revisores r
                                          WHERE r.campana_id = c.id AND r.estado = 'aceptado')) AS con_revisor,
           COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM campana_checklists k WHERE k.campana_id = c.id)) AS con_checklists,
           COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM campana_etiquetas e WHERE e.campana_id = c.id)) AS con_etiquetas
         FROM campanas c WHERE c.status = 'activa'`,
      ),
      pool.query<{ proposito: string | null; n: string }>(
        `SELECT NULLIF(proposito, '') AS proposito, COUNT(*) AS n FROM campanas WHERE status = 'activa' GROUP BY 1`,
      ),
      pool.query<{ todo_el_pais: boolean; estado: string | null; municipio: string | null; n: string }>(
        `SELECT todo_el_pais, NULLIF(btrim(COALESCE(location_state, '')), '') AS estado,
                NULLIF(btrim(COALESCE(location_city, '')), '') AS municipio, COUNT(*) AS n
         FROM campanas WHERE status = 'activa' GROUP BY 1, 2, 3`,
      ),
      pool.query<{ id: number; nombre: string; campanas: string; activas: string }>(
        `SELECT u.id, btrim(u.nombre || ' ' || u.apellidos) AS nombre, COUNT(*) AS campanas,
                COUNT(*) FILTER (WHERE c.status = 'activa') AS activas
         FROM campanas c JOIN usuarios u ON u.id = c.creator_id
         WHERE c.status <> 'borrador'
         GROUP BY u.id, u.nombre, u.apellidos
         ORDER BY campanas DESC, activas DESC, nombre
         LIMIT 5`,
      ),
    ]);

    const g = generales.rows[0] ?? {};
    const r = revision.rows[0];
    const d = dictamenes.rows[0] ?? {};
    const a = activas.rows[0] ?? {};

    const porProposito = propositos.rows
      .map((p) => ({
        etiqueta: p.proposito ? (NOMBRE_DE_PROPOSITO.get(p.proposito) ?? p.proposito) : "Sin propósito",
        valor: n(p.n),
      }))
      .sort((x, y) => Number(x.etiqueta === "Sin propósito") - Number(y.etiqueta === "Sin propósito") || y.valor - x.valor);

    // Estados con sus municipios, del que más campañas activas tiene al que menos; "todo el estado" al final.
    const estados = new Map<string, { municipio: string | null; valor: number }[]>();
    let todoElPais = 0;
    let sinUbicacion = 0;
    for (const u of ubicacion.rows) {
      if (u.todo_el_pais) todoElPais += n(u.n);
      else if (!u.estado) sinUbicacion += n(u.n);
      else {
        const lista = estados.get(u.estado) ?? [];
        lista.push({ municipio: u.municipio, valor: n(u.n) });
        estados.set(u.estado, lista);
      }
    }

    const mediana = d.mediana;
    return {
      creadasEnPeriodo: n(g.creadas),
      aportesEnPeriodo: n(g.aportes),
      participantesEnPeriodo: n(g.participantes),
      creadas,
      enRevision: {
        total: n(r?.total),
        laQueMasEspera:
          r?.id && r.espera !== null ? { id: String(r.id), nombre: r.nombre ?? "", esperaEnSegundos: Math.max(0, n(r.espera)) } : null,
      },
      dictamenes: {
        aceptadasPorSupervisores: n(d.acep_sup),
        rechazadasPorSupervisores: n(d.rech_sup),
        aceptadasPorTi: n(d.acep_root),
        rechazadasPorTi: n(d.rech_root),
        medianaEnHoras: mediana === null || mediana === undefined ? null : Math.round(Number(mediana) * 10) / 10,
      },
      conReportesPendientes: n(g.reportadas),
      datosAbiertos: {
        porDecidir: n(g.datos_por_decidir),
        publicadas: n(g.datos_publicadas),
        noPublicadas: n(g.datos_no_publicadas),
      },
      activas: {
        porProposito,
        ubicacion: {
          estados: [...estados]
            .map(([estado, municipios]) => ({
              estado,
              valor: municipios.reduce((s, m) => s + m.valor, 0),
              municipios: municipios.sort(
                (x, y) =>
                  Number(x.municipio === null) - Number(y.municipio === null) ||
                  y.valor - x.valor ||
                  (x.municipio ?? "").localeCompare(y.municipio ?? "", "es"),
              ),
            }))
            .sort((x, y) => y.valor - x.valor || x.estado.localeCompare(y.estado, "es")),
          todoElPais,
          sinUbicacion,
        },
        conOrganizacion: n(a.con_organizacion),
        aceptanSinCuenta: n(a.sin_cuenta),
        conRevisor: n(a.con_revisor),
        conChecklists: n(a.con_checklists),
        conEtiquetas: n(a.con_etiquetas),
      },
      participacion: { inscripciones: n(g.inscripciones), personasInscritas: n(g.inscritos), guardadas: n(g.guardadas) },
      creadores: creadores.rows.map((c) => ({
        id: String(c.id),
        nombre: c.nombre,
        campanas: n(c.campanas),
        activas: n(c.activas),
      })),
    };
  } catch (error) {
    console.error("Error obteniendo los detalles del tablero de campañas", error);
    return VACIO;
  }
}
