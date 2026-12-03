// Sección Logros del Resumen (2026-11-29; decisiones del 28 nov; texto «por alcanzar» a pedido del 30 nov): cuántos logros te faltan por subir, cuántos están muy cerca y
// los tres más cerca de su siguiente nivel. La parte rayada y «a N aportes» salen solo en los que sí avanzan de uno en uno
// con un aporte y están a tres o menos (lib/gamificacion/uno-mas.ts); a los demás se les dice cuánto falta, sin marca.
// Server Component. Datos: obtenerPantallaDeMedallas() (los mismos de la pestaña Logros).

import { TEXTOS } from "@/lib/gamificacion/textos";
import type { PantallaDeMedallas } from "@/lib/gamificacion/medallas";
import { aportesParaSubirLogro, limitarMarcas, parteDelProximoAporte } from "@/lib/gamificacion/uno-mas";
import { FilaDelResumen, TarjetaDeMeta } from "./FilaDelResumen";

const T = TEXTOS.resumen.logros;
const nf = new Intl.NumberFormat("es-MX");

export default function SeccionDeLogros({ medallas, enlace }: { medallas: PantallaDeMedallas; enlace: string | null }) {
  // Logros que aún pueden subir: los que todavía no están en su último nivel.
  const porSubir = medallas.medallas.filter((m) => m.nivel < m.niveles.length).length;
  const tarjetas = limitarMarcas(medallas.cerca.map((m) => ({ m, aportes: aportesParaSubirLogro(m) })));

  return (
    <FilaDelResumen
      id="resumen-logros"
      etiqueta={T.titulo}
      cifra={nf.format(porSubir)}
      cifraExtra={T.porSubir}
      detalle={tarjetas.length > 0 ? `${T.aPuntoDeSubir(tarjetas.length)} · ${T.enTotal(medallas.medallas.length)}` : T.enTotal(medallas.medallas.length)}
      enlace={enlace ? { texto: T.verTodos, href: enlace } : null}
    >
      {tarjetas.length === 0 ? (
        <p className="col-span-full text-[13px] text-system-600">{T.sinCerca}</p>
      ) : (
        tarjetas.map(({ m, aportes }) => (
          <TarjetaDeMeta
            key={m.clave}
            titulo={m.nombre}
            avance={`${nf.format(m.valor)}/${nf.format(m.umbral)}`}
            hecho={m.valor / Math.max(1, m.umbral)}
            rayado={parteDelProximoAporte(m.umbral)}
            aportes={aportes}
            detalle={aportes === null ? `${T.hacia(m.nivelSiguiente)} · ${T.faltan(Math.max(0, m.umbral - m.valor))}` : T.hacia(m.nivelSiguiente)}
            textoDeLaBarra={`${m.nombre}: ${TEXTOS.resumen.barra(m.valor, m.umbral, aportes)}`}
          />
        ))
      )}
    </FilaDelResumen>
  );
}
