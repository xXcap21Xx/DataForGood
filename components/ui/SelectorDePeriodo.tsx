"use client";

// Selector del periodo de las gráficas (2026-11-22, a pedido del usuario: búsquedas por históricos). Reemplaza al
// selector de rango de /usuarios/dashboard y /aportes/dashboard y lo usan todas las pantallas con gráfica de
// tiempo (components/ui/GraficaDeTiempo). Primero Hoy, Esta semana, Este mes y Este año (calendario), luego "Todo el
// histórico" y "Fechas específicas", que abre Desde / Hasta (ui/CampoDeFecha, DD/MM/AAAA) con "Aplicar".
// El periodo vive en la URL (?periodo= o ?desde=&hasta=; lib/periodo.ts), no en estado: la vista se puede
// recargar o compartir y el servidor recalcula. El periodo por defecto de la pantalla no se escribe.
// `variante="botones"` (2026-11-30, a pedido del usuario, solo en el panel del SuperUsuario): los atajos a la vista como
// botones en una cápsula (el elegido en azul), "Fechas" abre un recuadro con Desde / Hasta, Cancelar y Aplicar, y
// debajo el rango que se está viendo ("Del 1 al 30 nov 2026"). La zona de usuario sigue con la lista ("lista").

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import Button from "@/components/ui/Button";
import CampoDeFecha from "@/components/ui/CampoDeFecha";
import { hoyEnTepic } from "@/lib/fecha-de-tepic";
import { OPCIONES_DE_PERIODO, textoDelRango, type ClaveDePeriodo, type Periodo } from "@/lib/periodo";

const CLASE_SELECT =
  "min-h-[38px] rounded border border-system-300 bg-white px-3 py-2 text-sm text-system-900 outline-none transition-colors focus:border-brand-600 disabled:opacity-60";

function haceDias(dias: number): string {
  const [anio, mes, dia] = hoyEnTepic().split("-").map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia - dias)).toISOString().slice(0, 10);
}

type Props = {
  periodo: Periodo;
  /** El de la pantalla: elegirlo deja la URL sin ?periodo=. */
  defecto: ClaveDePeriodo;
  /** Para dejar fuera algún atajo; por defecto, todos. */
  opciones?: ClaveDePeriodo[];
  /** "lista" (por defecto, zona de usuario) o "botones" (panel del SuperUsuario). */
  variante?: "lista" | "botones";
};

export default function SelectorDePeriodo({ variante = "lista", ...props }: Props) {
  return variante === "botones" ? <BotonesDePeriodo {...props} /> : <ListaDePeriodo {...props} />;
}

/** La navegación común: escribe el periodo en la URL sin bajar la página. */
function useIrAlPeriodo() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pendiente, iniciar] = useTransition();
  function ir(cambios: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const nombre of ["periodo", "desde", "hasta", "rango"]) params.delete(nombre);
    for (const [nombre, valor] of Object.entries(cambios)) if (valor) params.set(nombre, valor);
    const qs = params.toString();
    iniciar(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }
  return { ir, pendiente };
}

/** El error de unas fechas específicas, o "" si están bien. */
function errorDeFechas(desde: string, hasta: string): string {
  if (!desde || !hasta) return "Escribe las dos fechas.";
  if (desde > hasta) return "La fecha inicial va antes de la final.";
  return "";
}

/** Nombres cortos de los botones; el completo va en el title y para el lector de pantalla. */
const NOMBRE_CORTO: Record<ClaveDePeriodo, string> = {
  hoy: "Hoy",
  semana: "Semana",
  mes: "Mes",
  anio: "Año",
  historico: "Todo",
  personalizado: "Fechas",
};

function BotonesDePeriodo({ periodo, defecto, opciones }: Omit<Props, "variante">) {
  const { ir, pendiente } = useIrAlPeriodo();
  const idPanel = useId();
  const [clave, setClave] = useState<ClaveDePeriodo>(periodo.clave);
  const [abierto, setAbierto] = useState(false);
  const [desde, setDesde] = useState(periodo.desde ?? haceDias(29));
  const [hasta, setHasta] = useState(periodo.hasta ?? hoyEnTepic());
  const [error, setError] = useState("");
  const contenedor = useRef<HTMLDivElement>(null);
  const botonDeFechas = useRef<HTMLButtonElement>(null);

  const lista = OPCIONES_DE_PERIODO.filter((o) => !opciones || opciones.includes(o.clave) || o.clave === "personalizado");

  // El recuadro de fechas se cierra con Escape o con un clic fuera.
  useEffect(() => {
    if (!abierto) return;
    function alClic(e: MouseEvent) {
      if (contenedor.current && !contenedor.current.contains(e.target as Node)) setAbierto(false);
    }
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAbierto(false);
        botonDeFechas.current?.focus();
      }
    }
    document.addEventListener("mousedown", alClic);
    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("mousedown", alClic);
      document.removeEventListener("keydown", alTeclear);
    };
  }, [abierto]);

  function elegir(nueva: ClaveDePeriodo) {
    setError("");
    if (nueva === "personalizado") {
      setAbierto((a) => !a);
      return;
    }
    setAbierto(false);
    if (nueva === clave) return;
    setClave(nueva);
    ir({ periodo: nueva === defecto ? null : nueva });
  }

  function aplicar() {
    const problema = errorDeFechas(desde, hasta);
    setError(problema);
    if (problema) return;
    setClave("personalizado");
    setAbierto(false);
    ir({ desde, hasta });
  }

  // El rango que se ve sale del periodo de la URL (el que ya calculó el servidor), no del botón recién pulsado.
  const rango = textoDelRango(periodo);

  return (
    <div ref={contenedor} className="relative flex flex-col items-start gap-1.5 md:items-end">
      <div
        role="group"
        aria-label="Periodo"
        aria-busy={pendiente}
        className="inline-flex flex-wrap gap-1 rounded-pill border border-system-200 bg-white p-1 shadow-sm"
      >
        {lista.map((o) => {
          const elegido = o.clave === clave;
          const esFechas = o.clave === "personalizado";
          return (
            <button
              key={o.clave}
              ref={esFechas ? botonDeFechas : undefined}
              type="button"
              aria-pressed={elegido}
              aria-expanded={esFechas ? abierto : undefined}
              aria-controls={esFechas ? idPanel : undefined}
              title={o.etiqueta}
              onClick={() => elegir(o.clave)}
              className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-pill px-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
                elegido ? "bg-brand-600 text-white" : "text-system-600 hover:bg-system-100 hover:text-system-900"
              }`}
            >
              {esFechas && (
                <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className="size-3.5 shrink-0">
                  <rect x="2" y="3" width="12" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              )}
              <span aria-hidden="true">{NOMBRE_CORTO[o.clave]}</span>
              <span className="sr-only">{o.etiqueta}</span>
            </button>
          );
        })}
      </div>

      <p className="font-mono text-[11.5px] text-system-500" aria-live="polite">
        {pendiente ? "Buscando…" : rango}
      </p>

      {abierto && (
        <section
          id={idPanel}
          aria-label="Fechas específicas"
          className="absolute right-0 top-full z-30 mt-1 w-[290px] rounded-lg border border-system-200 bg-white p-4 shadow-lg max-md:left-0 max-md:right-auto"
        >
          <h2 className="mb-3 text-sm font-bold text-system-900">Fechas específicas</h2>
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3 text-[13px] text-system-700">
              <span aria-hidden="true">Desde</span>
              <div className="w-40">
                <CampoDeFecha value={desde} onChange={setDesde} aria-label="Desde" />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 text-[13px] text-system-700">
              <span aria-hidden="true">Hasta</span>
              <div className="w-40">
                <CampoDeFecha value={hasta} onChange={setHasta} min={desde || undefined} aria-label="Hasta" />
              </div>
            </div>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-[12px] text-error-700">
              {error}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => setAbierto(false)}>
              Cancelar
            </Button>
            {/* Azul, como el botón elegido de la cápsula (el "primary" de ui/Button es verde). */}
            <button
              type="button"
              disabled={pendiente}
              onClick={aplicar}
              className="inline-flex items-center justify-center rounded-pill border border-brand-600 bg-brand-600 px-3.5 py-2 text-[12.5px] font-bold text-white transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-45"
            >
              Aplicar
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function ListaDePeriodo({ periodo, defecto, opciones }: Omit<Props, "variante">) {
  const { ir, pendiente } = useIrAlPeriodo();
  const id = useId();
  const [clave, setClave] = useState<ClaveDePeriodo>(periodo.clave);
  const [desde, setDesde] = useState(periodo.desde ?? haceDias(29));
  const [hasta, setHasta] = useState(periodo.hasta ?? hoyEnTepic());
  const [error, setError] = useState("");

  const lista = OPCIONES_DE_PERIODO.filter((o) => !opciones || opciones.includes(o.clave) || o.clave === "personalizado");

  function elegir(nueva: ClaveDePeriodo) {
    setClave(nueva);
    setError("");
    if (nueva === "personalizado") return;
    ir({ periodo: nueva === defecto ? null : nueva });
  }

  function aplicar() {
    const problema = errorDeFechas(desde, hasta);
    setError(problema);
    if (problema) return;
    ir({ desde, hasta });
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div>
        <label className="sr-only" htmlFor={id}>
          Periodo
        </label>
        <select
          id={id}
          value={clave}
          disabled={pendiente}
          onChange={(e) => elegir(e.target.value as ClaveDePeriodo)}
          className={CLASE_SELECT}
        >
          {lista.map((o) => (
            <option key={o.clave} value={o.clave}>
              {o.etiqueta}
            </option>
          ))}
        </select>
      </div>

      {clave === "personalizado" && (
        <>
          <div className="w-36">
            <CampoDeFecha value={desde} onChange={setDesde} aria-label="Desde" />
          </div>
          <span className="pb-2.5 text-[12px] text-system-500" aria-hidden="true">
            a
          </span>
          <div className="w-36">
            <CampoDeFecha value={hasta} onChange={setHasta} min={desde || undefined} aria-label="Hasta" />
          </div>
          <Button type="button" size="sm" variant="secondary" disabled={pendiente} onClick={aplicar}>
            {pendiente ? "Buscando…" : "Aplicar"}
          </Button>
        </>
      )}
      {error && (
        <p role="alert" className="w-full text-[12px] text-error-700">
          {error}
        </p>
      )}
    </div>
  );
}
