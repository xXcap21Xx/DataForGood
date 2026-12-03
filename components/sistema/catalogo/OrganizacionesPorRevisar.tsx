"use client";

// Lista de la pestaña "Por revisar" (/sistema/organizaciones/por-revisar; 2026-11-29, a pedido del usuario; el mismo
// día fue una sección arriba del catálogo y pasó a su propia pestaña): las organizaciones que escribieron las
// personas esperan a que el SuperUsuario las investigue y las apruebe o rechace. Cada renglón trae lo que sirve para
// investigar: quién la propuso (enlace a su ficha), cuándo, cuántas personas la tienen, las campañas que la usan
// (enlace a cada una) y una búsqueda en la web. Aprobar y Rechazar piden confirmación (sistema/useConfirmacion);
// rechazar exige el motivo, que reciben las personas y los creadores afectados. Recibe las server actions de
// lib/usuarios/acciones-organizaciones.ts.

import Link from "next/link";
import { useRef } from "react";

import Button from "@/components/sistema/Button";
import { ListaDeRenglones, Renglon } from "@/components/sistema/Renglones";
import { useConfirmacion } from "@/components/sistema/useConfirmacion";
import type { ResultadoDeAccion } from "@/lib/catalogos/acciones-de-catalogo";
import type { ElementoDelPanel } from "@/lib/catalogos/catalogo-de-perfil";
import {
  LARGO_MAXIMO_MOTIVO_DE_RECHAZO,
  LARGO_MINIMO_MOTIVO_DE_RECHAZO,
  busquedaEnLaWeb,
} from "@/lib/usuarios/organizaciones-reglas";

const fecha = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Mazatlan" });
const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export default function OrganizacionesPorRevisar({
  elementos,
  aprobar,
  rechazar,
}: {
  elementos: ElementoDelPanel[];
  aprobar: (id: number) => Promise<ResultadoDeAccion>;
  rechazar: (id: number, motivo: string) => Promise<ResultadoDeAccion>;
}) {
  const { pedirConfirmacion, ventana } = useConfirmacion();
  // El motivo va en un campo sin estado dentro de la ventana: la acción lo lee al confirmar.
  const motivo = useRef<HTMLTextAreaElement>(null);

  function pedirAprobar(e: ElementoDelPanel) {
    pedirConfirmacion({
      pregunta: `¿Seguro que quieres aprobar «${e.nombre}»?`,
      detalle: (
        <>
          <p>
            Desde ya se sugiere a todas las personas al registrarse, en su cuenta y al crear una campaña, y las campañas
            podrán usarla.
          </p>
          <p>
            Avisaremos a {cuantos(e.personas, "la persona que la tiene", "las personas que la tienen")} en su perfil
            {e.campanas > 0 ? ` y a quien organiza ${cuantos(e.campanas, "la campaña que la usa", "las campañas que la usan")}` : ""}.
            Después se puede editar o borrar desde el catálogo.
          </p>
        </>
      ),
      textoConfirmar: "Sí, aprobar",
      accion: () => aprobar(e.id),
    });
  }

  function pedirRechazar(e: ElementoDelPanel) {
    pedirConfirmacion({
      pregunta: `¿Seguro que quieres rechazar «${e.nombre}»?`,
      detalle: (
        <>
          <p>
            Sale del catálogo y se quita de {cuantos(e.personas, "perfil", "perfiles")}
            {e.campanas > 0 ? ` y de ${cuantos(e.campanas, "campaña", "campañas")}` : ""}, que quedan sin organización.
            No se puede deshacer.
          </p>
          <label className="block text-[13px] font-semibold text-system-900" htmlFor={`motivo-organizacion-${e.id}`}>
            Motivo del rechazo
          </label>
          {/* <textarea> directo (no sistema/Input): necesita la ref para leer el motivo al confirmar. */}
          <textarea
            id={`motivo-organizacion-${e.id}`}
            ref={motivo}
            rows={3}
            maxLength={LARGO_MAXIMO_MOTIVO_DE_RECHAZO}
            placeholder="Ej. No encontramos ninguna organización con ese nombre."
            className="w-full rounded border border-system-300 bg-white px-3.5 py-3 text-sm text-system-900 outline-none transition-colors focus:border-brand-600"
          />
          <p className="text-[12px] text-system-500">
            Al menos {LARGO_MINIMO_MOTIVO_DE_RECHAZO} caracteres. Lo reciben en su aviso las personas y los creadores
            afectados.
          </p>
        </>
      ),
      textoConfirmar: "Sí, rechazar",
      peligro: true,
      accion: () => rechazar(e.id, motivo.current?.value ?? ""),
    });
  }

  return (
    <>
      <ListaDeRenglones etiqueta="Organizaciones por revisar">
        {elementos.map((e) => (
          <Renglon
            key={e.id}
            titulo={e.nombre}
            rotulo="En revisión"
            detalles={[
              `Desde el ${fecha.format(new Date(e.creadaEl))}`,
              e.propuestaPor ? (
                <>
                  Propuesta por{" "}
                  <Link href={`/usuarios/${e.propuestaPor.id}`} className="font-semibold text-brand-700 hover:underline">
                    {e.propuestaPor.nombre}
                  </Link>
                </>
              ) : (
                "Sin quién la propuso"
              ),
              cuantos(e.personas, "persona", "personas"),
              cuantos(e.campanas, "campaña", "campañas"),
            ]}
            debajo={
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                {e.campanasQueLoUsan.map((c) => (
                  <Link key={c.id} href={`/sistema/campanas/${c.id}`} className="text-brand-700 hover:underline">
                    {c.nombre}
                  </Link>
                ))}
                {e.campanas > e.campanasQueLoUsan.length ? (
                  <span className="text-system-500">y {e.campanas - e.campanasQueLoUsan.length} más</span>
                ) : null}
                <a
                  href={busquedaEnLaWeb(e.nombre)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-brand-700 hover:underline"
                >
                  Buscar en la web<span className="sr-only"> «{e.nombre}» (se abre en otra pestaña)</span> ↗
                </a>
              </div>
            }
            lateral={
              <>
                <Button size="sm" variant="danger" onClick={() => pedirRechazar(e)}>
                  Rechazar<span className="sr-only"> {e.nombre}</span>
                </Button>
                <Button size="sm" variant="primary" onClick={() => pedirAprobar(e)}>
                  Aprobar<span className="sr-only"> {e.nombre}</span>
                </Button>
              </>
            }
          />
        ))}
      </ListaDeRenglones>
      {ventana}
    </>
  );
}
