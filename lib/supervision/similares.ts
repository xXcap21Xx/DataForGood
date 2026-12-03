// Campañas similares (2026-11-04, a pedido del usuario): al revisar una campaña, la supervisión ve las
// que se le parecen en el sistema y decide si se acepta o se rechaza; si la rechaza por eso, tiene que
// explicar el motivo (MOTIVO_CAMPANA_SIMILAR de lib/reportes/motivos.ts). Desde el 2026-11-07 no solo por
// temática: también subtemática, nombre, descripción y tipos de dato; con un índice de similitud en porcentaje
// que considera siete aspectos (lib/supervision/parecido.ts), de la más parecida a la menos. Solo activas,
// programadas (aceptada) y finalizadas (2026-11-07, decisión del
// usuario): ni pausadas, ni en revisión. Lo leen GET /api/campanas/[id]/similares (supervisor) y
// /supervisar/[campaignId] (SuperUsuario, en el servidor); se muestra en components/supervision/CampanasSimilares.

import { pool } from "@/lib/db";
import { columnasCalculadas, columnaDeTipos } from "@/lib/campanas/tipos-de-campana";
import { camposDelBanner } from "@/lib/campanas/banner-predeterminado";
import { esCoincidenciaUtil, medirSimilitud, type Similitud } from "@/lib/supervision/parecido";

/** Cuántas se muestran; `total` dice cuántas hay. Las más parecidas van primero. */
export const MAXIMO_DE_SIMILARES = 12;

/** Estados que salen, en el orden en que se muestran a igual parecido. */
const ESTADOS_SIMILARES = ["activa", "aceptada", "finalizada"];

export type CampanaSimilar = {
  id: string;
  name: string;
  status: "activa" | "aceptada" | "finalizada";
  tematica: string;
  /** Subtemáticas de la campaña, por nombre. */
  etiquetas: string[];
  /** Qué tanto se parece a la campaña en revisión, con desglose por aspecto. */
  similitud: Similitud;
  description: string;
  proposito: string | null;
  propositoOtro: string | null;
  creatorName: string;
  organizer: string;
  todoElPais: boolean;
  locationState: string;
  locationCity: string;
  dataTypes: string[];
  startDate: string | null;
  endDate: string | null;
  approvedContributions: number;
  goalContributions: number;
  bannerVersion?: string;
  bannerScale: number;
  bannerPositionX: number;
  bannerPositionY: number;
};

export type CampanasSimilares = { tematica: string; total: number; campanas: CampanaSimilar[] };

/** Las subtemáticas de la fila `c`, por nombre (también las pendientes: la supervisión las ve). */
const COLUMNA_DE_ETIQUETAS = `(SELECT COALESCE(jsonb_agg(e.nombre ORDER BY e.nombre), '[]'::jsonb)
    FROM campana_etiquetas ce JOIN etiquetas e ON e.id = ce.etiqueta_id
    WHERE ce.campana_id = c.id) AS etiquetas`;

function listaDeTexto(valor: unknown): string[] {
  return Array.isArray(valor) ? valor.map(String) : [];
}

/** Las que se parecen a una campaña en revisión; null si no existe. Fuera de revisión, ninguna. */
export async function obtenerCampanasSimilares(campanaId: string | number): Promise<CampanasSimilares | null> {
  const actual = await pool.query(
    `SELECT c.status, c.name, c.description, c.proposito, c.proposito_otro, c.todo_el_pais, c.location_state, c.location_city,
            COALESCE(NULLIF(c.tematica, ''), c.tag, '') AS tematica,
            ${COLUMNA_DE_ETIQUETAS}, ${columnaDeTipos("c")}
     FROM campanas c WHERE c.id = $1 LIMIT 1`,
    [campanaId],
  );
  if (actual.rowCount === 0) return null;
  const fila = actual.rows[0];
  const tematica = String(fila.tematica ?? "");
  if (fila.status !== "en_revision") return { tematica, total: 0, campanas: [] };
  const enRevision = {
    tematica,
    name: String(fila.name ?? ""),
    description: String(fila.description ?? ""),
    proposito: fila.proposito ? String(fila.proposito) : null,
    propositoOtro: fila.proposito_otro ? String(fila.proposito_otro) : null,
    etiquetas: listaDeTexto(fila.etiquetas),
    dataTypes: listaDeTexto(fila.data_types),
    todoElPais: Boolean(fila.todo_el_pais),
    locationState: String(fila.location_state ?? ""),
    locationCity: String(fila.location_city ?? ""),
  };

  const { rows } = await pool.query(
    `SELECT c.id, c.name, c.status, c.description, c.proposito, c.proposito_otro, c.creator_name, c.organizer, c.todo_el_pais,
            c.banner_path, c.updated_at, c.banner_scale, c.banner_position_x, c.banner_position_y,
            c.location_state, c.location_city, c.goal_contributions,
            COALESCE(NULLIF(c.tematica, ''), c.tag, '') AS tematica,
            to_char(c.start_date, 'YYYY-MM-DD') AS inicio, to_char(c.end_date, 'YYYY-MM-DD') AS fin,
            ${COLUMNA_DE_ETIQUETAS}, ${columnasCalculadas("c")}
     FROM campanas c
     WHERE c.id <> $1 AND c.status = ANY($2::text[])
     ORDER BY c.created_at DESC`,
    [campanaId, ESTADOS_SIMILARES],
  );

  const parecidas = rows
    .map((row) => {
      const campana: Omit<CampanaSimilar, "similitud"> = {
        id: String(row.id),
        name: String(row.name ?? ""),
        status: String(row.status ?? "") as CampanaSimilar["status"],
        tematica: String(row.tematica ?? ""),
        etiquetas: listaDeTexto(row.etiquetas),
        description: String(row.description ?? ""),
        proposito: row.proposito ? String(row.proposito) : null,
        propositoOtro: row.proposito_otro ? String(row.proposito_otro) : null,
        creatorName: String(row.creator_name ?? ""),
        organizer: String(row.organizer ?? ""),
        todoElPais: Boolean(row.todo_el_pais),
        locationState: String(row.location_state ?? ""),
        locationCity: String(row.location_city ?? ""),
        dataTypes: listaDeTexto(row.data_types),
        startDate: row.inicio ?? null,
        endDate: row.fin ?? null,
        approvedContributions: Number(row.approved_contributions ?? 0),
        goalContributions: Number(row.goal_contributions ?? 0),
        ...camposDelBanner(row),
      };
      return { ...campana, similitud: medirSimilitud(enRevision, campana) };
    })
    .filter((campana) => esCoincidenciaUtil(campana.similitud))
    // Sort estable: a igual índice y estado, siguen de la más reciente a la más vieja.
    .sort(
      (a, b) =>
        b.similitud.indice - a.similitud.indice ||
        ESTADOS_SIMILARES.indexOf(a.status) - ESTADOS_SIMILARES.indexOf(b.status),
    );

  return {
    tematica,
    total: parecidas.length,
    campanas: parecidas.slice(0, MAXIMO_DE_SIMILARES),
  };
}
