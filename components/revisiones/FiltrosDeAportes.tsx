"use client";

import { Input } from "@/components/ui/Input";
import SelectorDeOrden from "@/components/ui/SelectorDeOrden";
import { NOMBRE_DE_TIPO } from "@/lib/campanas/sistema-opciones";

export type FiltrosDeAportes = {
  busqueda: string;
  tipo: string;
  orden: "recientes" | "antiguos";
};

export const FILTROS_DE_APORTES_INICIALES: FiltrosDeAportes = {
  busqueda: "",
  tipo: "",
  orden: "recientes",
};

type AporteFiltrable = {
  id: string;
  participantName: string;
  description: string;
  fileType: string;
};

function normalizar(valor: string): string {
  return valor.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es-MX").trim();
}

export function filtrarAportes<T extends AporteFiltrable>(
  aportes: T[],
  filtros: FiltrosDeAportes,
  fechaDe: (aporte: T) => string,
): T[] {
  const busqueda = normalizar(filtros.busqueda);
  return aportes
    .filter((aporte) => !filtros.tipo || aporte.fileType === filtros.tipo)
    .filter((aporte) => !busqueda || [aporte.id, aporte.participantName, aporte.description].some((valor) => normalizar(valor).includes(busqueda)))
    .sort((a, b) => {
      const diferencia = Date.parse(fechaDe(b)) - Date.parse(fechaDe(a));
      return filtros.orden === "recientes" ? diferencia : -diferencia;
    });
}

const CLASE_SELECT = "w-full rounded border border-system-300 bg-white px-3.5 py-3 text-sm text-system-900 outline-none focus:border-brand-600";
const OPCIONES_DE_ORDEN = [
  { value: "recientes", label: "Más recientes" },
  { value: "antiguos", label: "Más antiguos" },
];

export function OrdenDeAportes({ valor, onCambiar }: {
  valor: FiltrosDeAportes["orden"];
  onCambiar: (valor: FiltrosDeAportes["orden"]) => void;
}) {
  return <div className="flex w-36 min-w-0 sm:w-40"><SelectorDeOrden valor={valor} onCambiar={(nuevoValor) => onCambiar(nuevoValor as FiltrosDeAportes["orden"])} opciones={OPCIONES_DE_ORDEN} /></div>;
}

export default function FiltrosDeAportes({
  filtros,
  tipos,
  alCambiar,
}: {
  filtros: FiltrosDeAportes;
  tipos: string[];
  alCambiar: (cambio: Partial<FiltrosDeAportes>) => void;
}) {
  return (
    <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <label className="min-w-0">
        <span className="sr-only">Buscar aportes</span>
        <Input type="search" value={filtros.busqueda} onChange={(evento) => alCambiar({ busqueda: evento.target.value })} placeholder="Buscar participante, descripción o número" aria-label="Buscar aportes" />
      </label>
      <label className="min-w-0">
        <span className="sr-only">Filtrar por tipo de dato</span>
        <select value={filtros.tipo} onChange={(evento) => alCambiar({ tipo: evento.target.value })} className={CLASE_SELECT} aria-label="Filtrar aportes por tipo de dato">
          <option value="">Tipo de dato: todos</option>
          {tipos.map((tipo) => <option key={tipo} value={tipo}>{NOMBRE_DE_TIPO[tipo as keyof typeof NOMBRE_DE_TIPO] ?? tipo}</option>)}
        </select>
      </label>
    </div>
  );
}
