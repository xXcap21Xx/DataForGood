// Objetos del avatar (2026-11-29): catálogo en lib/datos/objetos-avatar.json, que db-schema copia a la tabla
// `objetos` en cada arranque (sincronizarObjetosDelAvatar). Sin dependencias de servidor: sirve en cliente y servidor.
// Decisiones: claude/decisiones-avatar-unico-2026-11-28.md (reparto por rango, 5 ranuras, mascotas).

import catalogo from "@/lib/datos/objetos-avatar.json";

export const RANURAS_DE_OBJETO = ["cabeza", "cuello", "espalda", "mano", "compania"] as const;
export type RanuraDeObjeto = (typeof RANURAS_DE_OBJETO)[number];
export const ORIGENES_DE_OBJETO = ["rango", "sorpresa"] as const;
export type OrigenDeObjeto = (typeof ORIGENES_DE_OBJETO)[number];
export const POSES_DE_MANO = ["colgado", "mano"] as const;
export type PoseDeMano = (typeof POSES_DE_MANO)[number];

export type ObjetoDelAvatar = {
  clave: string;
  nombre: string;
  ranura: RanuraDeObjeto;
  origen: OrigenDeObjeto;
  /** Solo los de origen «rango»: el rango que lo entrega. */
  rango?: number;
};

export const OBJETOS_DEL_AVATAR = catalogo.objetos as ObjetoDelAvatar[];

const POR_CLAVE = new Map(OBJETOS_DEL_AVATAR.map((o) => [o.clave, o]));
export const objetoDelAvatar = (clave: string): ObjetoDelAvatar | undefined => POR_CLAVE.get(clave);

/** Errores del catálogo; con alguno, la tabla se queda como estaba. */
export function erroresDeObjetosDelAvatar(objetos: readonly ObjetoDelAvatar[], rangos = 20): string[] {
  const errores: string[] = [];
  const claves = new Set<string>();
  const rangosUsados = new Set<number>();
  for (const o of objetos) {
    const donde = `objeto «${o.clave}»`;
    if (!/^[a-z0-9]{2,30}$/.test(o.clave ?? "")) errores.push(`${donde}: la clave debe ser de 2 a 30 letras minúsculas o números.`);
    if (claves.has(o.clave)) errores.push(`${donde}: clave repetida.`);
    claves.add(o.clave);
    if (!o.nombre?.trim() || o.nombre.length > 120) errores.push(`${donde}: falta el nombre o pasa de 120 caracteres.`);
    if (!RANURAS_DE_OBJETO.includes(o.ranura)) errores.push(`${donde}: ranura desconocida (${o.ranura}).`);
    if (!ORIGENES_DE_OBJETO.includes(o.origen)) errores.push(`${donde}: origen desconocido (${o.origen}).`);
    if (o.origen === "rango") {
      if (!Number.isInteger(o.rango) || o.rango! < 2 || o.rango! > rangos) {
        errores.push(`${donde}: los objetos de rango llevan un rango de 2 a ${rangos}.`);
      } else if (rangosUsados.has(o.rango!)) {
        errores.push(`${donde}: el rango ${o.rango} ya entrega otro objeto (uno por rango).`);
      } else {
        rangosUsados.add(o.rango!);
      }
    } else if (o.rango !== undefined) {
      errores.push(`${donde}: solo los objetos de origen «rango» llevan rango.`);
    }
  }
  return errores;
}

/** Objeto del avatar que entrega un rango (origen «rango»), o undefined si ese rango no entrega ninguno. */
export const objetoDeRango = (numero: number): ObjetoDelAvatar | undefined =>
  OBJETOS_DEL_AVATAR.find((o) => o.origen === "rango" && o.rango === numero);
