// Sección Misiones del Resumen (2026-11-29; decisiones del 28 nov): cuántas misiones llevas completadas, cuántas están a un
// aporte, las dos más cerca de completarse (con su parte rayada si de verdad se cumplen con aportes) y, en una tarjeta
// punteada, lo que queda sin mostrar. Solo avance real: nada se regala. Server Component.
// Datos: obtenerMisiones() (lib/gamificacion/misiones.ts), los mismos de la pestaña Misiones.

import type { DatosDeMisiones } from "@/lib/gamificacion/misiones";
import { TEXTOS } from "@/lib/gamificacion/textos";
import { aportesParaCompletarMision, limitarMarcas, parteDelProximoAporte } from "@/lib/gamificacion/uno-mas";
import { FilaDelResumen, TarjetaDeMeta } from "./FilaDelResumen";
import { misionesPorCercania } from "./misionesPorCercania";

const T = TEXTOS.resumen.misiones;
const nf = new Intl.NumberFormat("es-MX");

/** Tarjetas de misión que muestra el Resumen; el resto, en la pestaña Misiones. */
const MISIONES_A_MOSTRAR = 2;

export default function SeccionDeMisiones({ misiones, enlace }: { misiones: DatosDeMisiones; enlace: string | null }) {
  const { diarias, semanales } = misiones;
  const total = diarias.misiones.length + semanales.misiones.length;
  const hechas = (g: typeof diarias) => g.misiones.filter((m) => m.completada).length;

  const ordenadas = misionesPorCercania(diarias, semanales);
  const visibles = limitarMarcas(
    ordenadas.slice(0, MISIONES_A_MOSTRAR).map((c) => ({ ...c, aportes: aportesParaCompletarMision(c.m) })),
  );
  const restantes = ordenadas.slice(MISIONES_A_MOSTRAR);
  const aUnAporte = ordenadas.filter((c) => aportesParaCompletarMision(c.m) === 1).length;

  const detalle =
    aUnAporte > 0 ? T.aUnAporte(aUnAporte) : total > 0 ? T.cuenta(hechas(diarias), diarias.misiones.length, hechas(semanales), semanales.misiones.length) : undefined;

  return (
    <FilaDelResumen
      id="resumen-misiones"
      etiqueta={T.titulo}
      cifra={nf.format(misiones.total)}
      detalle={detalle}
      enlace={enlace ? { texto: T.verTodas, href: enlace } : null}
    >
      {total === 0 ? (
        <p className="col-span-full text-[13px] text-system-600">{T.sinMisiones}</p>
      ) : ordenadas.length === 0 ? (
        <p className="col-span-full text-[13px] font-semibold text-success-800">{T.todasCompletas}</p>
      ) : (
        <>
          {visibles.map(({ m, periodo, aportes }) => {
            const hechos = Math.min(m.progreso, m.objetivo);
            return (
              <TarjetaDeMeta
                key={m.id}
                titulo={m.nombre}
                etiquetaDeTitulo={
                  m.dificil ? (
                    <span className="ml-1.5 inline-block rounded-pill bg-brand-950 px-2 py-0.5 align-[1px] text-[11px] font-bold text-white">{T.dificil}</span>
                  ) : undefined
                }
                avance={`${nf.format(hechos)}/${nf.format(m.objetivo)}`}
                hecho={hechos / Math.max(1, m.objetivo)}
                rayado={parteDelProximoAporte(m.objetivo)}
                aportes={aportes}
                detalle={`${periodo === "diaria" ? T.diaria : T.semanal}${m.recompensa ? ` · ${/EXP$/.test(m.recompensa) ? `+${m.recompensa}` : m.recompensa}` : ""}`}
                textoDeLaBarra={TEXTOS.resumen.barra(hechos, m.objetivo, aportes)}
              />
            );
          })}
          {restantes.length > 0 && (
            <div className="flex min-w-0 items-center justify-center rounded-lg border border-dashed border-system-300 px-3.5 py-3 text-center text-[12.5px] text-system-600">
              {T.masMisiones(restantes.length, restantes[0].periodo, restantes[0].m.nombre)}
            </div>
          )}
        </>
      )}
    </FilaDelResumen>
  );
}
