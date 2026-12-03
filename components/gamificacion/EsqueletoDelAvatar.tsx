// Esqueleto de la pantalla de Avatar (2026-11-29): la silueta de la figura y tres casillas, mientras llegan los datos
// (loading.tsx) o las capas de la figura (EditorDeAvatar). Sin estado: sirve en servidor y cliente. Texto en TEXTOS.avatar.

import Skeleton from "@/components/ui/Skeleton";
import { TEXTOS } from "@/lib/gamificacion/textos";

const T = TEXTOS.avatar.pantalla;

/** Silueta gris de la figura (cabeza y hombros), con la forma de la imagen que va a ocupar su lugar. */
export function SiluetaDeLaFigura({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`relative block overflow-hidden rounded-xl bg-system-100 ${className}`}>
      <span className="absolute left-1/2 top-[16%] block h-[34%] w-[33%] -translate-x-1/2 animate-pulse rounded-full bg-system-200 motion-reduce:animate-none" />
      <span className="absolute left-1/2 top-[48%] block h-[30%] w-[42%] -translate-x-1/2 animate-pulse rounded-t-[40%] rounded-b-xl bg-system-200 motion-reduce:animate-none" />
    </span>
  );
}

/** Primera carga: figura y tres casillas de inventario. */
export default function EsqueletoDelAvatar() {
  return (
    <div role="status" aria-live="polite" className="grid gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <span className="sr-only">{T.cargando}</span>
      <div className="space-y-3 rounded-lg border border-system-200 bg-white p-5 shadow-sm">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-6 w-2/3" />
        <SiluetaDeLaFigura className="aspect-[17/18] w-full" />
        <div className="grid grid-cols-3 gap-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
        <p aria-hidden="true" className="text-[12.5px] text-system-600">
          {T.cargandoNota}
        </p>
      </div>
      <div className="hidden space-y-4 rounded-lg border border-system-200 bg-white p-5 shadow-sm lg:block">
        <Skeleton className="h-11 w-56 rounded-pill" />
        <Skeleton className="h-4 w-2/3" />
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-24" />
            <div className="grid grid-cols-5 gap-2">
              {Array.from({ length: 5 }, (_, j) => (
                <Skeleton key={j} className="h-[92px] w-full rounded-xl" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
