"use client";

// Botones de /supervisar/[campaignId]. Llaman a la server action decidirComoSuperUsuario
// (lib/supervision/acciones-root.ts), que usa las reglas de lib/supervision/decision.ts.
// En revisión, si no la supervisa otro: Aceptar o Rechazar (con motivo y sanción opcional al creador,
// components/supervision/FormularioDeRechazo). Sin "Supervisar esta campaña" desde el 2026-10-22: decidir
// la toma en el mismo paso. "Reportar" se quitó el 2026-10-16: quien supervisa ya sanciona.
// EstadoComoSuperUsuario: pausar, reanudar y finalizar (cambiarEstadoComoSuperUsuario).

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useConfirmacion } from "@/components/sistema/useConfirmacion";
import { cambiarEstadoComoSuperUsuario, decidirComoSuperUsuario, decidirDatosAbiertosComoSuperUsuario } from "@/lib/supervision/acciones-root";
import DecisionDeDatosAbiertos from "@/components/supervision/DecisionDeDatosAbiertos";
import type { DatosAbiertosDeCampana } from "@/lib/campanas/datos-abiertos";
import Tag from "@/components/ui/Tag";
import EstadoDeCampanaSupervisada from "@/components/supervision/EstadoDeCampanaSupervisada";
import FormularioDeRechazo, { type RechazoPedido, type SimilarParaRechazo } from "@/components/supervision/FormularioDeRechazo";
import FormularioDeAceptacion, { type AceptacionPedida } from "@/components/supervision/FormularioDeAceptacion";
import type { AccionDeSupervision } from "@/lib/supervision/decision";
import type { PausaDeCampana } from "@/lib/campanas/pausa";

/** Pausar, reanudar o finalizar como SuperUsuario cualquier campaña activa o pausada (2026-10-15). */
export function DatosAbiertosComoSuperUsuario({
  campaignId,
  datos,
  aprobados,
  meta,
  participantes,
}: {
  campaignId: string;
  datos: DatosAbiertosDeCampana;
  aprobados: number;
  meta: number;
  participantes: number;
}) {
  const router = useRouter();
  return (
    <DecisionDeDatosAbiertos
      datos={datos}
      aprobados={aprobados}
      meta={meta}
      participantes={participantes}
      puedeDecidir
      onDecidir={async (decision, motivo) => {
        const resultado = await decidirDatosAbiertosComoSuperUsuario(campaignId, decision, motivo);
        if (!resultado.ok) return resultado.error;
        router.refresh();
        return null;
      }}
    />
  );
}

export function EstadoComoSuperUsuario({
  campaignId,
  status,
  pausa,
}: {
  campaignId: string;
  status: string;
  pausa: PausaDeCampana | null;
}) {
  const router = useRouter();
  return (
    <EstadoDeCampanaSupervisada
      status={status}
      pausa={pausa}
      onCambiar={async (cambio, motivo) => {
        const resultado = await cambiarEstadoComoSuperUsuario(campaignId, cambio, motivo);
        if (!resultado.ok) return resultado.error;
        router.refresh();
        return null;
      }}
    />
  );
}

export default function AccionesDeSupervision({
  campaignId,
  nombre,
  status,
  supervision,
  encabezado,
  similares = [],
}: {
  campaignId: string;
  /** Nombre de la campaña, para la pregunta de confirmación. */
  nombre: string;
  status: string;
  supervision: "libre" | "mia" | "otro";
  encabezado: ReactNode;
  /** Campañas similares, para rechazar por "Ya existe una campaña similar" (2026-11-11). */
  similares?: SimilarParaRechazo[];
}) {
  const router = useRouter();
  // Aceptar y rechazar preguntan antes (2026-11-22, components/sistema/useConfirmacion); el error sale en la ventana.
  const { pedirConfirmacion, ventana, ocupado: pendiente } = useConfirmacion();
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [showAcceptForm, setShowAcceptForm] = useState(false);
  const [aceptando, setAceptando] = useState(false);
  const [errorAceptacion, setErrorAceptacion] = useState<string | null>(null);

  async function decidir(accion: AccionDeSupervision, datos?: RechazoPedido | AceptacionPedida) {
    const resultado = await decidirComoSuperUsuario(
      campaignId,
      accion,
      datos ?? {},
    );
    if (resultado.ok) router.push("/supervisar");
    return resultado;
  }

  async function aceptar(datos: AceptacionPedida) {
    setAceptando(true);
    setErrorAceptacion(null);
    try {
      const resultado = await decidir("aceptada", datos);
      if (!resultado.ok) setErrorAceptacion(resultado.error);
    } catch {
      setErrorAceptacion("No se pudo aceptar la campaña");
    } finally {
      setAceptando(false);
    }
  }

  function rechazar(rechazo: RechazoPedido) {
    pedirConfirmacion({
      pregunta: `¿Seguro que quieres rechazar «${nombre}»?`,
      detalle: (
        <>
          <p>
            Su creador recibe el motivo y puede corregirla y volver a enviarla a revisión. Mientras tanto no recibe
            aportes.
          </p>
          {rechazo.sancion ? <p>Además, se le aplica la sanción que elegiste.</p> : null}
        </>
      ),
      textoConfirmar: rechazo.sancion ? "Sí, rechazar y sancionar" : "Sí, rechazar",
      textoOcupado: "Rechazando…",
      peligro: true,
      accion: () => decidir("rechazada", rechazo),
    });
  }

  // Aceptar o rechazar: en revisión, si la supervisa el SuperUsuario o nadie (decidir la toma).
  const puedeDictaminar = supervision !== "otro" && status === "en_revision";

  return (
    <>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        {encabezado}

        {supervision === "otro" && status === "en_revision" ? (
          <Tag>La supervisa otro supervisor</Tag>
        ) : supervision !== "mia" && (status === "finalizada" || status === "rechazada") ? (
          <Tag>{supervision === "otro" ? "La supervisa otro supervisor" : "Sin supervisor"}</Tag>
        ) : puedeDictaminar ? (
          <div className="flex max-w-full shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowRejectForm(true)}
              disabled={pendiente}
              className="rounded-pill border border-error-700/40 bg-error-50 px-3.5 py-2 text-[12.5px] font-bold text-error-700 disabled:opacity-60"
            >
              Rechazar
            </button>
            <button
              type="button"
              onClick={() => { setErrorAceptacion(null); setShowAcceptForm(true); }}
              disabled={pendiente || aceptando}
              className="rounded-pill border border-success-700/40 bg-success-50 px-3.5 py-2 text-[12.5px] font-bold text-success-700 disabled:opacity-60"
            >
              Aceptar campaña
            </button>
          </div>
        ) : null}
      </div>

      {showRejectForm && puedeDictaminar && (
        <FormularioDeRechazo
          ocupado={pendiente}
          similares={similares}
          onCancelar={() => setShowRejectForm(false)}
          onConfirmar={rechazar}
        />
      )}
      {errorAceptacion && <p role="alert" className="mb-4 text-sm text-error-700">{errorAceptacion}</p>}
      <FormularioDeAceptacion abierto={showAcceptForm && puedeDictaminar} nombre={nombre} similares={similares} ocupado={aceptando} onCancelar={() => setShowAcceptForm(false)} onConfirmar={(datos) => void aceptar(datos)} />
      {ventana}
    </>
  );
}
