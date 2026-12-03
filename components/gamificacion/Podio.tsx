// Podio de la tabla de líderes (2026-10-13): los 3 primeros lugares en escalones, con el 1.º al centro
// y más alto. En móvil se apilan en orden (1.º, 2.º, 3.º); el ajuste a 360 px lo revisa Gerard.
// Datos: los recibe de TablaDeLideres (lib/gamificacion/tipos.ts); no consulta nada.

import Avatar from "@/components/ui/Avatar";
import Link from "next/link";
import { ChipDeEnfoque } from "@/components/gamificacion/enfoque/estilo-de-enfoque";
import { textoDelValor, type CategoriaDeClasificacion, type Lider } from "@/lib/gamificacion/tipos";

/** Por lugar: orden visual en escritorio (2.º, 1.º, 3.º), alto del escalón y colores (oro, plata, bronce). */
const LUGAR = [
  { orden: "sm:order-2", escalon: "sm:h-28", color: "bg-warning-200 text-warning-900 border-warning-300", medalla: "1.º" },
  { orden: "sm:order-1", escalon: "sm:h-20", color: "bg-system-200 text-system-800 border-system-300", medalla: "2.º" },
  { orden: "sm:order-3", escalon: "sm:h-14", color: "bg-error-100 text-error-800 border-error-200", medalla: "3.º" },
];

export default function Podio({ lideres, categoria, resaltarId }: { lideres: Lider[]; categoria: CategoriaDeClasificacion; resaltarId?: number; }) {
  return (
    <ol className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-center sm:gap-4" aria-label="Podio">
      {lideres.slice(0, LUGAR.length).map((lider, i) => {
        const lugar = LUGAR[i];
        return (
          <li key={lider.usuarioId} className={`flex flex-col items-center sm:w-44 ${lugar.orden}`}>
            <Link href={`/participantes/${lider.usuarioId}`} aria-label={`Ver perfil de ${lider.nombre}`} className="group flex w-full flex-col items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
              <div className="mb-2 flex flex-col items-center gap-1.5 text-center">
                <Avatar
                  datos={{ usuarioId: lider.usuarioId, nombre: lider.nombre, avatar: lider.avatar, version: lider.version }}
                  tamano={i === 0 ? "lg" : "md"}
                />
                <p className="text-[14px] font-bold text-system-900 group-hover:text-brand-700 group-hover:underline">
                  {lider.nombre}
                  {lider.usuarioId === resaltarId && <span className="ml-1.5 text-[11.5px] font-bold text-brand-700">Tu</span>}
                </p>
                <p className="text-[12.5px] font-semibold text-system-600">{textoDelValor(categoria, lider.valor)}</p>
                {lider.detalle && <p className="font-mono text-[11px] text-system-500">{lider.detalle}</p>}
                {lider.enfoque && <ChipDeEnfoque clave={lider.enfoque.clave} nombre={lider.enfoque.nombre} />}
              </div>
              <div
                className={`flex h-10 w-full items-center justify-center rounded-t-lg border border-b-0 text-[15px] font-extrabold transition-transform group-hover:-translate-y-1 ${lugar.escalon} ${lugar.color}`}
              >
                <span aria-label={`Lugar ${i + 1}`}>{lugar.medalla}</span>
              </div>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
