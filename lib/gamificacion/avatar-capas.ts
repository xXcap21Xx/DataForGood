// Capas del avatar de gamificación (2026-11-29): las imágenes que deja el generador de Blender
// (claude/scripts/avatar/capas.py) viven en recursos/avatar/, fuera de public/, y solo se entregan por
// /api/avatar/*. Así una etapa que la persona aún no alcanza nunca sale del servidor (RNF-GAM-14).
//
// recursos/avatar/capas.json  manifiesto: clave de capa → { frente: "frente/x.webp", espalda: "espalda/x.webp" }
// recursos/avatar/frente/     hoja de 7 ángulos en fila (-90, -60, -30, 0, 30, 60, 90), 600x800 cada uno
// recursos/avatar/espalda/    una imagen a 180° (ficha de los objetos de espalda)
// recursos/avatar/mascotas/   reposo y contenta, 400x400
//
// Solo servidor: lee el disco. next.config.ts agrega la carpeta al build standalone.

import { createHash } from "crypto";
import { readFile, stat } from "fs/promises";
import path from "path";

// Lo que no toca el disco (cuerpos, etapas, ángulos y qué capas forman una figura) vive en avatar-figura.ts para que
// también lo use el navegador; aquí se reexporta para que los imports de siempre sigan valiendo.
export * from "./avatar-figura";

export const CARPETA_DEL_AVATAR = path.join(process.cwd(), "recursos", "avatar");

/** Recorte del retrato de Inicio dentro del cuadro de 0° (600x800), medido sobre el render del 29 nov 2026. */
export const RETRATO = { angulo: 0, x: 110, y: 20, ancho: 380, alto: 380, salida: 128 } as const;
export type Manifiesto = {
  version: number;
  angulos: number[];
  orden: string[];
  capas: Record<string, Partial<Record<"frente" | "espalda" | "reposo" | "contenta", string>>>;
};

let cache: { mtime: number; manifiesto: Manifiesto; huella: string } | null = null;

/** El manifiesto y su huella (cambia cuando se vuelve a renderizar). null si no hay capas en el disco. */
export async function leerManifiesto(): Promise<{ manifiesto: Manifiesto; huella: string } | null> {
  const archivo = path.join(CARPETA_DEL_AVATAR, "capas.json");
  try {
    const { mtimeMs } = await stat(archivo);
    if (cache?.mtime !== mtimeMs) {
      const texto = await readFile(archivo, "utf8");
      cache = {
        mtime: mtimeMs,
        manifiesto: JSON.parse(texto) as Manifiesto,
        huella: createHash("sha1").update(texto).digest("hex").slice(0, 12),
      };
    }
    return { manifiesto: cache.manifiesto, huella: cache.huella };
  } catch {
    return null;
  }
}

/**
 * Etapa visual mínima para poder ver una capa: las de etapa y piel llevan su etapa (e1-e6); lo que tiene variante
 * de abrigo o capa requiere esa forma. El resto (rostro, peinado, cosméticos, mascotas) no depende de la etapa.
 */
export function etapaQueRequiere(clave: string): number {
  const e = /\/e([1-6])(?:\/|$)/.exec(clave);
  if (e) return Number(e[1]);
  if (/\/capa$/.test(clave) || /\/concapa$/.test(clave)) return 5;
  if (/\/abrigo$/.test(clave) || /colgado-abrigo$/.test(clave)) return 3;
  return 1;
}

/** Ruta absoluta de un archivo del manifiesto, o null si no está en él (evita leer cualquier otra cosa). */
export function rutaDeArchivo(manifiesto: Manifiesto, relativa: string): { clave: string; ruta: string } | null {
  for (const [clave, vistas] of Object.entries(manifiesto.capas)) {
    if (Object.values(vistas).includes(relativa)) {
      return { clave, ruta: path.join(CARPETA_DEL_AVATAR, ...relativa.split("/")) };
    }
  }
  return null;
}

/** Clave del objeto al que pertenece una capa (cosmético o mascota), o null si es de la figura. */
export function objetoDeLaCapa(clave: string): string | null {
  const [tipo, objeto] = clave.split("/");
  return ["cabeza", "cuello", "espalda", "mano", "mascota"].includes(tipo) ? (objeto ?? null) : null;
}

/** ¿La persona puede ver esta capa? Etapa alcanzada (RNF-GAM-14) y, si es de un objeto, que lo tenga. */
export function capaVisible(clave: string, etapa: number, poseidos: ReadonlySet<string>): boolean {
  if (etapaQueRequiere(clave) > etapa) return false;
  const objeto = objetoDeLaCapa(clave);
  return objeto === null || poseidos.has(objeto);
}

/** El manifiesto con solo lo que la persona puede ver: sin etapas no alcanzadas ni objetos que no tiene. */
export function manifiestoVisible(manifiesto: Manifiesto, etapa: number, poseidos: ReadonlySet<string>): Manifiesto {
  const capas = Object.fromEntries(Object.entries(manifiesto.capas).filter(([clave]) => capaVisible(clave, etapa, poseidos)));
  return { ...manifiesto, capas };
}
