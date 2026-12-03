// GET /api/campanas/[id]/similares — las campañas que se parecen a una en revisión, para decidir si se acepta
// o se rechaza (2026-11-04, lib/supervision/similares.ts). Desde el 2026-11-28 cada una trae su índice de
// similitud (`similitud`: índice y porcentaje de temática, título y descripción). Solo el rol de supervisor; el SuperUsuario
// las lee en el servidor, en /supervisar/[campaignId]. El supervisor debe poder ver la campaña en revisión.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { obtenerCampanasSimilares } from "@/lib/supervision/similares";
import { condicionDeVisibilidad } from "@/lib/campanas/visibilidad";
import { pool } from "@/lib/db";

// GET — campañas similares a una en revisión.
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const roles = Array.isArray(user.role) ? user.role : typeof user.role === "string" ? [user.role] : [];
    if (!roles.includes("supervisor")) {
      return NextResponse.json({ error: "Solo un supervisor puede ver las campañas similares" }, { status: 403 });
    }

    const { id } = await context.params;
    if (!/^\d{1,15}$/.test(id)) return NextResponse.json({ error: "Campaña no encontrada" }, { status: 404 });
    const visibilidad = await condicionDeVisibilidad(user, "c", 2);
    const visible = await pool.query(
      `SELECT 1 FROM campanas c WHERE c.id = $1 AND c.status = 'en_revision' AND ${visibilidad.sql}`,
      [id, ...visibilidad.params],
    );
    if (visible.rowCount === 0) return NextResponse.json({ error: "Campaña no encontrada" }, { status: 404 });
    const similares = await obtenerCampanasSimilares(id);
    if (!similares) return NextResponse.json({ error: "Campaña no encontrada" }, { status: 404 });
    return NextResponse.json({ data: similares });
  } catch (error) {
    console.error("Error leyendo campañas similares", error);
    return NextResponse.json({ error: "No se pudieron cargar las campañas similares" }, { status: 500 });
  }
}
