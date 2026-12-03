"use client";

// Historial de misiones completadas (2026-11-04; diseño v10, RF-GAM-42): misión, periodo, fecha y, si la hubo, recompensa, con filtro
// por periodicidad. Es cliente por el filtro y las páginas: los datos ya vienen del servidor (hasta 500) y se muestran de
// 10 en 10 con la misma paginación que el Historial de EXP (26 nov).

import { useRef, useState } from "react";
import Tag from "@/components/ui/Tag";
import type { MisionCompletada } from "@/lib/gamificacion/misiones";
import type { Periodicidad } from "@/lib/gamificacion/misiones-reglas";
import { TEXTOS } from "@/lib/gamificacion/textos";
import IconoDeMision from "./IconoDeMision";
import Paginacion from "./Paginacion";

const POR_PAGINA = 10;

type Filtro = "todas" | Periodicidad;

const FILTROS: { valor: Filtro; etiqueta: string }[] = [
  { valor: "todas", etiqueta: "Todas" },
  { valor: "diaria", etiqueta: "Diarias" },
  { valor: "semanal", etiqueta: "Semanales" },
];
/** Solo si hay alguna completada: la mayoría de las cuentas ya pasó su primera semana (2026-11-18). */
const FILTRO_DE_INICIO: { valor: Filtro; etiqueta: string } = { valor: "inicio", etiqueta: TEXTOS.misionesDeInicio.filtro };

const NOMBRE_DE_PERIODO: Record<Periodicidad, string> = {
  diaria: "Diaria",
  semanal: "Semanal",
  inicio: TEXTOS.misionesDeInicio.nombreDelPeriodo,
};

export default function HistorialDeMisiones({ historial }: { historial: MisionCompletada[] }) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [pagina, setPagina] = useState(1);
  const titulo = useRef<HTMLHeadingElement>(null);
  const todas = historial.filter((h) => filtro === "todas" || h.periodicidad === filtro);
  const paginas = Math.max(1, Math.ceil(todas.length / POR_PAGINA));
  const actual = Math.min(pagina, paginas);
  const desde = (actual - 1) * POR_PAGINA;
  const filas = todas.slice(desde, desde + POR_PAGINA);

  // Al cambiar de página, el foco va al título (y la vista sube si quedó arriba), como en el Historial de EXP.
  function irA(p: number) {
    if (p === actual || p < 1 || p > paginas) return;
    setPagina(p);
    requestAnimationFrame(() => {
      const h = titulo.current;
      if (!h) return;
      const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (h.getBoundingClientRect().top < 0) h.scrollIntoView({ block: "start", behavior: reducido ? "auto" : "smooth" });
      h.focus({ preventScroll: true });
    });
  }
  const conRecompensas = historial.some((h) => h.recompensa);
  const filtros = historial.some((h) => h.periodicidad === "inicio") ? [...FILTROS, FILTRO_DE_INICIO] : FILTROS;

  return (
    <section aria-labelledby="misiones-historial" className="flex min-w-0 flex-col gap-3 rounded-lg border border-system-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="misiones-historial" ref={titulo} tabIndex={-1} className="text-lg font-extrabold text-system-900 outline-none">
          Historial de misiones completadas
        </h2>
        <div role="group" aria-label="Filtrar historial" className="flex flex-wrap gap-1.5">
          {filtros.map((f) => (
            <button
              key={f.valor}
              type="button"
              aria-pressed={filtro === f.valor}
              onClick={() => {
                setFiltro(f.valor);
                setPagina(1);
              }}
              className={`rounded-pill border px-3 py-1.5 text-[13px] font-semibold ${
                filtro === f.valor ? "border-brand-600 bg-brand-600 text-white" : "border-system-300 bg-white text-system-700 hover:border-brand-600"
              }`}
            >
              {f.etiqueta}
            </button>
          ))}
        </div>
      </div>
      {filas.length === 0 ? (
        <p className="rounded-lg border border-dashed border-system-300 p-8 text-center text-[13px] text-system-600">
          Aquí aparecerán las misiones que completes.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-[13px]">
            <thead>
              <tr className="text-[12.5px] text-system-700">
                <th scope="col" className="py-1.5 pr-3 font-bold">Misión</th>
                <th scope="col" className="py-1.5 pr-3 font-bold">Fechas</th>
                <th scope="col" className="py-1.5 pr-3 font-bold">Completada</th>
                {conRecompensas && <th scope="col" className="py-1.5 text-right font-bold">Recompensa entregada</th>}
              </tr>
            </thead>
            <tbody>
              {filas.map((h) => (
                <tr key={h.id} className="border-t border-system-100">
                  <th scope="row" className="py-2.5 pr-3 font-semibold text-system-900">
                    <span className="flex items-center gap-2.5">
                      <IconoDeMision clave={h.clave} tamano={28} />
                      <span className="min-w-0">{h.nombre}</span>
                    </span>
                  </th>
                  <td className="py-2.5 pr-3 text-system-700">{NOMBRE_DE_PERIODO[h.periodicidad]}, {h.periodo}</td>
                  <td className="py-2.5 pr-3 text-system-700">{h.completadaEn}</td>
                  {conRecompensas && <td className="py-2.5 text-right">{h.recompensa && <Tag tone="info">{h.recompensa}</Tag>}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {paginas > 1 && (
        <Paginacion
          pagina={actual}
          paginas={paginas}
          etiqueta={TEXTOS.misiones.historialPaginas}
          rango={TEXTOS.misiones.historialRango(desde + 1, desde + filas.length, todas.length)}
          ir={irA}
        />
      )}
    </section>
  );
}
