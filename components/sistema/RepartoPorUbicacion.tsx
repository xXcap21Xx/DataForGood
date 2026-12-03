// Reparto por estado de la República que se despliega en sus municipios (2026-11-22, a pedido del usuario, en el
// tablero de usuarios). Desde el 2026-11-30 es una pieza aparte porque también la usa el tablero de campañas.
// Sin estado: <details> nativo. `extras` son renglones sin desplegar al final ("Sin ubicación declarada",
// "Todo el país").

import { formatearNumero } from "@/components/sistema/ui";

export type EstadoConMunicipios = {
  estado: string;
  valor: number;
  municipios: { municipio: string | null; valor: number }[];
};

export default function RepartoPorUbicacion({
  estados,
  extras = [],
  sinMunicipio,
}: {
  estados: EstadoConMunicipios[];
  extras?: { etiqueta: string; valor: number }[];
  /** Texto del municipio vacío: "Sin municipio declarado" (personas) o "Todo el estado" (campañas). */
  sinMunicipio: string;
}) {
  const visibles = extras.filter((e) => e.valor > 0);
  if (estados.length === 0 && visibles.length === 0) {
    return <p className="text-[12.5px] text-system-600">Sin datos.</p>;
  }
  return (
    <div className="divide-y divide-system-200">
      {estados.map((e) => (
        <details key={e.estado} className="group">
          <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-3.5 py-2.5 text-[13.5px] [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 items-center gap-2">
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                className="h-3.5 w-3.5 shrink-0 text-system-500 transition-transform group-open:rotate-90 motion-reduce:transition-none"
              >
                <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="break-words font-semibold text-system-900">{e.estado}</span>
              <span className="shrink-0 text-[12px] text-system-500">
                · {e.municipios.length} {e.municipios.length === 1 ? "municipio" : "municipios"}
              </span>
            </span>
            <span className="shrink-0 font-mono tabular-nums">{formatearNumero(e.valor)}</span>
          </summary>
          <ul className="mb-2.5 ml-[22px] divide-y divide-system-100 border-l border-system-200 pl-3">
            {e.municipios.map((m) => (
              <li key={m.municipio ?? ""} className="flex items-center justify-between gap-3.5 py-2 text-[13px]">
                <span className={m.municipio ? "break-words text-system-700" : "text-system-500"}>
                  {m.municipio ?? sinMunicipio}
                </span>
                <span className="shrink-0 font-mono tabular-nums text-system-700">{formatearNumero(m.valor)}</span>
              </li>
            ))}
          </ul>
        </details>
      ))}
      {visibles.map((x) => (
        <div key={x.etiqueta} className="flex items-center justify-between gap-3.5 py-2.5 pl-[22px] text-[13.5px]">
          <span className="text-system-500">{x.etiqueta}</span>
          <span className="shrink-0 font-mono tabular-nums">{formatearNumero(x.valor)}</span>
        </div>
      ))}
    </div>
  );
}
