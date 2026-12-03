// GET /api/avatar/manifiesto — capas del avatar que la cuenta propia puede ver (2026-11-29). Lo usa la pantalla
// «Avatar e inventario» para saber qué hojas pedir a /api/avatar/capas/. Quita las capas de etapas que la persona
// aún no alcanza (RNF-GAM-14) y las de objetos que no tiene. Lógica en lib/gamificacion/avatar-capas.ts.

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { leerManifiesto, manifiestoVisible, RETRATO } from "@/lib/gamificacion/avatar-capas";
import { etapaDeLaCuenta, objetosDeLaCuenta } from "@/lib/gamificacion/avatar";

export async function GET() {
  const usuario = await getSessionUser();
  if (!usuario) return NextResponse.json({ error: "Debes iniciar sesion" }, { status: 401 });
  try {
    const datos = await leerManifiesto();
    if (!datos) return NextResponse.json({ error: "El avatar aún no tiene imágenes" }, { status: 404 });
    const [etapa, objetos] = await Promise.all([etapaDeLaCuenta(usuario.id), objetosDeLaCuenta(usuario.id)]);
    const poseidos = new Set(objetos.map((o) => o.clave));
    return NextResponse.json(
      { data: { etapa, huella: datos.huella, retrato: RETRATO, ...manifiestoVisible(datos.manifiesto, etapa, poseidos) } },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Error leyendo el manifiesto del avatar", error);
    return NextResponse.json({ error: "No se pudo leer el avatar" }, { status: 500 });
  }
}
