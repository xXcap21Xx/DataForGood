// GET /api/avatar/retrato?v=<versión> — retrato de la cuenta propia para Inicio (2026-11-29): cabeza y hombros del
// avatar de frente, armado con sus capas (WebP de 128 px). Solo la persona ve su avatar (decisión del 25 nov).
// La versión (lib/gamificacion/avatar.ts, versionDelAvatar) cambia con el render, la etapa y la apariencia.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { aparienciaDeLaCuenta, componerRetrato, etapaDeLaCuenta } from "@/lib/gamificacion/avatar";

export async function GET() {
  const usuario = await getSessionUser();
  if (!usuario) return NextResponse.json({ error: "Debes iniciar sesion" }, { status: 401 });
  try {
    const [etapa, apariencia] = await Promise.all([etapaDeLaCuenta(usuario.id), aparienciaDeLaCuenta(usuario.id)]);
    const imagen = await componerRetrato(etapa, apariencia);
    if (!imagen) return NextResponse.json({ error: "El avatar aún no tiene imágenes" }, { status: 404 });
    return new NextResponse(new Uint8Array(imagen), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Error armando el retrato del avatar", error);
    return NextResponse.json({ error: "No se pudo armar el retrato" }, { status: 500 });
  }
}
