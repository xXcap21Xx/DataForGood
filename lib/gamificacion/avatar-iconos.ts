// Iconos de los objetos del avatar (2026-11-29) para el inventario de «Avatar»: cada objeto se recorta de su propia
// capa (la misma imagen que se pinta sobre la figura), sin el cuerpo, ajustado a su silueta y cuadrado. Así no hace
// falta un segundo juego de imágenes que mantener: si se vuelve a renderizar una capa, el icono cambia con ella.
// Solo servidor: lee el disco y usa sharp. Los entrega /api/avatar/iconos/[clave] solo a quien tiene el objeto.

import { readFile } from "fs/promises";
import sharp from "sharp";
import { ANGULOS, CUADRO, leerManifiesto, rutaDeArchivo } from "./avatar-capas";
import { objetoDelAvatar } from "./objetos-avatar";

/** Lado del icono entregado, en píxeles (se pinta a unos 40 a 56 px: sobra para pantallas de 3x). */
const LADO = 160;
/** Aire alrededor de la silueta, como parte del lado. */
const MARGEN = 0.1;

/** Capa que representa a cada ranura: se usa el cuerpo y el peinado base, solo para que exista la imagen. En «mano» va la
 * pose colgada, que sí trae el objeto completo (en la pose «en la mano» la mano de la figura lo tapa en parte). */
function claveDeCapa(ranura: string, clave: string): { capa: string; vista: "frente" | "espalda" | "reposo" } | null {
  switch (ranura) {
    case "cabeza":
      return { capa: `cabeza/${clave}/hombre/lienzo`, vista: "frente" };
    case "cuello":
      return { capa: `cuello/${clave}/hombre/abrigo`, vista: "frente" };
    case "espalda":
      return { capa: `espalda/${clave}/hombre/abrigo`, vista: "espalda" };
    case "mano":
      return { capa: `mano/${clave}/hombre/colgado-huevo`, vista: "frente" };
    case "compania":
      return { capa: `mascota/${clave}`, vista: "reposo" };
    default:
      return null;
  }
}

/** Caja que ocupa lo no transparente de una imagen RGBA, o null si está vacía. */
function cajaOpaca(datos: Buffer, ancho: number, alto: number): { left: number; top: number; width: number; height: number } | null {
  let x0 = ancho;
  let y0 = alto;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      if (datos[(y * ancho + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/** Icono WebP de un objeto, o null si el objeto o su capa no existen. */
export async function componerIcono(clave: string): Promise<Buffer | null> {
  const objeto = objetoDelAvatar(clave);
  if (!objeto) return null;
  const destino = claveDeCapa(objeto.ranura, clave);
  const datos = await leerManifiesto();
  if (!destino || !datos) return null;
  const relativa = datos.manifiesto.capas[destino.capa]?.[destino.vista];
  const archivo = relativa ? rutaDeArchivo(datos.manifiesto, relativa) : null;
  if (!archivo) return null;

  let imagen = sharp(await readFile(archivo.ruta));
  // Las hojas de frente traen 7 ángulos en fila: se toma el de 0°.
  if (destino.vista === "frente") {
    imagen = imagen.extract({ left: ANGULOS.indexOf(0) * CUADRO.ancho, top: 0, width: CUADRO.ancho, height: CUADRO.alto });
  }
  const { data, info } = await imagen.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const caja = cajaOpaca(data, info.width, info.height);
  if (!caja) return null;

  const recorte = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .extract(caja)
    .resize(Math.round(LADO * (1 - 2 * MARGEN)), Math.round(LADO * (1 - 2 * MARGEN)), { fit: "inside" })
    .png()
    .toBuffer();
  return sharp({ create: { width: LADO, height: LADO, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: recorte, gravity: "centre" }])
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer();
}
