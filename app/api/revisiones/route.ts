// GET /api/revisiones — campañas donde la persona es revisora aceptada, con conteos. Lo usa /revisiones.

import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { columnaDeTipos } from "@/lib/campanas/tipos-de-campana";
import { getSessionUser } from "@/lib/session";
import { calculateCampaignDaysRemaining, normalizeCampaignDate } from "@/lib/campaign-date";
import { camposDelBanner } from "@/lib/campanas/banner-predeterminado";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Debes iniciar sesion" }, { status: 401 });

    const result = await pool.query(
      `SELECT c.id, c.name, c.description, c.status, c.tag, c.tematica,
              c.goal_contributions, COALESCE(est.participants, 0) AS participants, COALESCE(est.current_contributions, 0) AS current_contributions,
              COALESCE(est.approved_contributions, 0) AS approved_contributions,
              c.creator_name, c.banner_path, c.updated_at, c.banner_scale, c.banner_position_x, c.banner_position_y,
              ${columnaDeTipos("c")}, c.start_date, c.end_date,
              -- Lo que le toca al revisor: solo "pendiente". Los que ya validó (espera_final)
              -- esperan al creador; los aportes propios también quedan fuera del conteo.
              (SELECT COUNT(*)::int FROM aportes a
               WHERE a.campaign_id = c.id AND a.status = 'pendiente'
                 AND a.user_id IS DISTINCT FROM cr.usuario_id) AS por_revisar,
              cr.aceptado_en
       FROM campana_revisores cr
       JOIN campanas c ON c.id = cr.campana_id
       LEFT JOIN campana_estadisticas est ON est.campana_id = c.id
       WHERE cr.usuario_id = $1 AND cr.estado = 'aceptado'
       ORDER BY cr.aceptado_en DESC`,
      [user.id]
    );

    return NextResponse.json({
      data: result.rows.map((row) => ({
        id: String(row.id),
        name: String(row.name),
        description: String(row.description ?? ""),
        status: String(row.status),
        tag: String(row.tag ?? row.tematica ?? ""),
        tematica: String(row.tematica ?? row.tag ?? ""),
        // Siempre con imagen: la suya o la de su temática (2026-11-21).
        ...camposDelBanner(row),
        goalContributions: Number(row.goal_contributions ?? 0),
        approvedContributions: Number(row.approved_contributions ?? 0),
        pendingContributions: Number(row.por_revisar ?? 0),
        participants: Number(row.participants ?? 0),
        // Para la barra de filtros de /revisiones (búsqueda por creador, tipo de dato y orden).
        currentContributions: Number(row.current_contributions ?? 0),
        creatorName: String(row.creator_name ?? ""),
        dataTypes: Array.isArray(row.data_types) ? row.data_types.map(String) : [],
        startDate: normalizeCampaignDate(row.start_date),
        endDate: normalizeCampaignDate(row.end_date),
        daysRemaining: calculateCampaignDaysRemaining(row.end_date),
      })),
    });
  } catch (error) {
    console.error("Error listando campañas del revisor", error);
    return NextResponse.json({ error: "No se pudieron cargar tus campañas de revisión" }, { status: 500 });
  }
}
