// Tarjetas de la Trayectoria. Desde el 2026-11-22 (presentación «completar tu rango», a pedido del Dr.) la tarjeta
// principal es la de TU rango: lo que pide completarlo con tu avance, y a qué rango pasas al completarlo.

import Ayuda from "./Ayuda";
import { TEXTOS } from "@/lib/gamificacion/textos";
import { buttonClasses } from "@/components/ui/Button";
import ButtonLink from "@/components/ui/ButtonLink";
import ProgressBar from "@/components/ui/ProgressBar";
import { fondoDeAvance } from "@/lib/gamificacion/color-de-avance";
import Tag from "@/components/ui/Tag";
import { rutaDePantalla } from "@/lib/gamificacion/pantallas-de-progreso";
import {
  type FichaDeRangoActual,
  type FichaDeRangoSiguiente,
} from "@/lib/gamificacion/rangos";
import InsigniaDeRango from "./InsigniaDeRango";

const TARJETA = "rounded-lg border border-system-200 bg-white shadow-sm";

function Marca({ cumplido }: { cumplido: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-pill ${cumplido ? "bg-success-100 text-success-800" : "bg-system-100"}`}
    >
      {cumplido && (
        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6L9 17l-5-5" />
        </svg>
      )}
    </span>
  );
}

export function TarjetaDelRangoActual({
  ficha,
  siguiente,
  onAbrir,
  className = "",
}: {
  ficha: FichaDeRangoActual;
  siguiente: FichaDeRangoSiguiente;
  onAbrir: (numero: number) => void;
  className?: string;
}) {
  return (
    <section aria-labelledby="tu-rango-titulo" className={`flex min-w-0 flex-[2_1_520px] flex-col gap-4 p-6 max-md:p-4 ${TARJETA} ${className}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Tag tone="ok">Tu rango</Tag>
          <h2 id="tu-rango-titulo" className="mt-2 text-[26px] font-extrabold leading-tight max-md:text-xl">
            <span className="block text-[15px] font-semibold text-system-700 max-md:text-[13px]">Rango {ficha.numero}</span>
            {ficha.nombre}
          </h2>
          {ficha.descripcion && <p className="mt-1.5 text-sm text-system-700">{ficha.descripcion}</p>}
        </div>
        <InsigniaDeRango numero={ficha.numero} estado="actual" tamano="lg" />
      </div>

      <div className="rounded-lg bg-system-100 px-3.5 py-3">
        <p className="text-[15px] font-bold text-system-900 max-md:text-sm">{ficha.textoQueFalta}</p>
        <p className="mt-0.5 text-[13px] text-system-700">
          Cumples {ficha.cumplidos} de {ficha.requisitos.length}. Completas tu rango cuando cumplas todos a la vez.
        </p>
      </div>

      <ul aria-label={`Lo que pide completar el rango ${ficha.numero}`}>
        {ficha.requisitos.map((r) => (
          <li key={r.clave} className="grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1.5 border-t border-system-100 py-2.5">
            <Marca cumplido={r.cumplido} />
            <span className="flex items-center gap-1 text-sm font-semibold text-system-900">
              {r.etiqueta}
              {r.clave === "racha" && <Ayuda concepto="rachaMaxima" />}
              {r.clave === "excelentes" && <Ayuda concepto="sobresalientes" />}
            </span>
            <span className={`font-mono text-[13px] font-bold ${r.cumplido ? "text-success-800" : "text-system-900"}`}>{r.textoAvance}</span>
            <span className="col-start-2 col-end-4">
              <ProgressBar pct={r.porcentaje} color={fondoDeAvance(r.cumplido ? 1 : r.porcentaje / 100)} />
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-wrap gap-2.5 border-t border-system-100 pt-3.5">
        <ButtonLink href="/campanas" variant="primary">
          Aportar a una campaña
        </ButtonLink>
        <button type="button" onClick={() => onAbrir(siguiente.numero)} aria-haspopup="dialog" className={buttonClasses("secondary")}>
          {TEXTOS.camino.verLoQueRecibes(siguiente.numero)}
        </button>
      </div>
    </section>
  );
}

export function TrayectoriaCompleta({ total, className = "" }: { total: number; className?: string }) {
  const medallas = rutaDePantalla("medallas");
  return (
    <section aria-labelledby="completa-titulo" className={`flex min-w-0 flex-[2_1_520px] flex-col gap-3 p-7 max-md:p-4 ${TARJETA} ${className}`}>
      <Tag tone="ok" className="self-start">
        {TEXTOS.camino.completoEtiqueta}
      </Tag>
      <h2 id="completa-titulo" className="text-[26px] font-extrabold leading-tight max-md:text-xl">
        {TEXTOS.camino.completoTitulo}
      </h2>
      <p className="max-w-xl text-[15px] text-system-700 max-md:text-sm">
        {TEXTOS.camino.completoTexto(total)}
      </p>
      <div className="mt-2 flex flex-wrap gap-2.5">
        {/* Medallas aún no existe: el botón sale solo cuando tenga ruta (pantallas-de-progreso.ts). */}
        {medallas && (
          <ButtonLink href={medallas} variant="primary">
            {TEXTOS.camino.verLogros}
          </ButtonLink>
        )}
        <ButtonLink href="/campanas" variant={medallas ? "secondary" : "primary"}>
          Aportar a una campaña
        </ButtonLink>
      </div>
    </section>
  );
}
