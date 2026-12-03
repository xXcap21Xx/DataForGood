// GET /api/supervision/alcance (2026-11-28): las temáticas que supervisa la cuenta con rol de supervisor y de dónde
// salen (su especialidad o ninguna; lib/supervision/alcance-tematico.ts). Lo lee
// /supervision/campanas para el aviso de arriba (components/supervision/AvisoDeAlcance).

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { alcanceDelSupervisor } from "@/lib/supervision/alcance-tematico";

// GET — { data: { fuente, especialidad, tematicas } }.
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    if (!user.role.includes("supervisor")) {
      return NextResponse.json({ error: "Solo un supervisor tiene alcance de supervisión" }, { status: 403 });
    }
    return NextResponse.json({ data: await alcanceDelSupervisor(Number(user.id)) });
  } catch (error) {
    console.error("Error leyendo el alcance de supervisión", error);
    return NextResponse.json({ error: "No se pudo leer el alcance de supervisión" }, { status: 500 });
  }
}
