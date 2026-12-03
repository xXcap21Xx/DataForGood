// Lo que el avatar gana al llegar a un rango (2026-11-29): una sola regla para todas las pantallas de Rangos (ficha de
// rango y tarjeta «Al completarlo pasas al rango N»). La etapa se menciona solo si esa llegada cambia de etapa visual;
// si no cambia, no se dice nada de la etapa. El objeto del rango se menciona si el rango entrega uno. Sin imports de
// servidor. Textos en TEXTOS.camino.

import { ETAPAS_VISUALES, etapaVisual } from "./avatar-figura";
import { objetoDeRango } from "./objetos-avatar";
import { TEXTOS } from "./textos";

export type RecompensaDelAvatar = { clave: "etapa" | "objeto"; titulo: string; detalle: string };

/**
 * `pasado`: ya se llegó a ese rango («Lo que recibiste»): «Tu avatar pasó a la etapa…» y «Ya lo tienes…» en vez de lo
 * que viene. `total`: cuántos rangos hay; un número mayor no entrega nada.
 */
export function recompensasDelAvatar(numero: number, total: number, pasado: boolean): RecompensaDelAvatar[] {
  if (numero < 1 || numero > total) return [];
  const T = TEXTOS.camino;
  const etapa = etapaVisual(numero);
  const lista: RecompensaDelAvatar[] = [];
  if (numero === 1 || etapaVisual(numero - 1) !== etapa) {
    lista.push({ clave: "etapa", titulo: pasado ? T.etapaPasada(etapa, ETAPAS_VISUALES) : T.etapaNueva(etapa, ETAPAS_VISUALES), detalle: T.avatarDetalle });
  }
  const objeto = objetoDeRango(numero);
  if (objeto) lista.push({ clave: "objeto", titulo: T.objeto(objeto.nombre), detalle: pasado ? T.objetoTuyo : T.objetoRecibes });
  return lista;
}
