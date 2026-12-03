"use client";

import { useState } from "react";
import VentanaDeConfirmacion from "@/components/ui/VentanaDeConfirmacion";
import type { CampanaSimilar } from "@/lib/supervision/similares";

export type AceptacionPedida = { notaParaCreador: string; campanaRelacionadaId: string | null };

export default function FormularioDeAceptacion({ abierto, nombre, similares, ocupado, onCancelar, onConfirmar }: {
  abierto: boolean;
  nombre: string;
  similares: Pick<CampanaSimilar, "id" | "name" | "status">[];
  ocupado: boolean;
  onCancelar: () => void;
  onConfirmar: (datos: AceptacionPedida) => void;
}) {
  const [nota, setNota] = useState("");
  const [relacionadaId, setRelacionadaId] = useState("");
  if (!abierto) return null;
  return (
    <VentanaDeConfirmacion abierto titulo={`Aceptar «${nombre}»`} textoConfirmar="Aceptar campaña" textoOcupado="Aceptando…" ocupado={ocupado} onCancelar={onCancelar} onConfirmar={() => onConfirmar({ notaParaCreador: nota.trim(), campanaRelacionadaId: relacionadaId || null })}>
      <div className="space-y-4 text-sm text-system-700">
        <p>La campaña quedará a tu cargo y se avisará a su creador. El mensaje y la campaña relacionada son opcionales.</p>
        <label className="block font-semibold" htmlFor="nota-aceptacion">Mensaje para el creador</label>
        <textarea id="nota-aceptacion" value={nota} onChange={(event) => setNota(event.target.value)} maxLength={1000} rows={4} placeholder="Escribe un mensaje si quieres informar algo al creador" className="w-full rounded-lg border border-system-300 bg-white p-3 font-normal" />
        <label className="block font-semibold" htmlFor="relacionada-aceptacion">Campaña relacionada</label>
        <select id="relacionada-aceptacion" value={relacionadaId} onChange={(event) => setRelacionadaId(event.target.value)} className="w-full rounded-lg border border-system-300 bg-white p-3 font-normal">
          <option value="">Ninguna</option>
          {similares.map((campana) => <option key={campana.id} value={campana.id}>{campana.name}</option>)}
        </select>
        {relacionadaId && similares.find((campana) => campana.id === relacionadaId)?.status === "aceptada" && <p className="text-system-600">El enlace se mostrará al creador cuando pueda abrir esa campaña.</p>}
      </div>
    </VentanaDeConfirmacion>
  );
}
