// Qué campañas supervisa la persona (2026-11-28, alcance temático; lib/supervision/alcance-tematico.ts): las
// temáticas asignadas a su especialidad. Sin especialidad o sin grupo, el aviso de que no recibe campañas nuevas.
// Lo muestran /supervision
// (tablero, en el servidor) y /supervision/campanas (cliente, con GET /api/supervision/alcance). Sin imports de servidor.

import Link from "next/link";
import type { AlcanceDeSupervision } from "@/lib/supervision/alcance-tematico";

function lista(nombres: string[]): string {
  if (nombres.length <= 1) return nombres.join("");
  return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
}

export default function AvisoDeAlcance({ alcance, className = "" }: { alcance: AlcanceDeSupervision; className?: string }) {
  if (alcance.fuente === "ninguna") {
    return (
      <div role="status" className={`rounded-r-lg border-l-4 border-warning-500 bg-warning-50 px-4 py-3 text-[13px] text-system-900 ${className}`}>
        <p className="font-semibold">Todavía no puedes dictaminar campañas</p>
        <p className="mt-0.5 text-system-700">
          {alcance.especialidad ? (
            `Tu especialidad «${alcance.especialidad}» no tiene temáticas asignadas. Solicita al SuperUsuario que configure su grupo.`
          ) : (
            <>
              Agrega tu especialidad en <Link href="/cuenta" className="font-semibold text-brand-700 underline">Mi cuenta</Link>.
            </>
          )}
        </p>
      </div>
    );
  }
  return (
    <div className={`rounded-r-lg border-l-4 border-brand-600 bg-system-100 px-4 py-3 text-[13px] text-system-700 ${className}`}>
      <p>
        Supervisas campañas de <span className="font-semibold text-system-900">{lista(alcance.tematicas)}</span>,
        según el grupo asignado a tu especialidad «{alcance.especialidad}».
      </p>
    </div>
  );
}
