// Las misiones del Resumen, de la más cerca de completarse a la más lejos (2026-11-29; antes vivía en
// MisionesDelResumen). Mayor fracción hecha; a igual fracción, menos pasos que faltan; a igual, la diaria (su periodo es
// más corto). Las completadas no entran. Lógica pura: la usan el encabezado y la sección de misiones, así la «misión lista»
// de arriba es la misma que encabeza la lista de abajo.

import type { GrupoDeMisiones, MisionVigente } from "@/lib/gamificacion/misiones";

export type MisionCandidata = { m: MisionVigente; periodo: "diaria" | "semanal"; terminaEn: string | null };

export function misionesPorCercania(diarias: GrupoDeMisiones, semanales: GrupoDeMisiones): MisionCandidata[] {
  const candidatas: MisionCandidata[] = [
    ...diarias.misiones.map((m) => ({ m, periodo: "diaria" as const, terminaEn: diarias.seRenuevanEn })),
    ...semanales.misiones.map((m) => ({ m, periodo: "semanal" as const, terminaEn: semanales.seRenuevanEn })),
  ].filter(({ m }) => !m.completada);
  const fraccion = (m: MisionVigente) => Math.min(m.progreso, m.objetivo) / Math.max(1, m.objetivo);
  const faltan = (m: MisionVigente) => Math.max(0, m.objetivo - m.progreso);
  return candidatas.sort(
    (a, b) =>
      fraccion(b.m) - fraccion(a.m) ||
      faltan(a.m) - faltan(b.m) ||
      (a.periodo === b.periodo ? 0 : a.periodo === "diaria" ? -1 : 1),
  );
}
