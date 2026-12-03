// Sección EXP del Resumen (2026-11-29; decisiones del 28 nov): la EXP total con lo de la semana, el avance hacia lo que pide
// tu rango (con la parte rayada de lo que suma el próximo aporte) y los dos últimos movimientos. El rango ya no tiene
// tarjeta propia: aquí es el enlace «rango N» (y su ficha sale arriba solo cuando un aporte lo completa).
// «Ya llevas el 82 %» es el avance real de la EXP del rango, sin regalar nada; «una foto suma de 20 a 40» sale de los
// parámetros vigentes, sin potenciador. Server Component.

import Link from "next/link";
import { NOMBRE_DE_TIPO } from "@/lib/campanas/sistema-opciones";
import { calificacionDesde } from "@/lib/aportes/calificacion";
import { ZONA_DE_CAMPANAS } from "@/lib/fecha-de-tepic";
import type { HistorialDeExp, MovimientoDeExp } from "@/lib/gamificacion/historial-exp-tipos";
import type { ResumenDeProgreso } from "@/lib/gamificacion/progreso-tipos";
import type { ExtrasDelResumen } from "@/lib/gamificacion/resumen-del-dia";
import { TEXTOS } from "@/lib/gamificacion/textos";
import { estaCerca, porcentajeHecho } from "@/lib/gamificacion/uno-mas";
import CalificacionConNombre from "../CalificacionConNombre";
import Ayuda from "../Ayuda";
import BarraConRayado from "./BarraConRayado";
import { COLUMNAS_DE_DOS, FilaDelResumen } from "./FilaDelResumen";

const T = TEXTOS.resumen.exp;
const H = TEXTOS.historialDeExp;
const nf = new Intl.NumberFormat("es-MX");
const MOVIMIENTOS_RECIENTES = 2;

const DIA_EN_TEPIC = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_DE_CAMPANAS, year: "numeric", month: "2-digit", day: "2-digit" });
const FECHA_CORTA = new Intl.DateTimeFormat("es-MX", { timeZone: ZONA_DE_CAMPANAS, day: "numeric", month: "short" });

/** «Hoy», «Ayer» o «12 nov», en la zona de las campañas. */
function cuando(iso: string, hoy: string, ayer: string): string {
  const fecha = new Date(iso);
  const dia = DIA_EN_TEPIC.format(fecha);
  if (dia === hoy) return H.hoy;
  if (dia === ayer) return H.ayer;
  return FECHA_CORTA.format(fecha).replace(/\./g, "");
}

function Reciente({ m, hoy, ayer }: { m: MovimientoDeExp; hoy: string; ayer: string }) {
  const calificacion = m.tipo === "aporte" ? calificacionDesde(m.calificacion) : null;
  const titulo =
    m.tipo === "mision"
      ? m.mision
        ? H.periodicidad(m.mision.periodicidad)
        : H.tipos.mision
      : m.tipo === "aporte"
        ? m.tipoDeDato
          ? NOMBRE_DE_TIPO[m.tipoDeDato]
          : H.tituloAporteSinDatos
        : H.tipos[m.tipo];
  return (
    <li className="flex items-baseline justify-between gap-3 text-[13px]">
      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-system-700">
        <strong className="text-system-900">{titulo}</strong>
        {calificacion && <CalificacionConNombre valor={calificacion} tamano={11} />}
        <span aria-hidden="true">·</span>
        <span>{cuando(m.creadoEn, hoy, ayer)}</span>
      </span>
      <span className={`shrink-0 font-mono text-[13px] font-extrabold ${m.exp < 0 ? "text-error-700" : "text-success-800"}`}>
        <span className="sr-only">{H.expAria(m.exp)}</span>
        <span aria-hidden="true">
          {m.exp > 0 ? "+" : ""}
          {nf.format(m.exp)}
        </span>
      </span>
    </li>
  );
}

const TARJETA = "flex min-w-0 flex-col justify-center gap-1.5 rounded-lg border border-system-200 bg-white px-3.5 py-3";

export default function SeccionDeExp({
  progreso,
  historial,
  extras,
  rutas,
  hoy,
  ayer,
}: {
  progreso: ResumenDeProgreso;
  historial: HistorialDeExp | null;
  extras: ExtrasDelResumen;
  rutas: { rangos: string | null; historial: string | null };
  /** «AAAA-MM-DD» de hoy y de ayer en Tepic. */
  hoy: string;
  ayer: string;
}) {
  const { siguiente } = progreso;
  // Lo que pide completar el rango actual: la ficha «actual» trae cada requisito con su avance.
  const ficha = progreso.fichas[0];
  const exp = ficha?.estado === "actual" ? ficha.requisitos.find((r) => r.clave === "exp") : undefined;
  const foto = extras.expPorFoto;

  // Aportes que faltan, contando lo mínimo que da una foto (la que se nombra en el texto): así «2 aportes» nunca promete de más.
  const aportes = exp && !exp.cumplido && foto ? Math.ceil(exp.faltan / foto.minima) : null;
  const marca = estaCerca(aportes) ? aportes : null;
  const rayado = exp && foto && marca !== null ? Math.min(exp.faltan, foto.maxima) / exp.meta : 0;

  const enlaceDelRango = (texto: string) =>
    rutas.rangos ? (
      <Link href={rutas.rangos} className="font-bold text-brand-700 hover:underline">
        {texto}
      </Link>
    ) : (
      <span className="font-bold">{texto}</span>
    );

  const movimientos = historial?.pagina.movimientos.slice(0, MOVIMIENTOS_RECIENTES) ?? [];

  return (
    <FilaDelResumen
      id="resumen-exp"
      etiqueta={T.titulo}
      ayuda={<Ayuda concepto="exp" />}
      cifra={historial ? nf.format(historial.total) : "—"}
      detalle={extras.expDeLaSemana > 0 ? T.semana(extras.expDeLaSemana) : undefined}
      enlace={rutas.historial ? { texto: T.historial, href: rutas.historial } : null}
      columnas={COLUMNAS_DE_DOS}
    >
      <div className={TARJETA}>
        {siguiente === null ? (
          <p className="text-[13px] text-system-600">{TEXTOS.resumen.ultimoRango}</p>
        ) : exp ? (
          <>
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13.5px] text-system-900">
              <span>
                <span className="font-bold">{T.expPara}</span> {enlaceDelRango(T.rangoN(progreso.rangoActual))}
              </span>
              <span className="font-mono text-[12.5px] font-bold text-system-700">
                {nf.format(Math.min(exp.actual, exp.meta))} / {nf.format(exp.meta)}
              </span>
            </p>
            <BarraConRayado
              hecho={exp.actual / exp.meta}
              rayado={rayado}
              etiqueta={`${nf.format(Math.min(exp.actual, exp.meta))} de ${nf.format(exp.meta)} EXP.${marca !== null ? " La parte rayada es lo que sumaría el próximo aporte." : ""}`}
            />
            <p className="text-[12.5px] text-system-600">
              {exp.cumplido ? (
                <>
                  <span className="font-bold text-success-800">{T.cumplida}</span>
                  {siguiente.activos - siguiente.cumplidos > 0 && ` ${T.faltanRequisitos(siguiente.activos - siguiente.cumplidos)}`}
                </>
              ) : (
                <>
                  {T.yaLlevas(porcentajeHecho(exp.actual, exp.meta))}
                  {foto && ` ${T.unaFotoSuma(foto.minima, foto.maxima)}`}
                </>
              )}
            </p>
          </>
        ) : (
          <>
            <p className="text-[13.5px] text-system-900">
              <span className="font-bold">{T.paraCompletarTu}</span> {enlaceDelRango(T.rangoN(progreso.rangoActual))}
            </p>
            <p className="text-[12.5px] text-system-600">{T.otrosRequisitos(siguiente.cumplidos, siguiente.activos)}</p>
          </>
        )}
      </div>

      <div className={TARJETA}>
        <h3 className="sr-only">{T.recientes}</h3>
        {movimientos.length === 0 ? (
          <p className="text-[12.5px] text-system-600">{T.vacio}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {movimientos.map((m) => (
              <Reciente key={m.id} m={m} hoy={hoy} ayer={ayer} />
            ))}
          </ul>
        )}
      </div>
    </FilaDelResumen>
  );
}
