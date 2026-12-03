// Calificación de un aporte como ícono de estrellas con el nombre del nivel al lado (2026-11-28, pedido del Dr.):
// en los datos de un aporte (Historial de EXP, Mapa de aportes, calendario de la racha) las estrellas van como
// ícono y el texto dice el nombre («Muy bueno»), no «3★». En las frases solo va el nombre (RF-GAM-99).
// Es de gamificación a propósito: components/aportes/EstrellasDeCalificacion lo usan otras pantallas y no se toca.
// Sin estado: sirve en servidor y cliente. El lector de pantalla oye «Muy bueno, 3 de 5 estrellas».

import { ESTRELLAS_MAXIMAS, NOMBRES_DE_ESTRELLAS, type CalificacionDeAporte } from "@/lib/aportes/calificacion";

const PUNTA = "M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z";

/** Solo las estrellas, sin texto: para ponerlas junto a un nombre que ya está escrito. */
export function EstrellasDeNivel({ valor, tamano = 12, className = "" }: { valor: CalificacionDeAporte; tamano?: number; className?: string }) {
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center gap-px ${className}`}>
      {Array.from({ length: ESTRELLAS_MAXIMAS }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" width={tamano} height={tamano} focusable="false">
          <path d={PUNTA} className={i < valor ? "fill-warning-500" : "fill-system-300"} />
        </svg>
      ))}
    </span>
  );
}

/** Estrellas + nombre del nivel. `conNombre={false}` deja solo las estrellas, con el texto para lector de pantalla. */
export default function CalificacionConNombre({
  valor,
  tamano = 12,
  conNombre = true,
  className = "",
}: {
  valor: CalificacionDeAporte;
  tamano?: number;
  conNombre?: boolean;
  className?: string;
}) {
  const nombre = NOMBRES_DE_ESTRELLAS[valor];
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <EstrellasDeNivel valor={valor} tamano={tamano} />
      {conNombre ? (
        <span>
          {nombre}
          <span className="sr-only">, {valor} de {ESTRELLAS_MAXIMAS} estrellas</span>
        </span>
      ) : (
        <span className="sr-only">
          {nombre}, {valor} de {ESTRELLAS_MAXIMAS} estrellas
        </span>
      )}
    </span>
  );
}
