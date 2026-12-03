// Lista de la tabla de líderes (2026-10-13): del 4.º lugar en adelante, un renglón por persona con su
// valor a la derecha. Datos: los recibe de TablaDeLideres (lib/gamificacion/tipos.ts); no consulta nada.

import Avatar from "@/components/ui/Avatar";
import Link from "next/link";
import { ChipDeEnfoque } from "@/components/gamificacion/enfoque/estilo-de-enfoque";
import { textoDelValor, type CategoriaDeClasificacion, type Lider } from "@/lib/gamificacion/tipos";

export default function ListaDeLideres({
  lideres,
  categoria,
  desde,
  resaltarId,
}: {
  lideres: Lider[];
  categoria: CategoriaDeClasificacion;
  /** Lugar del primer renglón (4 si el podio muestra 3). */
  desde: number;
  resaltarId?: number;
}) {
  if (lideres.length === 0) return null;
  return (
    <ol start={desde} className="divide-y divide-system-200 rounded-lg border border-system-200 bg-white shadow-sm">
      {lideres.map((lider, i) => (
        <li key={lider.usuarioId}>
          <Link href={`/participantes/${lider.usuarioId}`} aria-label={`Ver perfil de ${lider.nombre}`} className="flex items-center gap-3 rounded-lg px-4 py-3 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
            <span className="w-6 shrink-0 text-center font-mono text-[13px] font-bold text-system-500">{desde + i}</span>
            <Avatar datos={{ usuarioId: lider.usuarioId, nombre: lider.nombre, avatar: lider.avatar, version: lider.version }} />
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-system-900">
              {lider.nombre}
              {lider.usuarioId === resaltarId && <span className="ml-2 text-[11.5px] font-bold text-brand-700">Tu</span>}
            </span>
            {lider.enfoque && <ChipDeEnfoque clave={lider.enfoque.clave} nombre={lider.enfoque.nombre} soloIconoEnTelefono />}
            <span className="shrink-0 text-right">
              <span className="block text-[13px] font-semibold text-system-700">{textoDelValor(categoria, lider.valor)}</span>
              {lider.detalle && <span className="block font-mono text-[11px] text-system-500">{lider.detalle}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
