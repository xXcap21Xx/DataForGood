"use client";

// Botón "Temáticas" de cada especialidad en Usuarios › Especialidades (2026-11-28, a pedido del usuario): abre una
// ventana con las temáticas aprobadas en casillas y guarda el grupo completo con la server action `asignar`. Ese
// grupo decide qué campañas en revisión ve y dictamina un supervisor con esa especialidad
// (lib/supervision/alcance-tematico.ts). La ventana solo se monta abierta, como en EditarOBorrarDelCatalogo.

import { useState, useTransition } from "react";

import Button from "@/components/sistema/Button";
import VentanaDeConfirmacion from "@/components/ui/VentanaDeConfirmacion";
import type { ResultadoDeAccion } from "@/lib/catalogos/acciones-de-catalogo";
import type { TematicaParaAsignar } from "@/lib/usuarios/especialidad-tematicas";

export default function AsignarTematicas({
  especialidadId,
  especialidad,
  elegidas,
  catalogo,
  asignar,
}: {
  especialidadId: number;
  especialidad: string;
  /** Ids de las temáticas que ya tiene. */
  elegidas: number[];
  catalogo: TematicaParaAsignar[];
  asignar: (especialidadId: number, tematicaIds: number[]) => Promise<ResultadoDeAccion>;
}) {
  const [abierta, setAbierta] = useState(false);
  const [marcadas, setMarcadas] = useState<number[]>(elegidas);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function abrir() {
    setMarcadas(elegidas);
    setError(null);
    setAbierta(true);
  }

  function alternar(id: number) {
    setMarcadas((actual) => (actual.includes(id) ? actual.filter((x) => x !== id) : [...actual, id]));
    setError(null);
  }

  function guardar() {
    iniciar(async () => {
      const resultado = await asignar(especialidadId, marcadas);
      if (resultado.ok) setAbierta(false);
      else setError(resultado.error);
    });
  }

  return (
    <>
      <Button type="button" size="sm" variant="secondary" onClick={abrir}>
        Temáticas<span className="sr-only"> de {especialidad}</span>
      </Button>

      {abierta ? (
        <VentanaDeConfirmacion
          abierto
          titulo={`Temáticas de «${especialidad}»`}
          textoConfirmar="Guardar"
          textoOcupado="Guardando…"
          ocupado={pendiente}
          onCancelar={() => setAbierta(false)}
          onConfirmar={guardar}
        >
          <p className="mb-3">
            Un supervisor con esta especialidad solo recibe campañas nuevas de las temáticas que marques.
            Sin ninguna, no recibirá campañas nuevas para supervisar.
          </p>
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold text-system-900">
              {marcadas.length === 0 ? "Ninguna marcada" : `${marcadas.length} marcadas`}
            </legend>
            <div className="grid max-h-[45vh] grid-cols-1 gap-1.5 overflow-y-auto rounded border border-system-300 bg-white p-2.5 sm:grid-cols-2">
              {catalogo.map((t) => (
                <label key={t.id} className="flex cursor-pointer items-center gap-2.5 text-[13px] text-system-900">
                  <input type="checkbox" checked={marcadas.includes(t.id)} onChange={() => alternar(t.id)} disabled={pendiente} />
                  <span className="min-w-0 break-words">{t.nombre}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {error ? (
            <p role="alert" className="mt-2 text-[12.5px] text-error-700">
              {error}
            </p>
          ) : null}
        </VentanaDeConfirmacion>
      ) : null}
    </>
  );
}
