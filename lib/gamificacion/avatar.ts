// Avatar de gamificación de una cuenta (2026-11-29): su etapa visual, su apariencia y el retrato de Inicio.
// Las capas y sus reglas están en avatar-capas.ts; aquí se leen los datos de la persona y se arma la imagen.
// Solo servidor.

import { readFile } from "fs/promises";
import sharp from "sharp";
import { pool } from "@/lib/db";
import {
  APARIENCIA_POR_DEFECTO,
  ANGULOS,
  CUADRO,
  CUERPOS,
  PEINADOS,
  RETRATO,
  TONOS_DE_PIEL,
  capasDeLaFigura,
  etapaVisual,
  ETAPAS_VISUALES,
  leerManifiesto,
  rutaDeArchivo,
  type Apariencia,
  type Cuerpo,
} from "./avatar-capas";
import type { AvatarDeProgreso } from "./progreso-tipos";
import { POSES_DE_MANO, RANURAS_DE_OBJETO, type OrigenDeObjeto, type PoseDeMano, type RanuraDeObjeto } from "./objetos-avatar";
import { TEXTOS } from "./textos";

/** Etapa visual de la cuenta, por su mayor rango alcanzado (rango_actual nunca baja). Sin progreso: etapa 1. */
export async function etapaDeLaCuenta(usuarioId: number | string): Promise<number> {
  const { rows } = await pool.query<{ rango: number | null }>(
    `SELECT rango_actual AS rango FROM usuario_progreso WHERE usuario_id = $1`,
    [usuarioId],
  );
  return etapaVisual(rows[0]?.rango ?? 1);
}

export type ObjetoPoseido = { clave: string; nombre: string; ranura: RanuraDeObjeto; origen: OrigenDeObjeto };

/** Objetos del avatar que tiene la cuenta (activos en el catálogo), del más antiguo al más nuevo. */
export async function objetosDeLaCuenta(usuarioId: number | string): Promise<ObjetoPoseido[]> {
  const { rows } = await pool.query<ObjetoPoseido>(
    `SELECT o.clave, o.nombre, o.categoria AS ranura, o.origen
       FROM usuario_objetos uo JOIN objetos o ON o.id = uo.objeto_id
      WHERE uo.usuario_id = $1 AND o.origen IS NOT NULL AND o.activo
      ORDER BY uo.obtenido_en, o.id`,
    [usuarioId],
  );
  return rows;
}

type FilaDeAvatar = {
  cuerpo: Cuerpo;
  piel: number;
  peinado: string;
  mano_pose: PoseDeMano;
  cabeza: string | null;
  cuello: string | null;
  espalda: string | null;
  mano: string | null;
  compania: string | null;
};

async function filaDeAvatar(usuarioId: number | string): Promise<FilaDeAvatar | null> {
  const { rows } = await pool.query<FilaDeAvatar>(
    `SELECT a.cuerpo, a.piel, a.peinado, a.mano_pose,
            c.clave AS cabeza, cu.clave AS cuello, e.clave AS espalda, m.clave AS mano, co.clave AS compania
       FROM usuario_avatar a
       LEFT JOIN objetos c ON c.id = a.cabeza_id
       LEFT JOIN objetos cu ON cu.id = a.cuello_id
       LEFT JOIN objetos e ON e.id = a.espalda_id
       LEFT JOIN objetos m ON m.id = a.mano_id
       LEFT JOIN objetos co ON co.id = a.compania_id
      WHERE a.usuario_id = $1`,
    [usuarioId],
  );
  return rows[0] ?? null;
}

/**
 * Apariencia de la cuenta: «Cómo te ves» y lo que lleva puesto. Sin fila, la de por defecto. Un objeto equipado que
 * ya no tiene (o se desactivó en el catálogo) no se dibuja.
 */
export async function aparienciaDeLaCuenta(usuarioId: number | string): Promise<Apariencia> {
  const [fila, objetos] = await Promise.all([filaDeAvatar(usuarioId), objetosDeLaCuenta(usuarioId)]);
  if (!fila) return APARIENCIA_POR_DEFECTO;
  const tiene = new Set(objetos.map((o) => o.clave));
  const si = (clave: string | null) => (clave && tiene.has(clave) ? clave : null);
  const peinado = PEINADOS[fila.cuerpo].includes(fila.peinado) ? fila.peinado : PEINADOS[fila.cuerpo][0];
  const mano = si(fila.mano);
  return {
    cuerpo: fila.cuerpo,
    piel: (TONOS_DE_PIEL as readonly number[]).includes(fila.piel) ? (fila.piel as Apariencia["piel"]) : 1,
    peinado,
    cabeza: si(fila.cabeza),
    cuello: si(fila.cuello),
    espalda: si(fila.espalda),
    mano: mano ? { objeto: mano, pose: fila.mano_pose } : null,
    compania: si(fila.compania),
  };
}

/** Cambios de «Cómo te ves» y de lo equipado. Todo es opcional; lo que no viene se queda igual. */
export type CambiosDelAvatar = {
  cuerpo?: unknown;
  piel?: unknown;
  peinado?: unknown;
  /** Una ranura: el objeto (su clave) o null para quitarlo; en «mano», también la pose. */
  equipar?: { ranura?: unknown; objeto?: unknown; pose?: unknown };
};

/** Valida y guarda. Devuelve el mensaje de error para la persona, o null si se guardó. */
export async function guardarAvatar(usuarioId: number | string, cambios: CambiosDelAvatar): Promise<string | null> {
  const T = TEXTOS.avatar.errores;
  const actual = await aparienciaDeLaCuenta(usuarioId);

  let cuerpo = actual.cuerpo;
  if (cambios.cuerpo !== undefined) {
    if (!CUERPOS.includes(cambios.cuerpo as Cuerpo)) return T.cuerpo;
    cuerpo = cambios.cuerpo as Cuerpo;
  }
  let piel = actual.piel;
  if (cambios.piel !== undefined) {
    if (!(TONOS_DE_PIEL as readonly unknown[]).includes(cambios.piel)) return T.piel;
    piel = cambios.piel as Apariencia["piel"];
  }
  let peinado = PEINADOS[cuerpo].includes(actual.peinado) ? actual.peinado : PEINADOS[cuerpo][0];
  if (cambios.peinado !== undefined) {
    if (typeof cambios.peinado !== "string" || !PEINADOS[cuerpo].includes(cambios.peinado)) return T.peinado;
    peinado = cambios.peinado;
  }

  const equipo: Record<RanuraDeObjeto, string | null> = {
    cabeza: actual.cabeza ?? null,
    cuello: actual.cuello ?? null,
    espalda: actual.espalda ?? null,
    mano: actual.mano?.objeto ?? null,
    compania: actual.compania ?? null,
  };
  let pose: PoseDeMano = actual.mano?.pose ?? "colgado";
  if (cambios.equipar !== undefined) {
    const { ranura, objeto, pose: nuevaPose } = cambios.equipar ?? {};
    if (!RANURAS_DE_OBJETO.includes(ranura as RanuraDeObjeto)) return T.ranura;
    const r = ranura as RanuraDeObjeto;
    if (objeto === null) {
      equipo[r] = null;
    } else {
      if (typeof objeto !== "string") return T.objeto;
      const propio = (await objetosDeLaCuenta(usuarioId)).find((o) => o.clave === objeto);
      if (!propio) return T.noLoTienes;
      if (propio.ranura !== r) return T.otraRanura;
      equipo[r] = objeto;
    }
    if (nuevaPose !== undefined) {
      if (r !== "mano" || !POSES_DE_MANO.includes(nuevaPose as PoseDeMano)) return T.pose;
      pose = nuevaPose as PoseDeMano;
    }
  }

  await pool.query(
    `INSERT INTO usuario_avatar (usuario_id, cuerpo, piel, peinado, cabeza_id, cuello_id, espalda_id, mano_id, mano_pose,
                                 compania_id, actualizado_en)
     VALUES ($1, $2, $3, $4,
             (SELECT id FROM objetos WHERE clave = $5), (SELECT id FROM objetos WHERE clave = $6),
             (SELECT id FROM objetos WHERE clave = $7), (SELECT id FROM objetos WHERE clave = $8), $9,
             (SELECT id FROM objetos WHERE clave = $10), NOW())
     ON CONFLICT (usuario_id) DO UPDATE SET
       cuerpo = EXCLUDED.cuerpo, piel = EXCLUDED.piel, peinado = EXCLUDED.peinado,
       cabeza_id = EXCLUDED.cabeza_id, cuello_id = EXCLUDED.cuello_id, espalda_id = EXCLUDED.espalda_id,
       mano_id = EXCLUDED.mano_id, mano_pose = EXCLUDED.mano_pose, compania_id = EXCLUDED.compania_id,
       actualizado_en = NOW()`,
    [usuarioId, cuerpo, piel, peinado, equipo.cabeza, equipo.cuello, equipo.espalda, equipo.mano, pose, equipo.compania],
  );
  return null;
}

/** Versión de la imagen: cambia con el render, la etapa o la apariencia. Va en la URL (?v=) para la caché. */
export function versionDelAvatar(huella: string, etapa: number, apariencia: Apariencia): string {
  const partes = [huella, etapa, apariencia.cuerpo, apariencia.piel, apariencia.peinado, apariencia.rostro ?? "",
    apariencia.cabeza ?? "", apariencia.cuello ?? "", apariencia.espalda ?? "",
    apariencia.mano ? `${apariencia.mano.objeto}:${apariencia.mano.pose}` : ""];
  return partes.join(".").replace(/[^a-z0-9.:]/gi, "");
}

/** Avatar de Inicio y del sendero: etapa visual por el rango y la URL del retrato con su versión (2026-11-29). */
export async function avatarDeProgreso(usuarioId: number | string, rango: number): Promise<AvatarDeProgreso> {
  const etapa = etapaVisual(rango);
  const [apariencia, datos] = await Promise.all([aparienciaDeLaCuenta(usuarioId), leerManifiesto()]);
  return {
    etapa,
    totalDeEtapas: ETAPAS_VISUALES,
    retrato: datos ? `/api/avatar/retrato?v=${encodeURIComponent(versionDelAvatar(datos.huella, etapa, apariencia))}` : null,
  };
}

/** Caché del servidor de retratos ya armados, por versión. Acotada: se expulsa la entrada más antigua. */
const RETRATOS_EN_MEMORIA = 200;
const retratos = new Map<string, Buffer>();

/** Retrato de Inicio: las capas de frente (0°) apiladas en el orden de la figura, recortadas a cabeza y hombros. WebP de 128 px. */
export async function componerRetrato(etapa: number, apariencia: Apariencia): Promise<Buffer | null> {
  const datos = await leerManifiesto();
  if (!datos) return null;
  const { manifiesto, huella } = datos;
  const version = versionDelAvatar(huella, etapa, apariencia);
  const guardado = retratos.get(version);
  if (guardado) return guardado;

  const indice = ANGULOS.indexOf(RETRATO.angulo as (typeof ANGULOS)[number]);
  const recortes: { input: Buffer }[] = [];
  for (const clave of capasDeLaFigura(apariencia, etapa)) {
    const relativa = manifiesto.capas[clave]?.frente;
    if (!relativa) continue; // una capa que falta no rompe el retrato
    const archivo = rutaDeArchivo(manifiesto, relativa);
    if (!archivo) continue;
    const recorte = await sharp(await readFile(archivo.ruta))
      .extract({
        left: indice * CUADRO.ancho + RETRATO.x,
        top: RETRATO.y,
        width: RETRATO.ancho,
        height: RETRATO.alto,
      })
      .png()
      .toBuffer();
    recortes.push({ input: recorte });
  }
  if (recortes.length === 0) return null;
  const lienzo = sharp({
    create: { width: RETRATO.ancho, height: RETRATO.alto, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  }).composite(recortes);
  const imagen = await sharp(await lienzo.png().toBuffer())
    .resize(RETRATO.salida, RETRATO.salida)
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer();
  if (retratos.size >= RETRATOS_EN_MEMORIA) retratos.delete(retratos.keys().next().value as string);
  retratos.set(version, imagen);
  return imagen;
}

/** Figura frontal de un participante: solo sus capas alcanzadas y objetos equipados. */
export async function componerFiguraDeParticipante(etapa: number, apariencia: Apariencia): Promise<Buffer | null> {
  const datos = await leerManifiesto();
  if (!datos) return null;
  const capas: { input: Buffer; left?: number; top?: number }[] = [];
  const indice = ANGULOS.indexOf(0);
  for (const clave of capasDeLaFigura(apariencia, etapa, "frente")) {
    const relativa = datos.manifiesto.capas[clave]?.frente;
    if (!relativa) continue;
    const archivo = rutaDeArchivo(datos.manifiesto, relativa);
    if (!archivo) continue;
    capas.push({
      input: await sharp(await readFile(archivo.ruta))
        .extract({ left: indice * CUADRO.ancho, top: 0, width: CUADRO.ancho, height: CUADRO.alto })
        .png()
        .toBuffer(),
    });
  }
  if (capas.length === 0) return null;
  if (apariencia.compania) {
    const relativa = datos.manifiesto.capas[`mascota/${apariencia.compania}`]?.reposo;
    const archivo = relativa ? rutaDeArchivo(datos.manifiesto, relativa) : null;
    if (archivo) {
      capas.push({ input: await sharp(await readFile(archivo.ruta)).resize(170, 170).png().toBuffer(), left: 35, top: 590 });
    }
  }
  return sharp({
    create: { width: CUADRO.ancho, height: CUADRO.alto, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  }).composite(capas).webp({ quality: 90, alphaQuality: 100 }).toBuffer();
}
