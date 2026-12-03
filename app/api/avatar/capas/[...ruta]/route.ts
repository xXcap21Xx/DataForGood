// GET /api/avatar/capas/<ruta del manifiesto>?v=<huella> — una hoja de capas del avatar (2026-11-29), p. ej.
// /api/avatar/capas/frente/etapa_hombre_e1.webp. Solo con sesión, si la etapa de la capa ya está alcanzada
// (RNF-GAM-14) y, si es de un objeto, si la persona lo tiene; si no, 404, igual que si no existiera. Solo se sirven archivos listados en el manifiesto.

import { readFile } from "fs/promises";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { capaVisible, leerManifiesto, rutaDeArchivo } from "@/lib/gamificacion/avatar-capas";
import { etapaDeLaCuenta, objetosDeLaCuenta } from "@/lib/gamificacion/avatar";

export async function GET(_request: Request, context: { params: Promise<{ ruta: string[] }> }) {
  const noEncontrada = () => NextResponse.json({ error: "No existe esa imagen" }, { status: 404 });
  const usuario = await getSessionUser();
  if (!usuario) return NextResponse.json({ error: "Debes iniciar sesion" }, { status: 401 });
  try {
    const { ruta } = await context.params;
    const datos = await leerManifiesto();
    if (!datos) return noEncontrada();
    const archivo = rutaDeArchivo(datos.manifiesto, ruta.join("/"));
    if (!archivo) return noEncontrada();
    const [etapa, objetos] = await Promise.all([etapaDeLaCuenta(usuario.id), objetosDeLaCuenta(usuario.id)]);
    if (!capaVisible(archivo.clave, etapa, new Set(objetos.map((o) => o.clave)))) return noEncontrada();
    return new NextResponse(new Uint8Array(await readFile(archivo.ruta)), {
      headers: {
        "Content-Type": "image/webp",
        // La URL lleva ?v=<huella>, que cambia con cada render: se puede guardar mucho tiempo, solo en el navegador.
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Error leyendo una capa del avatar", error);
    return NextResponse.json({ error: "No se pudo leer la imagen" }, { status: 500 });
  }
}
