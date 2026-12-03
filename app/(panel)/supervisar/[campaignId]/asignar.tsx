"use client";

// Recuadro "Asignar a un supervisor" de /supervisar/[campaignId] (2026-11-30, a pedido del usuario). Solo sale con la
// campaña en revisión y libre. La lista son los supervisores activos que la tienen en su alcance temático
// (opcionesDeAsignacion de lib/supervision/asignacion.ts, armada en el servidor), de quien tiene menos a su cargo al
// que más. Asignar pide confirmación (components/sistema/useConfirmacion) y llama a asignarSupervisorComoSuperUsuario.
// Sin ninguno elegible, explica por qué y lleva a Usuarios › Especialidades, donde se arman los grupos de temáticas.

import Link from "next/link";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";

import Button from "@/components/sistema/Button";
import { useConfirmacion } from "@/components/sistema/useConfirmacion";
import { asignarSupervisorComoSuperUsuario } from "@/lib/supervision/acciones-root";
import type { SupervisorElegible } from "@/lib/supervision/asignacion";

const CLASE_SELECT =
  "min-h-[38px] w-full rounded border border-system-300 bg-white px-3 text-sm text-system-900 outline-none transition-colors focus:border-brand-600";

function textoDeCarga(n: number) {
  if (n === 0) return "sin campañas en revisión a su cargo";
  return n === 1 ? "1 campaña en revisión a su cargo" : `${n} campañas en revisión a su cargo`;
}

export default function AsignarSupervisor({
  campaignId,
  nombre,
  tematica,
  supervisores,
}: {
  campaignId: string;
  /** Nombre de la campaña, para la pregunta de confirmación. */
  nombre: string;
  tematica: string;
  supervisores: SupervisorElegible[];
}) {
  const router = useRouter();
  const idSelect = useId();
  const { pedirConfirmacion, ventana, ocupado } = useConfirmacion();
  const [elegido, setElegido] = useState<string>("");
  const [hecho, setHecho] = useState<string | null>(null);

  const temaTexto = tematica || "sin temática";

  if (supervisores.length === 0) {
    return (
      <section className="mb-5 rounded-lg border border-warning-200 bg-warning-50 p-4" aria-labelledby={`${idSelect}-titulo`}>
        <h2 id={`${idSelect}-titulo`} className="text-[13.5px] font-bold text-system-900">Asignar a un supervisor</h2>
        <p className="mt-1 text-[12.5px] text-system-700">
          Ningún supervisor activo tiene «{temaTexto}» entre las temáticas de su especialidad, así que no se le puede
          asignar a nadie. Agrega esta temática al grupo de una especialidad que tenga un supervisor, o dictamínala tú.
        </p>
        <Link
          href="/sistema/especialidades"
          className="mt-3 inline-flex rounded-pill border border-system-300 bg-white px-3.5 py-2 text-[12.5px] font-bold text-system-700 hover:border-brand-600 hover:text-brand-700"
        >
          Ir a Especialidades
        </Link>
      </section>
    );
  }

  const supervisor = supervisores.find((s) => String(s.id) === elegido) ?? null;

  function asignar() {
    if (!supervisor) return;
    pedirConfirmacion({
      pregunta: `¿Seguro que quieres asignar «${nombre}» a ${supervisor.nombre}?`,
      detalle: (
        <>
          <p>
            La campaña queda a su cargo, como si la hubiera tomado: le llega un aviso y es quien la acepta o la rechaza.
            Ya no aparece libre para los demás supervisores.
          </p>
          <p>
            No se puede deshacer: después solo esa persona la dictamina. Si su dictamen no es correcto, puedes revertirlo
            desde su actividad en Usuarios › Supervisores.
          </p>
        </>
      ),
      textoConfirmar: "Sí, asignar",
      textoOcupado: "Asignando…",
      accion: async () => {
        const resultado = await asignarSupervisorComoSuperUsuario(campaignId, supervisor.id);
        if (resultado.ok) {
          setHecho(resultado.mensaje);
          router.refresh();
        }
        return resultado;
      },
    });
  }

  return (
    <section className="mb-5 rounded-lg border border-system-200 bg-white p-4 shadow-sm" aria-labelledby={`${idSelect}-titulo`}>
      <h2 id={`${idSelect}-titulo`} className="text-[13.5px] font-bold text-system-900">Asignar a un supervisor</h2>
      <p className="mt-1 text-[12.5px] text-system-600">
        Nadie la ha tomado. Puedes asignarla a un supervisor que tenga «{temaTexto}» entre las temáticas de su
        especialidad; primero salen los que tienen menos campañas en revisión.
      </p>
      {hecho && (
        <p role="status" className="mt-2 text-[12.5px] font-semibold text-success-700">
          {hecho}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <label className="sr-only" htmlFor={idSelect}>
          Supervisor al que se asigna
        </label>
        <div className="min-w-0 flex-[1_1_18rem]">
          <select id={idSelect} value={elegido} onChange={(e) => setElegido(e.target.value)} className={CLASE_SELECT}>
            <option value="">Elige un supervisor ({supervisores.length})</option>
            {supervisores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
                {s.especialidad ? ` · ${s.especialidad}` : ""} · {textoDeCarga(s.enRevision)}
              </option>
            ))}
          </select>
        </div>
        <Button size="sm" variant="secondary" onClick={asignar} disabled={!supervisor || ocupado}>
          Asignar
        </Button>
      </div>
      {ventana}
    </section>
  );
}
