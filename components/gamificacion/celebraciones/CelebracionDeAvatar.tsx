"use client";

// Celebración «Tu avatar evolucionó» (2026-11-29; lienzo «Ceremonia de evolución · rango 13, paso 2 de 2»). Va después
// de la de rango cuando el ascenso cambia la etapa visual del avatar (la recompensa `etapa_avatar` del ascenso): la
// figura de antes, más chica y apagada, una flecha y la figura nueva grande con su resplandor. Las dos se arman con la
// apariencia de la persona (GET /api/avatar y /api/avatar/manifiesto): sus objetos siguen puestos. No lleva ids propios:
// el ascenso ya lo marca visto la celebración de rango. Textos en TEXTOS.celebraciones.avatar.

import { useEffect, useState } from "react";
import Link from "next/link";
import FiguraDelAvatar from "@/components/gamificacion/FiguraDelAvatar";
import { BASE_PATH } from "@/lib/base-path";
import type { Apariencia, CapasDelManifiesto } from "@/lib/gamificacion/avatar-figura";
import { rutaDePantalla } from "@/lib/gamificacion/pantallas-de-progreso";
import { TEXTOS } from "@/lib/gamificacion/textos";
import { Accion, retraso } from "./piezas";

const T = TEXTOS.celebraciones.avatar;

export type DatosDeAvatar = {
  /** Rango que se alcanzó y su nombre. */
  numero: number;
  nombre: string;
  /** Etapa nueva y cuántas hay. */
  etapa: number;
  total: number;
  /** Rango del siguiente cambio de etapa, o null si es la última. */
  proximo: number | null;
};

type Figura = { apariencia: Apariencia; capas: CapasDelManifiesto; huella: string };

export default function CelebracionDeAvatar({
  datos,
  paso,
  siguiente,
  alSiguiente,
  alCerrar,
}: {
  datos: DatosDeAvatar;
  paso: string | null;
  siguiente: string | null;
  alSiguiente: () => void;
  alCerrar: () => void;
}) {
  const [figura, setFigura] = useState<Figura | null>(null);

  useEffect(() => {
    let vigente = true;
    (async () => {
      try {
        const [estado, manifiesto] = await Promise.all([
          fetch(`${BASE_PATH}/api/avatar`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
          fetch(`${BASE_PATH}/api/avatar/manifiesto`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        ]);
        if (vigente && estado?.data && manifiesto?.data) {
          setFigura({ apariencia: estado.data.apariencia, capas: manifiesto.data.capas, huella: manifiesto.data.huella });
        }
      } catch {
        // Sin figuras queda el texto: la celebración sigue siendo válida.
      }
    })();
    return () => {
      vigente = false;
    };
  }, []);

  const avatar = rutaDePantalla("avatar");
  const estrena = T.estrena[datos.etapa];
  const antes = datos.etapa - 1;

  return (
    <div className="relative flex min-h-full items-center justify-center px-5 py-16">
      {paso && <span className="absolute left-4 top-4 rounded-pill border border-brand-800 px-3 py-1 font-mono text-[12.5px] font-bold uppercase text-brand-300 md:left-6 md:top-5">{paso}</span>}
      <button
        type="button"
        onClick={alCerrar}
        aria-label={TEXTOS.celebraciones.cerrar}
        className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-white/35 text-xl text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-200 md:right-6 md:top-5"
      >
        <span aria-hidden="true">×</span>
      </button>

      <div className="cel-entra flex w-full max-w-[640px] flex-col items-center gap-4 text-center">
        <div className="flex w-full items-end justify-center gap-3 sm:gap-8">
          <figure className="flex flex-col items-center gap-2 opacity-70">
            <div className="h-[170px] w-[130px] sm:h-[220px] sm:w-[165px]">
              {figura && (
                <FiguraDelAvatar apariencia={{ ...figura.apariencia, rostro: "abiertos" }} etapa={antes} capas={figura.capas} huella={figura.huella} conCompania={false} etiqueta={T.antes(antes)} className="h-full w-full" />
              )}
            </div>
            <figcaption className="font-mono text-[11.5px] font-bold uppercase tracking-wide text-brand-300">{T.etapaAntes(antes)}</figcaption>
          </figure>
          <span aria-hidden="true" className="cel-linea mb-24 text-3xl text-success-300" style={retraso(500)}>
            →
          </span>
          <figure className="cel-linea flex flex-col items-center gap-2" style={retraso(300)}>
            <div className="relative h-[250px] w-[190px] sm:h-[330px] sm:w-[250px]">
              <span aria-hidden="true" className="absolute inset-[-12%] rounded-full bg-[radial-gradient(circle,rgba(159,191,244,0.35),transparent_68%)]" />
              {figura && (
                <FiguraDelAvatar apariencia={{ ...figura.apariencia, rostro: "feliz" }} etapa={datos.etapa} capas={figura.capas} huella={figura.huella} conCompania={false} etiqueta={T.ahora(datos.etapa, datos.total)} className="relative h-full w-full" />
              )}
            </div>
            <figcaption className="font-mono text-[11.5px] font-bold uppercase tracking-wide text-success-300">{T.etapaAhora(datos.etapa, datos.total)}</figcaption>
          </figure>
        </div>

        <div className="flex flex-col items-center gap-2">
          <p className="cel-linea font-mono text-[12.5px] font-bold uppercase tracking-wide text-brand-200" style={retraso(600)}>
            {T.eyebrow(datos.numero, datos.nombre)}
          </p>
          <h1 id="celebracion-titulo" className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[44px]">
            {T.titulo}
          </h1>
          <p className="cel-linea max-w-[520px] text-base text-brand-100" style={retraso(800)}>
            {estrena ? `${T.estrenas(estrena)} ` : ""}
            {T.objetosSiguen}
          </p>
          <p className="cel-linea text-[14px] text-brand-200" style={retraso(900)}>
            {datos.proximo ? T.siguienteCambio(datos.proximo) : T.ultimaEtapa}
          </p>
        </div>

        <div className="cel-linea mt-1 flex w-full flex-col-reverse justify-center gap-2.5 sm:w-auto sm:flex-row" style={retraso(1000)}>
          {siguiente ? (
            <>
              <Accion tono="oscuro" href={avatar} alPulsar={alCerrar}>
                {T.verMiAvatar}
              </Accion>
              <Accion tono="principal" alPulsar={alSiguiente} foco>
                {siguiente}
              </Accion>
            </>
          ) : (
            <>
              <Accion tono="oscuro" alPulsar={alCerrar}>
                {TEXTOS.celebraciones.cerrar}
              </Accion>
              {avatar ? (
                <Link
                  href={avatar}
                  onClick={alCerrar}
                  data-foco=""
                  className="inline-flex min-h-12 items-center justify-center rounded-pill bg-white px-6 text-[15px] font-bold text-brand-900 transition-transform duration-150 hover:bg-brand-50 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-200"
                >
                  {T.verMiAvatar}
                </Link>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
