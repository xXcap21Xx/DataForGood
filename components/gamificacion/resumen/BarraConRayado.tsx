// Barra de avance con la parte rayada de lo que suma el próximo aporte (2026-11-29; decisión del 28 nov, mejora 1:
// gradiente de meta). Sin estado: sirve en servidor y cliente. El color del avance es el mismo de las demás barras
// (color-de-avance.ts, «azul a verde»); la parte rayada lleva el color al que llegaría. Solo se pone `rayado` en metas a
// pocos aportes (lib/gamificacion/uno-mas.ts): en una meta lejana sería una rayita diminuta que desanima.
// La imagen lleva su texto para lectores de pantalla: el color y las rayas solos no bastan.

import { colorDeAvance, fondoDeAvance } from "@/lib/gamificacion/color-de-avance";

const aPorcentaje = (fraccion: number) => `${Math.min(100, Math.max(0, fraccion * 100))}%`;

export default function BarraConRayado({
  hecho,
  rayado = 0,
  etiqueta,
}: {
  /** Lo hecho, de 0 a 1. */
  hecho: number;
  /** Lo que sumaría el próximo aporte, de 0 a 1 (se recorta a lo que falta). 0 o sin valor: sin rayas. */
  rayado?: number;
  /** Texto para el lector de pantalla. */
  etiqueta: string;
}) {
  const parteHecha = Math.min(1, Math.max(0, Number.isFinite(hecho) ? hecho : 0));
  const parteRayada = Math.min(1 - parteHecha, Math.max(0, rayado));
  const colorDelRayado = colorDeAvance(parteHecha + parteRayada);
  return (
    <div role="img" aria-label={etiqueta} className="relative h-2 w-full overflow-hidden rounded-pill bg-system-100">
      <span className="absolute inset-y-0 left-0" style={{ width: aPorcentaje(parteHecha), background: fondoDeAvance(parteHecha) }} />
      {parteRayada > 0 && (
        <span
          className="absolute inset-y-0"
          style={{
            left: aPorcentaje(parteHecha),
            width: aPorcentaje(parteRayada),
            backgroundImage: `repeating-linear-gradient(135deg, ${colorDelRayado} 0 3px, color-mix(in srgb, ${colorDelRayado} 30%, transparent) 3px 6px)`,
          }}
        />
      )}
    </div>
  );
}
