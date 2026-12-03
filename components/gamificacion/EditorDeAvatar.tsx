"use client";

// Pantalla «Avatar» de Mi progreso (2026-11-29; lienzos «Escritorio · Avatar interactivo», «Teléfono · Avatar» y
// «Estados»): a la izquierda la figura, que se gira arrastrándola o con las flechas, y a la derecha lo que se puede
// cambiar: «Objetos» (un objeto por lugar: cabeza, cuello, espalda, mano y compañía) y «Cómo te ves» (cuerpo, tono de
// piel y peinado). Los cambios son un borrador hasta «Guardar»; «Descartar» los quita.
//
// Se guarda con PUT /api/avatar, que acepta un cambio de ranura por petición: primero «Cómo te ves» y luego cada
// ranura que cambió. Si una falla, lo ya guardado se queda y «Reintentar» sigue con lo que falta; nada se pierde.
// Estados: cuenta nueva (sin objetos), no se guardó (sin red o un objeto que el servidor rechaza, con la ranura
// marcada) y cargando (silueta hasta tener todas las capas). Solo la persona ve su avatar (decisión del 25 nov).
// Los objetos que aún no tiene se ven como candado con su rango, o «por descubrir» si son de misión sorpresa: el
// servidor no manda nada de ellos. Texto en TEXTOS.avatar.pantalla. Datos: app/(dashboard)/progreso/avatar/page.tsx.

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BASE_PATH } from "@/lib/base-path";
import { buttonClasses } from "@/components/ui/Button";
import {
  ANGULOS,
  PEINADOS,
  RANURAS,
  TONOS_DE_PIEL,
  type Apariencia,
  type CapasDelManifiesto,
  type Cuerpo,
  type Pose,
  type Ranura,
} from "@/lib/gamificacion/avatar-figura";
import { OBJETOS_DEL_AVATAR, type ObjetoDelAvatar } from "@/lib/gamificacion/objetos-avatar";
import { TEXTOS } from "@/lib/gamificacion/textos";
import FiguraDelAvatar from "./FiguraDelAvatar";
import { SiluetaDeLaFigura } from "./EsqueletoDelAvatar";

const T = TEXTOS.avatar.pantalla;

export type DatosDelEditor = {
  rango: number;
  nombreDelRango: string;
  etapa: number;
  totalDeEtapas: number;
  /** Rango en que la figura vuelve a cambiar, o null si ya está en la última etapa. */
  proximoCambio: number | null;
  apariencia: Apariencia;
  /** Claves de los objetos que la persona ya tiene. */
  poseidos: string[];
  huella: string;
  capas: CapasDelManifiesto;
};

type Borrador = {
  cuerpo: Cuerpo;
  piel: (typeof TONOS_DE_PIEL)[number];
  peinado: string;
  equipo: Record<Ranura, string | null>;
  pose: Pose;
};

const aBorrador = (a: Apariencia): Borrador => ({
  cuerpo: a.cuerpo,
  piel: a.piel,
  peinado: a.peinado,
  equipo: { cabeza: a.cabeza ?? null, cuello: a.cuello ?? null, espalda: a.espalda ?? null, mano: a.mano?.objeto ?? null, compania: a.compania ?? null },
  pose: a.mano?.pose ?? "colgado",
});

const aApariencia = (b: Borrador): Apariencia => ({
  cuerpo: b.cuerpo,
  piel: b.piel,
  peinado: b.peinado,
  cabeza: b.equipo.cabeza,
  cuello: b.equipo.cuello,
  espalda: b.equipo.espalda,
  mano: b.equipo.mano ? { objeto: b.equipo.mano, pose: b.pose } : null,
  compania: b.equipo.compania,
});

/** ¿Cambió «Cómo te ves»? (cuerpo, piel o peinado) */
const cambioElAspecto = (a: Borrador, b: Borrador) => a.cuerpo !== b.cuerpo || a.piel !== b.piel || a.peinado !== b.peinado;
const cambioLaRanura = (a: Borrador, b: Borrador, r: Ranura) => a.equipo[r] !== b.equipo[r] || (r === "mano" && !!b.equipo.mano && a.pose !== b.pose);

/** Color del tono de piel, tomado de la propia figura (promedio de la capa de piel de frente). */
const COLOR_DE_PIEL: Record<(typeof TONOS_DE_PIEL)[number], string> = { 1: "#f6e8c7", 2: "#e4ac81", 3: "#9e6d58" };

const TRAZOS = {
  candado: "M7 11V7a5 5 0 0 1 10 0v4 M5 11h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z",
  prohibido: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M5.6 5.6l12.8 12.8",
  palomita: "M20 6 9 17l-5-5",
  alerta: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 8v4 M12 16h.01",
  izquierda: "M15 18l-6-6 6-6",
  derecha: "M9 18l6-6-6-6",
} as const;

function Icono({ trazo, className = "h-5 w-5", grosor = 1.9 }: { trazo: string; className?: string; grosor?: number }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className} fill="none" stroke="currentColor" strokeWidth={grosor} strokeLinecap="round" strokeLinejoin="round">
      <path d={trazo} />
    </svg>
  );
}

const ENFOQUE = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600";
const ETIQUETA_MONO = "font-mono text-[10.5px] font-semibold uppercase tracking-wide text-system-500";

/** Casilla del inventario: marcada con borde azul y palomita; la que aún no se gana va punteada y sin acción. */
function Casilla({
  marcada = false,
  bloqueada = false,
  etiqueta,
  alPulsar,
  desactivada = false,
  conError = false,
  children,
}: {
  marcada?: boolean;
  bloqueada?: boolean;
  etiqueta: string;
  alPulsar?: () => void;
  desactivada?: boolean;
  conError?: boolean;
  children: ReactNode;
}) {
  const base = "relative flex h-full min-h-[92px] w-full flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-center text-[12px] font-semibold leading-tight";
  if (bloqueada) {
    return (
      <div role="img" aria-label={etiqueta} className={`${base} border border-dashed border-system-300 bg-system-50 text-system-600`}>
        {children}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={alPulsar}
      disabled={desactivada}
      aria-pressed={marcada}
      aria-label={etiqueta}
      className={`${base} transition-[border-color,background-color,scale] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none motion-reduce:active:scale-100 ${ENFOQUE} ${
        marcada
          ? "border-2 border-brand-600 bg-brand-50 text-system-900"
          : conError
            ? "border-2 border-error-600 bg-error-50 text-system-900"
            : "border border-system-200 bg-white text-system-900 hover:border-brand-600"
      }`}
    >
      {children}
      {marcada && (
        <span aria-hidden="true" className="absolute right-1.5 top-1.5 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-brand-600 text-white">
          <Icono trazo={TRAZOS.palomita} className="h-3 w-3" grosor={3} />
        </span>
      )}
    </button>
  );
}

function IconoDelObjeto({ clave, huella }: { clave: string; huella: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- icono privado del servidor, ya optimizado (WebP 160x160)
    <img src={`${BASE_PATH}/api/avatar/iconos/${clave}?v=${encodeURIComponent(huella)}`} alt="" width={40} height={40} draggable={false} className="h-10 w-10 select-none object-contain" />
  );
}

/** Objetos de una ranura en el orden del inventario: los que tiene (por rango), los que faltan (por rango) y los de sorpresa por descubrir. */
function objetosDeLaRanura(ranura: Ranura, poseidos: ReadonlySet<string>) {
  const todos = OBJETOS_DEL_AVATAR.filter((o) => o.ranura === ranura);
  const porRango = (a: ObjetoDelAvatar, b: ObjetoDelAvatar) => (a.rango ?? 99) - (b.rango ?? 99);
  const tiene = todos.filter((o) => poseidos.has(o.clave)).sort(porRango);
  const faltan = todos.filter((o) => !poseidos.has(o.clave) && o.origen === "rango").sort(porRango);
  const porDescubrir = todos.filter((o) => !poseidos.has(o.clave) && o.origen === "sorpresa").length;
  return { total: todos.length, tiene, faltan, porDescubrir };
}

const ORDEN_DE_ANGULOS = ANGULOS as readonly number[];
const INDICE_DE_FRENTE = ORDEN_DE_ANGULOS.indexOf(0);
/** Píxeles de arrastre que valen un ángulo. */
const PX_POR_ANGULO = 42;

export default function EditorDeAvatar({ datos }: { datos: DatosDelEditor }) {
  const router = useRouter();
  const { apariencia: inicial, huella, capas, etapa } = datos;
  const poseidos = useMemo(() => new Set(datos.poseidos), [datos.poseidos]);

  const [guardado, setGuardado] = useState<Borrador>(() => aBorrador(inicial));
  const [borrador, setBorrador] = useState<Borrador>(() => aBorrador(inicial));
  const [pestana, setPestana] = useState<"objetos" | "aspecto">("objetos");
  const [indice, setIndice] = useState(INDICE_DE_FRENTE);
  const [vista, setVista] = useState<"frente" | "espalda">("frente");
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null);
  const [lista, setLista] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState<{ tipo: "red" | "servidor"; texto: string; ranura?: Ranura } | null>(null);
  const escenario = useRef<HTMLDivElement>(null);
  const arrastre = useRef<{ x: number; indice: number } | null>(null);

  const hayCambios = cambioElAspecto(guardado, borrador) || RANURAS.some((r) => cambioLaRanura(guardado, borrador, r));
  const sinObjetos = poseidos.size === 0;

  // Avisa si se intenta salir con cambios sin guardar.
  useEffect(() => {
    if (!hayCambios) return;
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", alSalir);
    return () => window.removeEventListener("beforeunload", alSalir);
  }, [hayCambios]);

  const alListaLaFigura = useCallback(() => setLista(true), []);

  const aparienciaDeLaVista = useMemo(() => {
    const a = aApariencia(borrador);
    return vista === "espalda" && vistaPrevia ? { ...a, espalda: vistaPrevia } : a;
  }, [borrador, vista, vistaPrevia]);

  const editar = (cambios: (b: Borrador) => Borrador) => {
    setBorrador(cambios);
    setError(null);
    setAviso("");
  };
  const poner = (ranura: Ranura, clave: string | null) => {
    editar((b) => ({ ...b, equipo: { ...b.equipo, [ranura]: clave } }));
    if (ranura === "espalda") setVistaPrevia(null);
  };
  const cambiarCuerpo = (cuerpo: Cuerpo) => editar((b) => (b.cuerpo === cuerpo ? b : { ...b, cuerpo, peinado: PEINADOS[cuerpo][0] }));

  const girar = (paso: number) => setIndice((i) => Math.min(ORDEN_DE_ANGULOS.length - 1, Math.max(0, i + paso)));
  const puedeGirar = lista && vista === "frente";

  const alPulsarEscenario = (e: PointerEvent<HTMLDivElement>) => {
    if (!puedeGirar) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    arrastre.current = { x: e.clientX, indice };
  };
  const alMoverEscenario = (e: PointerEvent<HTMLDivElement>) => {
    const a = arrastre.current;
    if (!a || !puedeGirar) return;
    // Arrastrar a la derecha vuelve la cara de la figura hacia la derecha.
    setIndice(Math.min(ORDEN_DE_ANGULOS.length - 1, Math.max(0, a.indice + Math.round((e.clientX - a.x) / PX_POR_ANGULO))));
  };
  const alSoltarEscenario = () => {
    arrastre.current = null;
  };
  const alTeclearEnEscenario = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!puedeGirar) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      girar(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      girar(1);
    }
  };

  const verDeEspalda = (clave: string) => {
    setVistaPrevia(clave);
    setVista("espalda");
    const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    escenario.current?.scrollIntoView({ behavior: reducido ? "auto" : "smooth", block: "nearest" });
  };
  const volverAlFrente = () => {
    setVista("frente");
    setVistaPrevia(null);
  };

  const descartar = () => {
    setBorrador(guardado);
    setError(null);
    setAviso("");
    setVistaPrevia(null);
    setVista("frente");
  };

  async function enviar(cuerpo: unknown): Promise<{ ok: true } | { ok: false; estado: number; mensaje: string }> {
    try {
      const respuesta = await fetch(`${BASE_PATH}/api/avatar`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
      if (respuesta.ok) return { ok: true };
      const json = (await respuesta.json().catch(() => null)) as { error?: string } | null;
      return { ok: false, estado: respuesta.status, mensaje: json?.error ?? "" };
    } catch {
      return { ok: false, estado: 0, mensaje: "" };
    }
  }

  async function guardar() {
    if (guardando || !hayCambios) return;
    setGuardando(true);
    setError(null);
    setAviso("");
    let base = guardado;

    if (cambioElAspecto(base, borrador)) {
      const r = await enviar({ cuerpo: borrador.cuerpo, piel: borrador.piel, peinado: borrador.peinado });
      if (!r.ok) {
        setError(r.estado === 0 || r.estado >= 500 ? { tipo: "red", texto: T.noSeGuardo } : { tipo: "servidor", texto: r.mensaje || T.noSeGuardo });
        setGuardando(false);
        return;
      }
      base = { ...base, cuerpo: borrador.cuerpo, piel: borrador.piel, peinado: borrador.peinado };
      setGuardado(base);
    }
    for (const ranura of RANURAS) {
      if (!cambioLaRanura(base, borrador, ranura)) continue;
      const equipar = { ranura, objeto: borrador.equipo[ranura], ...(ranura === "mano" && borrador.equipo.mano ? { pose: borrador.pose } : {}) };
      const r = await enviar({ equipar });
      if (!r.ok) {
        if (r.estado === 0 || r.estado >= 500) setError({ tipo: "red", texto: T.noSeGuardo });
        else {
          // El servidor rechazó ese objeto: casi siempre porque ya no está en el inventario.
          const sinInventario = r.mensaje === TEXTOS.avatar.errores.noLoTienes;
          setError({ tipo: "servidor", ranura, texto: sinInventario ? T.noEstaEnTuInventario(T.ranuras[ranura]) : r.mensaje || T.noSeGuardo });
        }
        setGuardando(false);
        return;
      }
      base = { ...base, equipo: { ...base.equipo, [ranura]: borrador.equipo[ranura] }, pose: ranura === "mano" && borrador.equipo.mano ? borrador.pose : base.pose };
      setGuardado(base);
    }
    setGuardando(false);
    setAviso(T.guardado);
    router.refresh();
  }

  const proximo = datos.proximoCambio;
  const bloqueado = error?.tipo === "servidor"; // «Guardar» espera a que cambie algo, para no repetir el mismo rechazo
  const huboError = error !== null;

  // ── Figura ────────────────────────────────────────────────────────────────
  const grados = vista === "espalda" ? 180 : ORDEN_DE_ANGULOS[indice];
  const tarjetaDeLaFigura = (
    <section aria-label={T.figura(datos.nombreDelRango, etapa)} className="rounded-lg border border-system-200 bg-white p-5 shadow-sm max-md:p-4 lg:sticky lg:top-4">
      <p className="font-mono text-[11.5px] font-bold uppercase tracking-wide text-brand-700">{T.eyebrow(datos.rango, etapa, datos.totalDeEtapas)}</p>
      <h2 className="mt-0.5 text-[22px] font-extrabold leading-tight text-system-900 max-md:text-xl">{datos.nombreDelRango}</h2>

      <div
        ref={escenario}
        tabIndex={0}
        role="group"
        aria-label={`${T.figura(datos.nombreDelRango, etapa)}. ${T.anguloActual(grados)}.`}
        aria-describedby="avatar-giro"
        onPointerDown={alPulsarEscenario}
        onPointerMove={alMoverEscenario}
        onPointerUp={alSoltarEscenario}
        onPointerCancel={alSoltarEscenario}
        onKeyDown={alTeclearEnEscenario}
        className={`relative mt-3 aspect-[17/18] w-full touch-pan-y select-none overflow-hidden rounded-xl bg-system-100 ${puedeGirar ? "cursor-grab active:cursor-grabbing" : ""} ${ENFOQUE}`}
      >
        {!lista && <SiluetaDeLaFigura className="absolute inset-0 rounded-none" />}
        <FiguraDelAvatar apariencia={aparienciaDeLaVista} etapa={etapa} capas={capas} huella={huella} angulo={ORDEN_DE_ANGULOS[indice]} vista={vista} alListaLaFigura={alListaLaFigura} className="h-full w-full" />
        <span aria-hidden="true" className="absolute right-3 top-3 rounded-pill bg-white/85 px-2.5 py-0.5 font-mono text-[11.5px] font-semibold text-system-700">
          {T.angulo(grados)}
        </span>
        {vista === "espalda" && (
          <button
            type="button"
            onClick={volverAlFrente}
            onPointerDown={(e) => e.stopPropagation()}
            className={`absolute left-3 top-3 rounded-pill border border-system-300 bg-white/90 px-3 py-1 text-[12.5px] font-bold text-system-900 hover:border-brand-600 ${ENFOQUE}`}
          >
            {T.volverAlFrente}
          </button>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => girar(-1)}
          disabled={!puedeGirar || indice === 0}
          aria-label={T.girarIzquierda}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-system-300 bg-white text-system-900 transition-[scale] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 ${ENFOQUE}`}
        >
          <Icono trazo={TRAZOS.izquierda} />
        </button>
        <div role="group" aria-label={T.anguloActual(grados)} className="flex items-center">
          {ORDEN_DE_ANGULOS.map((angulo, i) => (
            <button
              key={angulo}
              type="button"
              onClick={() => setIndice(i)}
              disabled={!puedeGirar}
              aria-label={T.angulo(angulo)}
              aria-current={vista === "frente" && i === indice ? "true" : undefined}
              className={`flex h-7 w-6 items-center justify-center disabled:cursor-not-allowed ${ENFOQUE}`}
            >
              <span className={`block rounded-full transition-[background-color,width,height] ${vista === "frente" && i === indice ? "h-3 w-3 bg-brand-600" : "h-2 w-2 bg-system-300"}`} />
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => girar(1)}
          disabled={!puedeGirar || indice === ORDEN_DE_ANGULOS.length - 1}
          aria-label={T.girarDerecha}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-system-300 bg-white text-system-900 transition-[scale] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 ${ENFOQUE}`}
        >
          <Icono trazo={TRAZOS.derecha} />
        </button>
      </div>
      <p id="avatar-giro" className="mt-3 text-center text-[12.5px] text-system-600">
        <span className="max-md:hidden">{T.giroEscritorio}</span>
        <span className="md:hidden">{T.giroMovil}</span>
      </p>

      <div className="mt-4 space-y-1 border-t border-system-200 pt-4 text-[13px] text-system-600 max-md:hidden">
        <p>
          {proximo ? (
            <>
              {T.cambiaOtraVez.antes} <strong className="text-system-900">{T.cambiaOtraVez.rango(proximo)}</strong>.
            </>
          ) : (
            T.ultimaEtapa
          )}
        </p>
        <p>{T.soloTu}</p>
      </div>
    </section>
  );

  // ── Inventario ────────────────────────────────────────────────────────────
  const ranuraDelInventario = (ranura: Ranura) => {
    const { total, tiene, faltan, porDescubrir } = objetosDeLaRanura(ranura, poseidos);
    const puesto = borrador.equipo[ranura];
    const nombreDeRanura = T.ranuras[ranura];
    const marcadoConError = error?.ranura === ranura;
    const unoALaVez = ranura === "cuello" && tiene.length > 1;
    const titulo = `ranura-${ranura}`;
    return (
      <section aria-labelledby={titulo} className="space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 id={titulo} className="flex items-baseline gap-1.5 text-[15px] font-extrabold text-system-900">
            {nombreDeRanura}
            <span className={ETIQUETA_MONO}>{T.deTotal(tiene.length, total)}</span>
          </h3>
          {unoALaVez && (
            <p className="text-[12.5px] text-system-600">
              <span className="max-md:hidden">{T.unoALaVez(tiene.map((o) => o.nombre))}</span>
              <span className="md:hidden">{T.unoALaVezCorto}</span>
            </p>
          )}
          {ranura === "mano" && (
            <div className="flex items-center gap-2 text-[12.5px] text-system-600">
              <span id="avatar-pose" className="max-md:sr-only">
                {T.comoLoLleva}
              </span>
              <div role="radiogroup" aria-labelledby="avatar-pose" className="flex gap-1.5">
                {(["colgado", "mano"] as const).map((pose) => (
                  <button
                    key={pose}
                    type="button"
                    role="radio"
                    aria-checked={borrador.pose === pose}
                    disabled={!puesto}
                    onClick={() => editar((b) => ({ ...b, pose }))}
                    className={`min-h-9 rounded-pill border px-3.5 text-[13px] font-bold disabled:cursor-not-allowed disabled:opacity-45 ${ENFOQUE} ${
                      borrador.pose === pose ? "border-brand-600 bg-brand-50 text-system-900" : "border-system-300 bg-white text-system-700 hover:border-brand-600"
                    }`}
                  >
                    {T.poses[pose]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1.5 md:mx-0 md:grid md:grid-cols-5 md:overflow-visible md:px-0 md:pb-0">
          <li className="w-[88px] shrink-0 md:w-auto">
            <Casilla marcada={puesto === null} etiqueta={T.nadaEn(nombreDeRanura)} alPulsar={() => poner(ranura, null)} conError={marcadoConError}>
              <Icono trazo={TRAZOS.prohibido} className="h-7 w-7 text-system-500" grosor={1.7} />
              <span>{T.nada}</span>
            </Casilla>
          </li>
          {tiene.map((o) => (
            <li key={o.clave} className="w-[88px] shrink-0 md:w-auto">
              <div className="flex h-full flex-col">
                <Casilla marcada={puesto === o.clave} etiqueta={o.nombre} alPulsar={() => poner(ranura, o.clave)} conError={marcadoConError && puesto === o.clave}>
                  {o.origen === "sorpresa" && (
                    <span className="absolute left-1 top-1 rounded bg-warning-100 px-1 font-mono text-[8.5px] font-bold uppercase tracking-wide text-warning-700">{T.sorpresa}</span>
                  )}
                  <IconoDelObjeto clave={o.clave} huella={huella} />
                  <span className="line-clamp-2 md:line-clamp-3">{o.nombre}</span>
                </Casilla>
                {ranura === "espalda" && (
                  <button type="button" onClick={() => verDeEspalda(o.clave)} className={`mt-1.5 self-center text-[12.5px] font-semibold text-brand-700 underline underline-offset-2 max-md:hidden ${ENFOQUE}`}>
                    {T.verDeEspalda}
                  </button>
                )}
              </div>
            </li>
          ))}
          {faltan.map((o) => (
            <li key={o.clave} className="w-[88px] shrink-0 md:w-auto">
              <Casilla bloqueada etiqueta={T.bloqueadoPorRango(o.nombre, o.rango ?? 0)}>
                <Icono trazo={TRAZOS.candado} className="h-4 w-4 text-system-500" />
                <span className="line-clamp-3">{o.nombre}</span>
                <span className={ETIQUETA_MONO}>{T.rango(o.rango ?? 0)}</span>
              </Casilla>
            </li>
          ))}
          {porDescubrir > 0 && (
            <li className="w-[88px] shrink-0 md:w-auto">
              <Casilla bloqueada etiqueta={T.bloqueadoPorSorpresa(porDescubrir)}>
                <Icono trazo={TRAZOS.candado} className="h-4 w-4 text-system-500" />
                <span>{T.porDescubrir(porDescubrir)}</span>
                <span className={ETIQUETA_MONO}>{T.sorpresa}</span>
              </Casilla>
            </li>
          )}
        </ul>

        {ranura === "espalda" && puesto && (
          <button type="button" onClick={() => verDeEspalda(puesto)} className={`text-[13px] font-semibold text-brand-700 underline underline-offset-2 md:hidden ${ENFOQUE}`}>
            {T.verDeEspaldaDe(OBJETOS_DEL_AVATAR.find((o) => o.clave === puesto)?.nombre ?? "")}
          </button>
        )}
      </section>
    );
  };

  const primerObjeto = OBJETOS_DEL_AVATAR.filter((o) => o.origen === "rango" && o.rango).sort((a, b) => (a.rango ?? 99) - (b.rango ?? 99))[0];
  const objetos = sinObjetos ? (
    <div className="space-y-4">
      <div className="rounded-xl bg-brand-50 px-4 py-3">
        <p className="text-[14.5px] font-extrabold text-system-900">{T.sinObjetosTitulo}</p>
        {primerObjeto && <p className="mt-0.5 text-[13.5px] text-system-700">{T.sinObjetos(primerObjeto.nombre, primerObjeto.rango ?? 2)}</p>}
      </div>
      <ul className="flex flex-wrap gap-2">
        {RANURAS.map((r) => (
          <li key={r} className="rounded-pill border border-dashed border-system-300 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wide text-system-600">
            {T.ranuras[r]} {T.deTotal(0, objetosDeLaRanura(r, poseidos).total)}
          </li>
        ))}
      </ul>
      <div className="flex justify-end">
        <button type="button" onClick={() => setPestana("aspecto")} className={`${buttonClasses("secondary", "md", "min-h-11 border-brand-300 text-brand-700")}`}>
          {T.elegirComoTeVes}
        </button>
      </div>
    </div>
  ) : (
    <div className="space-y-6">
      {RANURAS.map((r) => (
        <div key={r}>{ranuraDelInventario(r)}</div>
      ))}
    </div>
  );

  const aspecto = (
    <div className="space-y-6">
      <section aria-labelledby="aspecto-cuerpo" className="space-y-2.5">
        <h3 id="aspecto-cuerpo" className="text-[15px] font-extrabold text-system-900">
          {T.cuerpo}
        </h3>
        <ul className="grid max-w-sm grid-cols-2 gap-2">
          {(["hombre", "mujer"] as const).map((c) => (
            <li key={c}>
              <Casilla marcada={borrador.cuerpo === c} etiqueta={T.cuerpos[c]} alPulsar={() => cambiarCuerpo(c)}>
                <span className="text-[13.5px]">{T.cuerpos[c]}</span>
              </Casilla>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="aspecto-piel" className="space-y-2.5">
        <h3 id="aspecto-piel" className="text-[15px] font-extrabold text-system-900">
          {T.piel}
        </h3>
        <ul className="grid max-w-sm grid-cols-3 gap-2">
          {TONOS_DE_PIEL.map((tono) => (
            <li key={tono}>
              <Casilla marcada={borrador.piel === tono} etiqueta={T.tono(tono)} alPulsar={() => editar((b) => ({ ...b, piel: tono }))}>
                <span aria-hidden="true" className="block h-8 w-8 rounded-full border border-system-300" style={{ backgroundColor: COLOR_DE_PIEL[tono] }} />
                <span>{T.tono(tono)}</span>
              </Casilla>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="aspecto-peinado" className="space-y-2.5">
        <h3 id="aspecto-peinado" className="text-[15px] font-extrabold text-system-900">
          {T.peinado}
        </h3>
        <ul className="grid max-w-sm grid-cols-3 gap-2">
          {PEINADOS[borrador.cuerpo].map((p) => (
            <li key={p}>
              <Casilla marcada={borrador.peinado === p} etiqueta={T.peinados[p] ?? p} alPulsar={() => editar((b) => ({ ...b, peinado: p }))}>
                <span className="text-[13px]">{T.peinados[p] ?? p}</span>
              </Casilla>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );

  const alTeclearPestanas = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const siguiente = pestana === "objetos" ? "aspecto" : "objetos";
    setPestana(siguiente);
    document.getElementById(`avatar-pestana-${siguiente}`)?.focus();
  };

  // ── Barra de guardado: en escritorio, el pie del panel; en teléfono, una barra fija abajo solo si hay algo que decir ──
  const barra = (
    <div
      className={`border-t border-system-200 bg-white px-5 py-3.5 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-30 max-md:px-4 max-md:pb-[max(0.875rem,env(safe-area-inset-bottom))] max-md:shadow-[0_-4px_16px_rgba(0,0,0,0.08)] ${
        hayCambios || huboError ? "" : "max-md:hidden"
      }`}
    >
      {huboError && (
        <div role="alert" className="mb-3 rounded-xl border border-system-200 bg-white p-3.5 max-md:mb-2.5 max-md:border-0 max-md:p-0">
          <p className="flex items-start gap-2 text-[13.5px] font-bold text-error-700">
            <Icono trazo={TRAZOS.alerta} className="mt-0.5 h-[18px] w-[18px] shrink-0" />
            <span>{error?.texto}</span>
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <p className={`text-[13.5px] max-md:flex-1 ${hayCambios ? "font-semibold text-warning-700" : "text-system-600"}`}>{hayCambios ? T.sinGuardar : T.asiSeVe}</p>
        <div className="flex items-center gap-2 max-md:flex-1 max-md:justify-end">
          {hayCambios && (
            <button type="button" onClick={descartar} disabled={guardando} className={buttonClasses("secondary", "md", "min-h-11")}>
              {T.descartar}
            </button>
          )}
          <button
            type="button"
            onClick={guardar}
            disabled={!hayCambios || guardando || bloqueado}
            className={buttonClasses("primary", "md", "min-h-11 min-w-28 disabled:border-system-200 disabled:bg-system-200 disabled:text-system-600 disabled:opacity-100")}
          >
            {guardando ? T.guardando : error?.tipo === "red" ? T.reintentar : T.guardar}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`grid items-start gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] ${hayCambios || huboError ? "max-md:pb-24" : ""}`}>
      {tarjetaDeLaFigura}

      <section className="min-w-0 overflow-hidden rounded-lg border border-system-200 bg-white shadow-sm">
        <div className="space-y-5 p-5 max-md:p-4">
          <div role="tablist" aria-label={T.pestanas.etiqueta} onKeyDown={alTeclearPestanas} className="inline-flex rounded-pill bg-system-100 p-1 max-md:flex">
            {(["objetos", "aspecto"] as const).map((clave) => (
              <button
                key={clave}
                id={`avatar-pestana-${clave}`}
                type="button"
                role="tab"
                aria-selected={pestana === clave}
                aria-controls={`avatar-panel-${clave}`}
                tabIndex={pestana === clave ? 0 : -1}
                onClick={() => setPestana(clave)}
                className={`min-h-11 rounded-pill px-6 text-[14.5px] font-bold transition-[background-color,box-shadow] max-md:flex-1 ${ENFOQUE} ${
                  pestana === clave ? "bg-white text-system-900 shadow-sm" : "text-system-600 hover:text-system-900"
                }`}
              >
                {clave === "objetos" ? T.pestanas.objetos : T.pestanas.comoTeVes}
              </button>
            ))}
          </div>
          <p className="text-[13.5px] text-system-600">{pestana === "objetos" ? T.introObjetos : T.introComoTeVes}</p>
          <div id={`avatar-panel-${pestana}`} role="tabpanel" aria-labelledby={`avatar-pestana-${pestana}`}>
            {pestana === "objetos" ? objetos : aspecto}
          </div>
        </div>
        {barra}
      </section>

      <p role="status" aria-live="polite" className="sr-only">
        {aviso}
      </p>
    </div>
  );
}
