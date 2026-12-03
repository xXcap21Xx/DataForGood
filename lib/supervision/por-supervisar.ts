import { claveDeTematica } from "@/lib/tematicas/analizar";

type CampanaCandidata = {
  status: string;
  creatorId: string;
  supervisorId?: string | null;
  supervisedByRoot?: boolean;
  tematica?: string;
  tag?: string;
};

export function tematicaDeCampana(campana: CampanaCandidata): string {
  return String(campana.tematica ?? "").trim() || String(campana.tag ?? "").trim();
}

/** Una campaña en revisión debe estar en la especialidad, aunque se hubiera asignado antes. */
export function esCampanaPorSupervisar(
  campana: CampanaCandidata,
  usuarioId: string | null,
  tematicasDeEspecialidad: ReadonlySet<string>,
): boolean {
  if (campana.status !== "en_revision" || !usuarioId || campana.creatorId === usuarioId) return false;
  const libre = !campana.supervisorId && !campana.supervisedByRoot;
  const mia = campana.supervisorId === usuarioId;
  return (libre || mia) && tematicasDeEspecialidad.has(claveDeTematica(tematicaDeCampana(campana)));
}
