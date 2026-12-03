// Pantalla /progreso, pestaña Resumen de «Mi progreso» (2026-11-23; pedido del Dr., lienzo «Resumen e Inicio compacto»
// aprobado el mismo día). Del 12 al 23 nov esta ruta redirigía a Trayectoria (hoy «Progreso»); vuelve a ser la entrada.
// Rehecha el 2026-11-29 con las decisiones del responsable del 28 nov (lienzo «Resumen con mejoras»): el «uno más».
// De arriba abajo: encabezado oscuro (frase del día, racha, misión lista, rango solo si un aporte lo completa y el botón
// Aportar con la campaña sugerida) · EXP (con el avance al rango y lo reciente) · Misiones · Logros · Racha.
// Cada dato se ve completo en una sola pestaña; aquí va su versión corta con el enlace. Sin tarjeta de rango (decisión del
// 28 nov): el rango es el enlace de la sección EXP y su ficha sale en el encabezado cuando un aporte lo completa. Sin
// medalla ni potenciador (2026-11-23): el potenciador está en el menú lateral.
// Server Component. Acceso: sesión de usuario. Solo lectura. Datos: obtenerResumenDeProgreso(), obtenerMisiones(),
// obtenerPantallaDeMedallas() y obtenerHistorialDeExp(), los mismos de cada pestaña, y obtenerExtrasDelResumen()
// (lib/gamificacion/resumen-del-dia.ts: EXP de la semana, campaña sugerida y aportantes de hoy). Si falla uno, su bloque lo
// dice y los demás siguen; sin el progreso no hay pantalla.

import type { Metadata } from "next";
import Card from "@/components/ui/Card";
import { exigirUsuario } from "@/lib/session";
import { hoyEnTepic } from "@/lib/fecha-de-tepic";
import { obtenerResumenDeProgreso, sumarDias } from "@/lib/gamificacion/progreso";
import { obtenerMisiones } from "@/lib/gamificacion/misiones";
import { obtenerPantallaDeMedallas } from "@/lib/gamificacion/medallas-pantalla";
import { obtenerHistorialDeExp } from "@/lib/gamificacion/historial-exp";
import { rutaDePantalla } from "@/lib/gamificacion/pantallas-de-progreso";
import { obtenerExtrasDelResumen } from "@/lib/gamificacion/resumen-del-dia";
import { TEXTOS } from "@/lib/gamificacion/textos";
import { zonaDetectadaDe } from "@/lib/ubicacion/zona-detectada";
import EncabezadoDelResumen from "@/components/gamificacion/resumen/EncabezadoDelResumen";
import SeccionDeExp from "@/components/gamificacion/resumen/SeccionDeExp";
import SeccionDeMisiones from "@/components/gamificacion/resumen/SeccionDeMisiones";
import SeccionDeLogros from "@/components/gamificacion/resumen/SeccionDeLogros";
import SeccionDeRacha from "@/components/gamificacion/resumen/SeccionDeRacha";
import RefrescarAlVolver from "@/components/gamificacion/resumen/RefrescarAlVolver";

export const metadata: Metadata = { title: "Mi progreso" };

const T = TEXTOS.resumen;

function Aviso({ que }: { que: string }) {
  return (
    <Card>
      <p className="text-[13px] text-system-600">{T.error(que)}</p>
    </Card>
  );
}

export default async function ResumenPage() {
  const usuario = await exigirUsuario();
  // La zona por GPS decide qué campañas «para ti» hay; el resto de los datos no la espera.
  const extras = zonaDetectadaDe(Number(usuario.id))
    .catch(() => null)
    .then((zona) => obtenerExtrasDelResumen(usuario, zona));
  const [progreso, misiones, medallas, historial, datosNuevos] = await Promise.all([
    obtenerResumenDeProgreso(usuario.id),
    obtenerMisiones(usuario.id),
    obtenerPantallaDeMedallas(usuario.id),
    obtenerHistorialDeExp(usuario.id),
    extras,
  ]);

  if (!progreso) return <Aviso que="tu progreso" />;

  const hoy = hoyEnTepic();
  const rutas = {
    rangos: rutaDePantalla("trayectoria"),
    misiones: rutaDePantalla("misiones"),
    medallas: rutaDePantalla("medallas"),
    historial: rutaDePantalla("historial"),
  };

  return (
    <div className="space-y-4">
      <RefrescarAlVolver />
      <EncabezadoDelResumen
        progreso={progreso}
        misiones={misiones}
        campana={datosNuevos.campana}
        hoy={hoy}
        expMinimaPorAporte={datosNuevos.expMinimaPorAporte}
      />

      <SeccionDeExp
        progreso={progreso}
        historial={historial}
        extras={datosNuevos}
        rutas={{ rangos: rutas.rangos, historial: rutas.historial }}
        hoy={hoy}
        ayer={sumarDias(hoy, -1)}
      />

      {misiones ? <SeccionDeMisiones misiones={misiones} enlace={rutas.misiones} /> : <Aviso que="tus misiones" />}

      {medallas ? <SeccionDeLogros medallas={medallas} enlace={rutas.medallas} /> : <Aviso que="tus logros" />}

      <SeccionDeRacha racha={progreso.racha} minutosParaMedianoche={datosNuevos.minutosParaMedianoche} />
    </div>
  );
}
