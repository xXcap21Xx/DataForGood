"use client";

// Figura del avatar de gamificación (2026-11-29): apila las capas de la figura (cuerpo, piel, rostro, peinado y lo que
// lleva puesto) a un ángulo dado. Cada hoja de frente trae los 7 ángulos en fila (-90 a 90°, 600x800 cada uno) y se
// recorta con background-position; la vista de espalda es una sola imagen a 180°. La compañía va aparte, de frente y sin
// girar. Las imágenes salen de /api/avatar/capas/ (solo las que la persona ya puede ver). Hasta que llegan todas las
// capas no se pinta nada (sin figuras a medias); después, cada capa nueva aparece al llegar. Texto en TEXTOS.avatar.
// Sirve para la pantalla de Avatar (con giro) y para la celebración de evolución (figuras fijas).

import { useEffect, useMemo, useReducer, useRef } from "react";
import { BASE_PATH } from "@/lib/base-path";
import { ANGULOS, capasDeLaFigura, type Apariencia, type CapasDelManifiesto } from "@/lib/gamificacion/avatar-figura";

export type VistaDeLaFigura = "frente" | "espalda";

const urlDeCapa = (relativa: string, huella: string) => `${BASE_PATH}/api/avatar/capas/${relativa}?v=${encodeURIComponent(huella)}`;

type Capa = { clave: string; url: string };

/** Lo que hay que pintar para una apariencia: las capas de la figura y la imagen de la compañía. */
function capasDe(apariencia: Apariencia, etapa: number, vista: VistaDeLaFigura, capas: CapasDelManifiesto, huella: string) {
  const figura: Capa[] = [];
  for (const clave of capasDeLaFigura(apariencia, etapa, vista)) {
    const relativa = capas[clave]?.[vista];
    if (relativa) figura.push({ clave, url: urlDeCapa(relativa, huella) });
  }
  const mascota = apariencia.compania ? capas[`mascota/${apariencia.compania}`]?.reposo : undefined;
  return { figura, compania: mascota ? urlDeCapa(mascota, huella) : null };
}

/** Cuántas capas hay que tener para dibujar todos los ángulos de una apariencia (para precargar): las de frente y de espalda. */
export function urlsDeLaFigura(apariencia: Apariencia, etapa: number, capas: CapasDelManifiesto, huella: string): string[] {
  const urls: string[] = [];
  for (const vista of ["frente", "espalda"] as const) {
    const { figura, compania } = capasDe(apariencia, etapa, vista, capas, huella);
    urls.push(...figura.map((c) => c.url));
    if (compania && !urls.includes(compania)) urls.push(compania);
  }
  return urls;
}

type Estado = { listas: ReadonlySet<string>; completa: boolean };
type Accion = { tipo: "lista"; url: string } | { tipo: "completa" };

function reducir(estado: Estado, accion: Accion): Estado {
  if (accion.tipo === "completa") return estado.completa ? estado : { ...estado, completa: true };
  if (estado.listas.has(accion.url)) return estado;
  return { ...estado, listas: new Set(estado.listas).add(accion.url) };
}

export default function FiguraDelAvatar({
  apariencia,
  etapa,
  capas,
  huella,
  angulo = 0,
  vista = "frente",
  conCompania = true,
  etiqueta,
  alListaLaFigura,
  className = "",
}: {
  apariencia: Apariencia;
  etapa: number;
  capas: CapasDelManifiesto;
  huella: string;
  /** Uno de ANGULOS (-90 a 90). Solo cuenta de frente. */
  angulo?: number;
  vista?: VistaDeLaFigura;
  conCompania?: boolean;
  /** Texto para lectores de pantalla. Sin él, la figura es decorativa. */
  etiqueta?: string;
  /** Avisa una vez, cuando ya llegaron todas las capas de la figura (para activar el giro). */
  alListaLaFigura?: () => void;
  className?: string;
}) {
  const [estado, despachar] = useReducer(reducir, { listas: new Set<string>(), completa: false });
  const { figura, compania } = useMemo(() => capasDe(apariencia, etapa, vista, capas, huella), [apariencia, etapa, vista, capas, huella]);
  const faltan = figura.filter((c) => !estado.listas.has(c.url));
  const pedidas = useRef(new Set<string>());

  // Cada imagen se pide una vez; una que falla cuenta como lista para no dejar la figura esperando para siempre.
  useEffect(() => {
    const pendientes = [...figura.map((c) => c.url), ...(compania && conCompania ? [compania] : [])].filter((u) => !pedidas.current.has(u));
    for (const url of pendientes) {
      pedidas.current.add(url);
      const imagen = new Image();
      const listo = () => despachar({ tipo: "lista", url });
      imagen.onload = listo;
      imagen.onerror = listo;
      imagen.src = url;
    }
  }, [figura, compania, conCompania]);

  const terminada = faltan.length === 0 && figura.length > 0;
  const avisada = useRef(false);
  useEffect(() => {
    if (terminada && !estado.completa) despachar({ tipo: "completa" });
  }, [terminada, estado.completa]);
  useEffect(() => {
    if (estado.completa && !avisada.current) {
      avisada.current = true;
      alListaLaFigura?.();
    }
  }, [estado.completa, alListaLaFigura]);

  const indice = Math.max(0, ANGULOS.findIndex((a) => a === angulo));
  const accesibilidad = etiqueta ? { role: "img" as const, "aria-label": etiqueta } : { "aria-hidden": true as const };
  // Antes de la primera figura completa no se dibuja nada; después, cada capa aparece cuando llega.
  const visibles = estado.completa ? figura.filter((c) => estado.listas.has(c.url)) : terminada ? figura : [];

  return (
    <span {...accesibilidad} data-listo={estado.completa ? "" : undefined} className={`relative block ${className}`}>
      <span className="relative mx-auto block aspect-[3/4] h-full max-w-full">
        {visibles.map((c) => (
          <span
            key={c.clave}
            className="absolute inset-0 bg-no-repeat"
            style={{
              backgroundImage: `url(${c.url})`,
              backgroundSize: vista === "frente" ? `${ANGULOS.length * 100}% 100%` : "100% 100%",
              backgroundPosition: vista === "frente" ? `${(indice / (ANGULOS.length - 1)) * 100}% 0` : "0 0",
            }}
          />
        ))}
      </span>
      {conCompania && compania && estado.completa && estado.listas.has(compania) && (
        // eslint-disable-next-line @next/next/no-img-element -- imagen privada del servidor, ya optimizada (WebP 400x400)
        <img src={compania} alt="" draggable={false} className="pointer-events-none absolute bottom-[7%] left-[10%] w-[21%] select-none" />
      )}
    </span>
  );
}
