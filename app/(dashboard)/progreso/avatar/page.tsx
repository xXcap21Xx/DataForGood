// Pantalla /progreso/avatar, pestaña Avatar de «Mi progreso» (2026-11-29; lienzos «Escritorio · Avatar interactivo»,
// «Teléfono · Avatar» y «Estados»). El título y las pestañas están en ../layout.tsx. Server Component. Acceso: sesión
// de usuario. Datos: rango (obtenerRangoDeCuenta), etapa, apariencia, objetos que tiene y capas que puede ver
// (lib/gamificacion/avatar*.ts). La interacción (girar, equipar, guardar con PUT /api/avatar) es de EditorDeAvatar.

import type { Metadata } from "next";
import Card from "@/components/ui/Card";
import EditorDeAvatar from "@/components/gamificacion/EditorDeAvatar";
import { exigirUsuario } from "@/lib/session";
import { aparienciaDeLaCuenta, etapaDeLaCuenta, objetosDeLaCuenta } from "@/lib/gamificacion/avatar";
import { ETAPAS_VISUALES, leerManifiesto, manifiestoVisible, proximoCambioDeEtapa } from "@/lib/gamificacion/avatar-capas";
import { obtenerRangoDeCuenta } from "@/lib/gamificacion/rango-de-cuenta";
import { TEXTOS } from "@/lib/gamificacion/textos";

export const metadata: Metadata = { title: TEXTOS.avatar.pantalla.titulo };

export default async function AvatarPage() {
  const usuario = await exigirUsuario();
  const [rango, etapa, apariencia, objetos, manifiesto] = await Promise.all([
    obtenerRangoDeCuenta(usuario.id),
    etapaDeLaCuenta(usuario.id),
    aparienciaDeLaCuenta(usuario.id),
    objetosDeLaCuenta(usuario.id),
    leerManifiesto(),
  ]);

  if (!rango || !manifiesto) {
    return (
      <Card>
        <p className="text-[13px] text-system-600">{TEXTOS.avatar.pantalla.error}</p>
      </Card>
    );
  }
  const poseidos = objetos.map((o) => o.clave);
  const visible = manifiestoVisible(manifiesto.manifiesto, etapa, new Set(poseidos));

  return (
    <EditorDeAvatar
      datos={{
        rango: rango.numero,
        nombreDelRango: rango.nombre,
        etapa,
        totalDeEtapas: ETAPAS_VISUALES,
        proximoCambio: proximoCambioDeEtapa(rango.numero),
        apariencia,
        poseidos,
        huella: manifiesto.huella,
        capas: visible.capas,
      }}
    />
  );
}
