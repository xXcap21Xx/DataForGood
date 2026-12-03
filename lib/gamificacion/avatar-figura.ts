// Reglas de la figura del avatar que no tocan el disco (2026-11-29): cuerpos, peinados, tonos, etapas, ángulos y qué
// capas forman una figura para una apariencia y una etapa. Sin imports de servidor: lo usan el servidor
// (avatar-capas.ts lo reexporta) y los componentes cliente que dibujan la figura (components/gamificacion/FiguraDelAvatar).
// Las imágenes y el manifiesto sí son de servidor y están en avatar-capas.ts.

export const CUERPOS = ["hombre", "mujer"] as const;
export type Cuerpo = (typeof CUERPOS)[number];
export const PEINADOS: Record<Cuerpo, readonly string[]> = {
  hombre: ["lienzo", "fleco", "rizado"],
  mujer: ["melena", "coleta", "chongo"],
};
export const TONOS_DE_PIEL = [1, 2, 3] as const;
export const ESTADOS_DEL_ROSTRO = ["abiertos", "cerrados", "feliz"] as const;
export const RANURAS = ["cabeza", "cuello", "espalda", "mano", "compania"] as const;
export type Ranura = (typeof RANURAS)[number];
export type Pose = "colgado" | "mano";

/** Lo que la persona eligió en «Cómo te ves» y lo que lleva puesto (un objeto por ranura). */
export type Apariencia = {
  cuerpo: Cuerpo;
  piel: (typeof TONOS_DE_PIEL)[number];
  peinado: string;
  rostro?: (typeof ESTADOS_DEL_ROSTRO)[number];
  cabeza?: string | null;
  cuello?: string | null;
  espalda?: string | null;
  mano?: { objeto: string; pose: Pose } | null;
  compania?: string | null;
};

/** Mientras no exista «Cómo te ves» (datos pendientes), todas las cuentas usan esta apariencia. */
export const APARIENCIA_POR_DEFECTO: Apariencia = { cuerpo: "hombre", piel: 1, peinado: "lienzo" };

/** Rango 1-20 → etapa visual 1-6 (1-4, 5-8, 9-12, 13-16, 17-19, 20). No retrocede: se usa el mayor rango alcanzado. */
export function etapaVisual(rango: number): number {
  const r = Math.min(20, Math.max(1, Math.trunc(rango)));
  return r === 20 ? 6 : Math.floor((r - 1) / 4) + 1;
}
export const ETAPAS_VISUALES = 6;

/** Forma del torso por etapa visual: decide la variante de lo que se apoya en el cuerpo. */
function forma(etapa: number): "huevo" | "abrigo" | "capa" {
  return etapa <= 2 ? "huevo" : etapa <= 4 ? "abrigo" : "capa";
}
const formaCorta = (etapa: number) => (etapa <= 2 ? "huevo" : "abrigo");
/** Lo que cubre la coronilla trae el peinado recortado dentro: con esto puesto, la capa del peinado no va. */
const CUBRE_EL_PEINADO = new Set(["gorra", "sombrero", "boina"]);

export const ANGULOS = [-90, -60, -30, 0, 30, 60, 90] as const;
export const CUADRO = { ancho: 600, alto: 800 } as const;

/** Claves de capa, de abajo hacia arriba, para una apariencia y una etapa. Vista "espalda": solo 180°. */
export function capasDeLaFigura(apariencia: Apariencia, etapa: number, vista: "frente" | "espalda" = "frente"): string[] {
  const { cuerpo } = apariencia;
  const f = forma(etapa);
  const claves = [`etapa/${cuerpo}/e${etapa}`, `piel/${cuerpo}/t${apariencia.piel}/e${etapa}`];
  if (vista === "frente") claves.push(`rostro/${cuerpo}/${apariencia.rostro ?? "abiertos"}`);
  // De espalda no hay capa del sombrero (solo se renderiza de frente): ahí siempre va el peinado.
  // Con gorra, el peinado de hombre se omite: su capa de gorra ya trae el pelo recortado dentro. Las capas de gorra de
  // mujer no traen pelo (2026-11-29), así que ahí el peinado sigue debajo (se ve por los lados). El chongo se omite
  // con gorra porque su moño sobresale por encima de la cúpula.
  const cubre = vista === "frente" && apariencia.cabeza && CUBRE_EL_PEINADO.has(apariencia.cabeza);
  const cubreSinPelo = cubre && (cuerpo === "hombre" || apariencia.peinado === "chongo");
  if (!cubreSinPelo) {
    claves.push(
      vista === "frente"
        ? `peinado/${cuerpo}/${apariencia.peinado}`
        : `peinado/${cuerpo}/${apariencia.peinado}/${f === "capa" ? "concapa" : "sincapa"}`,
    );
  }
  if (apariencia.espalda) claves.push(`espalda/${apariencia.espalda}/${cuerpo}/${f}`);
  if (vista === "frente") {
    // La mano va antes que el cuello: la cámara (cuello) cuelga sobre el mismo punto del pecho que una brújula o un
    // catalejo colgados, y así la cámara queda encima en vez de cruzarse con la lente de la brújula (2026-11-29).
    if (apariencia.mano) {
      const pose = apariencia.mano.pose === "mano" ? "mano" : `colgado-${formaCorta(etapa)}`;
      claves.push(`mano/${apariencia.mano.objeto}/${cuerpo}/${pose}`);
    }
    if (apariencia.cuello) claves.push(`cuello/${apariencia.cuello}/${cuerpo}/${formaCorta(etapa)}`);
    if (apariencia.cabeza) claves.push(`cabeza/${apariencia.cabeza}/${cuerpo}/${apariencia.peinado}`);
  }
  return claves;
}

/** Primer rango de cada etapa visual: 1, 5, 9, 13, 17 y 20. */
export function primerRangoDeEtapa(etapa: number): number {
  return etapa >= ETAPAS_VISUALES ? 20 : (Math.max(1, Math.trunc(etapa)) - 1) * 4 + 1;
}

/** Rango en que el avatar vuelve a cambiar de etapa, o null si ya está en la última. */
export function proximoCambioDeEtapa(rango: number): number | null {
  const etapa = etapaVisual(rango);
  return etapa >= ETAPAS_VISUALES ? null : primerRangoDeEtapa(etapa + 1);
}

/** Archivos de cada capa del manifiesto (vista → ruta relativa dentro de /api/avatar/capas/). */
export type CapasDelManifiesto = Record<string, Partial<Record<"frente" | "espalda" | "reposo" | "contenta", string>>>;
