"use client";

// Campo de organización (2026-10-26): a cuál pertenece la persona (/bienvenida, /cuenta) o cuál
// impulsa una campaña (formulario de campaña). Se elige del catálogo o se escribe; en el perfil, una
// nueva entra al catálogo al guardar (lib/usuarios/organizaciones.ts). Sugerencias de
// GET /api/organizaciones (ui/CampoConSugerencias). Marcado como control para Field.
// Desde el 2026-11-29 solo se sugieren las aprobadas: si lo escrito no es una de ellas, un aviso bajo el campo dice
// que el SuperUsuario la revisará (`uso` cambia el texto entre el perfil y una campaña).

import { useState } from "react";

import { marcarComoControl } from "@/components/ui/CampoEtiquetado";
import CampoConSugerencias, { type PropsDeCampoConSugerencias } from "@/components/ui/CampoConSugerencias";
import { LARGO_MAXIMO_DE_ORGANIZACION, claveDeCatalogo } from "@/lib/perfil-opciones";

const AVISO: Record<"perfil" | "campana", string> = {
  perfil:
    "No está entre las organizaciones aprobadas. Al guardar, el SuperUsuario la revisará: mientras tanto se ve en tu perfil, pero no se sugiere a otras personas; si no la aprueba, tu perfil quedará sin organización.",
  campana:
    "No está entre las organizaciones aprobadas. Al guardar, el SuperUsuario la revisará; si no la aprueba, la campaña quedará sin organización. Solo puedes usar una en revisión si la propusiste tú.",
};

const CampoDeOrganizacion = marcarComoControl(function CampoDeOrganizacion({
  uso = "perfil",
  ...props
}: PropsDeCampoConSugerencias & { uso?: "perfil" | "campana" }) {
  // null mientras no llegan las aprobadas: sin la lista no se sabe si hay que avisar.
  const [aprobadas, setAprobadas] = useState<readonly string[] | null>(null);
  const clave = claveDeCatalogo(props.value);
  const fueraDelCatalogo = aprobadas !== null && clave !== "" && !aprobadas.some((nombre) => claveDeCatalogo(nombre) === clave);

  return (
    <>
      <CampoConSugerencias
        placeholder="Escribe o elige tu organización"
        maxLength={LARGO_MAXIMO_DE_ORGANIZACION}
        {...props}
        url="/api/organizaciones"
        onOpciones={setAprobadas}
      />
      {fueraDelCatalogo ? (
        <p className="mt-1.5 text-[12px] leading-snug text-warning-800" role="status">
          {AVISO[uso]}
        </p>
      ) : null}
    </>
  );
});

export default CampoDeOrganizacion;
