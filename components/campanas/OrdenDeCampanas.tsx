"use client";

import SelectorDeOrden from "@/components/ui/SelectorDeOrden";
import { ORDENES_DE_CAMPANA } from "@/lib/campanas/sistema-opciones";

const OPCIONES = [
  { value: "", label: "Más recientes" },
  ...ORDENES_DE_CAMPANA.map((orden) => ({ value: orden.valor, label: orden.etiqueta })),
];

export default function OrdenDeCampanas({ valor, onCambiar }: { valor: string; onCambiar: (valor: string) => void }) {
  return <div className="flex w-36 min-w-0 sm:w-40"><SelectorDeOrden valor={valor} onCambiar={onCambiar} opciones={OPCIONES} /></div>;
}
