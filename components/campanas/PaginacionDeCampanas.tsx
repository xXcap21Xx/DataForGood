"use client";

export const ELEMENTOS_POR_PAGINA = 8;
export const CAMPANAS_POR_PAGINA = ELEMENTOS_POR_PAGINA;

export default function PaginacionDeCampanas({
  pagina,
  total,
  alCambiar,
  nombre,
  porPagina = ELEMENTOS_POR_PAGINA,
}: {
  pagina: number;
  total: number;
  alCambiar: (pagina: number) => void;
  nombre: string;
  porPagina?: number;
}) {
  const paginas = Math.ceil(total / porPagina);
  if (paginas <= 1) return null;
  const inicio = Math.max(1, Math.min(pagina - 1, paginas - 2));
  const visibles = Array.from({ length: Math.min(3, paginas) }, (_, i) => inicio + i);
  return (
    <nav aria-label={`Páginas de ${nombre}`} className="mt-5 flex flex-wrap items-center justify-center gap-2">
      <button type="button" disabled={pagina === 1} onClick={() => alCambiar(pagina - 1)} className="rounded-lg border border-system-300 bg-white px-3 py-2 text-[13px] disabled:opacity-40">Anterior</button>
      {visibles.map((numero) => (
        <button key={numero} type="button" aria-label={`Página ${numero} de ${nombre}`} aria-current={numero === pagina ? "page" : undefined} onClick={() => alCambiar(numero)} className={`min-w-9 rounded-lg border px-3 py-2 text-[13px] font-semibold ${numero === pagina ? "border-brand-600 bg-brand-600 text-white" : "border-system-300 bg-white text-system-700 hover:border-brand-600"}`}>
          {numero}
        </button>
      ))}
      <button type="button" disabled={pagina === paginas} onClick={() => alCambiar(pagina + 1)} className="rounded-lg border border-system-300 bg-white px-3 py-2 text-[13px] disabled:opacity-40">Siguiente</button>
    </nav>
  );
}
