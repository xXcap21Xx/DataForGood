// Paginación numerada «‹ 1 2 3 … ›» (decisión del 2026-11-14, Historial de EXP; desde el 26 nov también el historial
// de misiones). Sin estado propio: quien la usa dice la página, cuántas hay y qué hacer al cambiar.

import { TEXTOS } from "@/lib/gamificacion/textos";

const T = TEXTOS.paginacion;

/** Números que se muestran en la paginación: la primera, la última y `vecinos` a cada lado de la actual; «…» en los huecos. */
function numerosDePagina(actual: number, paginas: number, vecinos: number): (number | "…")[] {
  const numeros = new Set<number>([1, paginas]);
  for (let p = actual - vecinos; p <= actual + vecinos; p++) if (p >= 1 && p <= paginas) numeros.add(p);
  const ordenados = [...numeros].sort((a, b) => a - b);
  const lista: (number | "…")[] = [];
  ordenados.forEach((p, i) => {
    if (i > 0 && p - ordenados[i - 1] > 1) lista.push(p - ordenados[i - 1] === 2 ? p - 1 : "…");
    lista.push(p);
  });
  return lista;
}

const BOTON_DE_PAGINA =
  "inline-flex h-10 min-w-10 items-center justify-center rounded-pill px-2 font-mono text-[13.5px] font-bold transition-[transform,background-color] duration-150 ease-salida active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100";

/**
 * Páginas numeradas: «‹», la primera, la actual con sus vecinas, la última y «›». En teléfono solo la actual entre la
 * primera y la última, para que quepa en 390 px. La actual lleva aria-current.
 */
export default function Paginacion({
  pagina,
  paginas,
  etiqueta,
  rango,
  cargando = false,
  ir,
}: {
  pagina: number;
  paginas: number;
  /** Nombre del bloque para lectores de pantalla («Páginas de movimientos»). */
  etiqueta: string;
  /** «1–10 de 34 movimientos». */
  rango: string;
  cargando?: boolean;
  ir: (pagina: number) => void;
}) {
  const lista = (vecinos: number, clase: string) => (
    <ol className={`flex items-center gap-1 ${clase}`}>
      {numerosDePagina(pagina, paginas, vecinos).map((p, i) =>
        p === "…" ? (
          <li key={`hueco-${i}`} aria-hidden="true" className="w-6 text-center text-system-500">
            …
          </li>
        ) : (
          <li key={p}>
            <button
              type="button"
              onClick={() => ir(p)}
              aria-current={p === pagina ? "page" : undefined}
              aria-label={T.irAPagina(p)}
              disabled={cargando && p !== pagina}
              className={`${BOTON_DE_PAGINA} ${p === pagina ? "bg-brand-600 text-white" : "text-system-700 hover:bg-system-100"}`}
            >
              {p}
            </button>
          </li>
        ),
      )}
    </ol>
  );
  const flecha = (direccion: -1 | 1) => (
    <button
      type="button"
      onClick={() => ir(pagina + direccion)}
      disabled={cargando || (direccion < 0 ? pagina <= 1 : pagina >= paginas)}
      aria-label={direccion < 0 ? T.paginaAnterior : T.paginaSiguiente}
      className={`${BOTON_DE_PAGINA} border border-system-300 text-system-700 hover:bg-system-50`}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={direccion < 0 ? "M15 18l-6-6 6-6" : "M9 18l6-6-6-6"} />
      </svg>
    </button>
  );
  return (
    <nav aria-label={etiqueta} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-system-100 pt-3 max-md:justify-center">
      <p aria-live="polite" className="text-[12.5px] text-system-600 max-md:order-last max-md:w-full max-md:text-center">
        {rango}
      </p>
      <div className="flex items-center gap-1.5">
        {flecha(-1)}
        {lista(1, "max-md:hidden")}
        {lista(0, "md:hidden")}
        {flecha(1)}
      </div>
    </nav>
  );
}
