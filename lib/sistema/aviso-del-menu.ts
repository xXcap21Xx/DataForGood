// Pendientes del SuperUsuario para el recuadro azul del menú lateral del panel y el número del botón "Pendientes" de la barra superior.
// Desde el 2026-11-24 (a pedido del usuario) salen de lib/pendientes/del-panel.ts, la misma fuente de la pantalla
// /sistema/pendientes.
// Desde el 2026-12-01 (a pedido del usuario: "solo deja las urgentes de cada tipo") el recuadro solo cuenta los urgentes,
// un renglón por sección con su número ("Urgente Tickets: 2", "Urgente Supervisión: 1"), en el orden de
// SECCIONES_DEL_PANEL; cada renglón lleva a su sección de /sistema/pendientes. Las secciones sin urgentes no salen. Al
// final, "Ver todos (N)" con el total de pendientes (urgentes o no). Sin ninguno urgente, solo el total y "Ver todos".
// Historia: del 2026-11-24 al 2026-12-01, los 3 pendientes más urgentes uno por uno (avisoConPendientes, ya borrada);
// del 2026-11-10 al 2026-11-24, un renglón por tipo de pendiente ("3 campañas por supervisar"); antes, la frase fija de
// FRASE_DEL_PANEL, que sigue saliendo sin pendientes.

import type { AvisoDelMenu } from "@/components/layout/AvisoDelMenu";
import { pendientesDelPanel } from "@/lib/pendientes/del-panel";
import { SECCIONES_DEL_PANEL, plural, type Pendiente } from "@/lib/pendientes/tipos";

const FRASE_DEL_PANEL: AvisoDelMenu = {
  texto: "Revisa con criterio: cada validación sostiene la calidad de los datos.",
  cierre: "Gracias por moderar",
};

/** Nombre corto de cada sección para el recuadro (el largo está en SECCIONES_DEL_PANEL). */
const NOMBRE_EN_EL_MENU: Record<string, string> = {
  tickets: "Tickets",
  supervision: "Supervisión",
  moderacion: "Moderación",
  catalogo: "Temáticas y organizaciones",
};

/** El recuadro: los urgentes por sección y "Ver todos (N)". Sin pendientes, la frase de siempre. */
export function avisoConUrgentesPorSeccion(pendientes: Pendiente[]): AvisoDelMenu {
  const total = pendientes.length;
  if (total === 0) return FRASE_DEL_PANEL;
  const renglones = SECCIONES_DEL_PANEL.flatMap((s) => {
    const urgentes = pendientes.filter((p) => p.seccion === s.clave && p.urgencia === "urgente").length;
    return urgentes > 0
      ? [{ texto: `${NOMBRE_EN_EL_MENU[s.clave] ?? s.titulo}: ${urgentes}`, href: `/sistema/pendientes#pendientes-${s.clave}`, urgencia: "urgente" as const }]
      : [];
  });
  return {
    texto:
      renglones.length > 0
        ? `${plural(total, "pendiente", "pendientes")} del panel. Urgentes:`
        : `${plural(total, "pendiente", "pendientes")} del panel, ninguno urgente.`,
    renglones,
    enlace: { href: "/sistema/pendientes", etiqueta: `Ver todos (${total})` },
  };
}

/** Nunca lanza: si algo falla, la frase de siempre y 0. */
export async function avisoDelMenuParaRoot(): Promise<{ aviso: AvisoDelMenu; pendientes: number }> {
  try {
    const pendientes = await pendientesDelPanel();
    return { aviso: avisoConUrgentesPorSeccion(pendientes), pendientes: pendientes.length };
  } catch (error) {
    console.error("No se pudo armar el aviso del menú del panel", error);
    return { aviso: FRASE_DEL_PANEL, pendientes: 0 };
  }
}
