// /api/avatar — el avatar de la cuenta propia (2026-11-29): «Cómo te ves» y lo que lleva puesto.
//   GET: etapa, apariencia, opciones (cuerpos, tonos, peinados por cuerpo), objetos que tiene y URL del retrato.
//   PUT: { cuerpo?, piel?, peinado?, equipar?: { ranura, objeto: clave | null, pose? } }; responde lo mismo que GET.
// Solo la persona ve y cambia su avatar (decisión del 25 nov). Lógica en lib/gamificacion/avatar.ts.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { CUERPOS, PEINADOS, TONOS_DE_PIEL, leerManifiesto } from "@/lib/gamificacion/avatar-capas";
import {
  aparienciaDeLaCuenta,
  etapaDeLaCuenta,
  guardarAvatar,
  objetosDeLaCuenta,
  versionDelAvatar,
  type CambiosDelAvatar,
} from "@/lib/gamificacion/avatar";
import { POSES_DE_MANO, RANURAS_DE_OBJETO } from "@/lib/gamificacion/objetos-avatar";

async function estado(usuarioId: number | string) {
  const [etapa, apariencia, objetos, manifiesto] = await Promise.all([
    etapaDeLaCuenta(usuarioId),
    aparienciaDeLaCuenta(usuarioId),
    objetosDeLaCuenta(usuarioId),
    leerManifiesto(),
  ]);
  return {
    etapa,
    apariencia,
    opciones: { cuerpos: CUERPOS, pieles: TONOS_DE_PIEL, peinados: PEINADOS, ranuras: RANURAS_DE_OBJETO, poses: POSES_DE_MANO },
    objetos,
    // Sin basePath, como la foto de perfil: quien la pinta le antepone BASE_PATH.
    retrato: manifiesto
      ? `/api/avatar/retrato?v=${encodeURIComponent(versionDelAvatar(manifiesto.huella, etapa, apariencia))}`
      : null,
  };
}

export async function GET() {
  const usuario = await getSessionUser();
  if (!usuario) return NextResponse.json({ error: "Debes iniciar sesion" }, { status: 401 });
  try {
    return NextResponse.json({ data: await estado(usuario.id) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Error leyendo el avatar", error);
    return NextResponse.json({ error: "No se pudo leer tu avatar" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const usuario = await getSessionUser();
  if (!usuario) return NextResponse.json({ error: "Debes iniciar sesion" }, { status: 401 });
  let cambios: CambiosDelAvatar;
  try {
    const cuerpo = (await request.json()) as unknown;
    if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) throw new Error("no es un objeto");
    cambios = cuerpo as CambiosDelAvatar;
  } catch {
    return NextResponse.json({ error: "La solicitud no es válida" }, { status: 400 });
  }
  try {
    const error = await guardarAvatar(usuario.id, cambios);
    if (error) return NextResponse.json({ error }, { status: 400 });
    return NextResponse.json({ data: await estado(usuario.id) });
  } catch (error) {
    console.error("Error guardando el avatar", error);
    return NextResponse.json({ error: "No se pudo guardar tu avatar" }, { status: 500 });
  }
}
