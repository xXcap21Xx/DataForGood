// Encabezado oscuro del Resumen de Mi progreso (2026-11-29; decisiones del 28 nov, lienzo «Resumen con mejoras»): el «uno
// más». Una frase que rota cada día, tres fichas (racha, misión lista y, solo si un aporte la completa, el rango) y el
// botón Aportar con la campaña sugerida y cuántas personas aportaron hoy.
//
// - Racha: la llama es naranja. Sin aporte hoy dice a cuánto llegarías («Hoy llegas a 5 días, antes de medianoche») y su
//   texto va en naranja; con aporte, que hoy ya cuenta, y su texto vuelve al color normal (decisión del 30 nov).
//   Para no leer dos cifras distintas, la de la sección Racha es la de hoy y esta es a la que llegas.
// - Misión lista: una misión que se completa con un solo aporte (aportesParaCompletarMision), con su recompensa. Sin una
//   así, no sale la ficha.
// - Rango: ya no hay tarjeta de rango en el Resumen. Su ficha sale solo si un aporte basta para completarlo (decisión del
//   28 nov) y ya cumples al menos la mitad de sus requisitos (30 nov); si no, el rango es el enlace de la sección EXP.
// - «N aportaron hoy»: solo con el umbral cumplido (lib/gamificacion/uno-mas.ts) y solo el número, nunca quiénes.
// Server Component: todo llega ya calculado de la página.

import Link from "next/link";
import type { ReactNode } from "react";
import { TEXTOS } from "@/lib/gamificacion/textos";
import type { ResumenDeProgreso } from "@/lib/gamificacion/progreso-tipos";
import type { DatosDeMisiones } from "@/lib/gamificacion/misiones";
import type { CampanaSugerida } from "@/lib/gamificacion/resumen-del-dia";
import {
  APORTES_PARA_FICHA_DE_RANGO,
  FRACCION_MINIMA_PARA_FICHA_DE_RANGO,
  aportesParaCompletarMision,
  aportesParaCompletarRango,
  indiceDeFraseDelDia,
} from "@/lib/gamificacion/uno-mas";
import Ayuda from "../Ayuda";
import { TRAZO_DE_LLAMA } from "../ObjetoDeInventario";
import AnilloDeFicha from "./AnilloDeFicha";
import { misionesPorCercania } from "./misionesPorCercania";

const T = TEXTOS.resumen.hero;

function Ficha({ anillo, titulo, texto, colorDelTexto = "text-brand-200" }: { anillo: ReactNode; titulo: string; texto: string; colorDelTexto?: string }) {
  return (
    <li className="flex min-w-[92px] flex-col items-center gap-1.5 text-center">
      {anillo}
      <span className="text-[13px] font-extrabold leading-tight text-white">{titulo}</span>
      <span className={`text-[12px] leading-tight ${colorDelTexto}`}>{texto}</span>
    </li>
  );
}

function Llama() {
  return (
    <svg
      viewBox="8.4 7.5 7.2 9.6"
      aria-hidden="true"
      focusable="false"
      className="h-6 w-6 fill-fuego-400 stroke-fuego-400"
      strokeWidth="0.6"
      strokeLinejoin="round"
    >
      <path d={TRAZO_DE_LLAMA} />
    </svg>
  );
}

function Palomita() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className="h-7 w-7 text-success-300"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

/** «5 EXP» → «+5 EXP»; un objeto («1 protector») se queda como está. */
const conMas = (recompensa: string) => (/EXP$/.test(recompensa) ? `+${recompensa}` : recompensa);

/** Lo que va bajo «Misión lista»: la recompensa y, si la misión cuenta al aceptarse el aporte, que no es al enviarlo. */
function textoDeLaMision(recompensa: string | null, alAceptarse: boolean): string {
  const base = recompensa ? conMas(recompensa) : "";
  if (!alAceptarse) return base;
  return base ? `${base} · ${T.mision.alAceptarse}` : T.mision.alAceptarse;
}

export default function EncabezadoDelResumen({
  progreso,
  misiones,
  campana,
  hoy,
  expMinimaPorAporte,
}: {
  progreso: ResumenDeProgreso;
  misiones: DatosDeMisiones | null;
  campana: CampanaSugerida | null;
  /** «AAAA-MM-DD» en Tepic: decide la frase del día. */
  hoy: string;
  /** Lo menos que da un aporte aceptado, para decir si uno completa el rango; 0 si no se conoce. */
  expMinimaPorAporte: number;
}) {
  const { racha, siguiente } = progreso;

  const primerAporte = progreso.sinAportesAceptados && racha.actual === 0 && racha.maxima === 0;
  const frase = primerAporte ? T.primerAporte : T.frases[indiceDeFraseDelDia(hoy, T.frases.length)];

  // Racha: el último de los 7 días es hoy.
  const hoyYaCuenta = racha.dias[racha.dias.length - 1]?.estado === "confirmado";
  const fichaDeRacha = hoyYaCuenta
    ? { titulo: T.racha.mantiene(racha.actual), texto: T.racha.yaCuenta }
    : racha.actual > 0
      ? { titulo: T.racha.alargar(racha.actual + 1), texto: T.racha.antesDeMedianoche }
      : { titulo: T.racha.empezar, texto: T.racha.conUnAporte };

  // Misión lista: la más cercana de las que un solo aporte completa.
  const lista = misiones ? misionesPorCercania(misiones.diarias, misiones.semanales).find((c) => aportesParaCompletarMision(c.m) === 1) : undefined;

  // Rango: solo si un aporte lo completa. `fichas[0]` es el rango actual, con lo que pide completarlo.
  const actual = progreso.fichas[0];
  const requisitos = actual?.estado === "actual" ? actual.requisitos : [];
  const aportesDelRango = siguiente ? aportesParaCompletarRango(requisitos, expMinimaPorAporte) : null;
  const rangoCerca =
    siguiente !== null &&
    aportesDelRango !== null &&
    aportesDelRango <= APORTES_PARA_FICHA_DE_RANGO &&
    siguiente.cumplidos >= siguiente.activos * FRACCION_MINIMA_PARA_FICHA_DE_RANGO;

  const destino = campana ? `/campanas/${campana.id}/aportar` : "/campanas";

  return (
    <section
      aria-labelledby="resumen-encabezado"
      className="grid gap-6 rounded-lg bg-brand-950 px-5 py-6 text-white md:px-8 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,auto)] lg:items-center lg:gap-8"
    >
      <div className="min-w-0">
        <h2 id="resumen-encabezado" className="text-[28px] font-extrabold leading-tight max-md:text-2xl">
          {frase.titulo}
        </h2>
        <p className="mt-1 text-[14px] text-brand-100">{frase.texto}</p>
      </div>

      <ul aria-label="Tu avance de hoy" className="flex flex-wrap items-start justify-center gap-x-6 gap-y-4">
        <Ficha
          anillo={
            <span aria-hidden="true" className="grid h-14 w-14 place-items-center rounded-full bg-brand-900">
              <Llama />
            </span>
          }
          titulo={fichaDeRacha.titulo}
          texto={fichaDeRacha.texto}
          colorDelTexto={hoyYaCuenta ? "text-brand-200" : "text-fuego-300"}
        />
        {lista && (
          <Ficha
            anillo={
              <AnilloDeFicha fraccion={1}>
                <Palomita />
              </AnilloDeFicha>
            }
            titulo={T.mision.lista}
            texto={textoDeLaMision(lista.m.recompensa, lista.m.cuenta === "aceptacion")}
          />
        )}
        {rangoCerca && siguiente && (
          <Ficha
            anillo={
              <AnilloDeFicha fraccion={siguiente.cumplidos / Math.max(1, siguiente.activos)}>
                <span className="text-[18px] font-extrabold text-white">{siguiente.numero}</span>
              </AnilloDeFicha>
            }
            titulo={T.rango.titulo(siguiente.numero)}
            texto={T.rango.yaLlevas(siguiente.cumplidos, siguiente.activos)}
          />
        )}
      </ul>

      <div className="flex min-w-0 flex-col gap-2 lg:items-end">
        <Link
          href={destino}
          className="inline-flex items-center justify-center rounded-pill border border-fuego-400 bg-fuego-400 px-7 py-3 text-base font-extrabold text-brand-950 transition-[background-color,scale,filter] hover:bg-fuego-300 active:scale-[0.97] active:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white max-lg:w-full"
        >
          {T.aportar}
        </Link>
        <p className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-brand-100">
          {campana ? (
            <>
              <span className="min-w-0 truncate">{T.campana(campana.nombre, campana.aportaronHoy)}</span>
              {campana.aportaronHoy !== null && <Ayuda concepto="aportaronHoy" tono="claro" />}
            </>
          ) : (
            <span>{T.elegirCampana}</span>
          )}
        </p>
      </div>
    </section>
  );
}
