import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { apareceEnLaClasificacion } from "@/lib/gamificacion/clasificacion";
import { aparienciaDeLaCuenta, componerFiguraDeParticipante, etapaDeLaCuenta } from "@/lib/gamificacion/avatar";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const usuario = await getSessionUser();
  if (!usuario) return NextResponse.json({ error: "Debes iniciar sesión" }, { status: 401 });
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    return NextResponse.json({ error: "Participante no encontrado" }, { status: 404 });
  }
  try {
    const participanteId = Number(id);
    if (!(await apareceEnLaClasificacion(participanteId))) {
      return NextResponse.json({ error: "Participante no encontrado" }, { status: 404 });
    }
    const [etapa, apariencia] = await Promise.all([
      etapaDeLaCuenta(participanteId),
      aparienciaDeLaCuenta(participanteId),
    ]);
    const imagen = await componerFiguraDeParticipante(etapa, apariencia);
    if (!imagen) return NextResponse.json({ error: "El avatar aún no tiene imágenes" }, { status: 404 });
    return new NextResponse(new Uint8Array(imagen), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Error armando el avatar del participante", error);
    return NextResponse.json({ error: "No se pudo mostrar el avatar" }, { status: 500 });
  }
}
