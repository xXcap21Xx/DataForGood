// /api/campanas — listado y creación de campañas. Lo usa casi toda la zona de usuario.
// Antes de leer, activa las campañas aceptadas cuya fecha llegó y finaliza las vencidas (lib/campaign-date.ts).
// El POST exige sesión y organización de perfil, y solo crea borradores o campañas en revisión
// (lib/campanas/estado-del-creador.ts).
// El listado general y ?id= solo devuelven lo que quien consulta puede ver (lib/campanas/visibilidad.ts).

import { NextResponse } from "next/server";
import { sqlPuedeEliminar } from "@/lib/campanas/eliminar";
import { especialDesdeFila } from "@/lib/campanas/especial";
import { pool } from "@/lib/db";
import { avisarCampanaPorRevisar } from "@/lib/notificaciones/avisos-a-supervisores";
import { getSessionUser } from "@/lib/session";
import { sinDatosInternos } from "@/lib/campanas/sin-datos-internos";
import { leerFormulario, respuestaDeFormularioInvalido } from "@/lib/formulario";
import { idsDeCampanasConBaneo, motivoDeBaneo } from "@/lib/campanas/baneos";
import { yaReporto } from "@/lib/reportes/reportes";
import { inscripcionDe } from "@/lib/campanas/inscripciones";
import { errorDeOrganizacion } from "@/lib/campanas/organizacion";
import { resolverOrganizacionDeCampana } from "@/lib/usuarios/organizaciones";
import { normalizarSecciones, seccionesDesdeFila } from "@/lib/campanas/checklist";
import { enviadosPorTipoDesdeFila, limitePorTipoDesdeFila, resolverMetaYLimites } from "@/lib/campanas/limite-por-tipo";
import { cuotaPorTipoDesdeFila, errorDeMaximoSobreLimite, resolverCuotaYMaximos } from "@/lib/campanas/cuota-por-tipo";
import { normalizarFormatosDeDocumento } from "@/lib/aportes/archivo";
import { columnasCalculadas, guardarTiposDeCampana } from "@/lib/campanas/tipos-de-campana";
import { guardarChecklists } from "@/lib/campanas/tabla-checklists";
import { XP_POR_APORTE, errorDeEstadoPedido, errorDeRolDeCreador } from "@/lib/campanas/estado-del-creador";
import { pausaDesdeFila } from "@/lib/campanas/pausa";
import { datosAbiertosDesdeFila } from "@/lib/campanas/datos-abiertos";
import { avisoDeTopeAnonimoLleno } from "@/lib/campanas/aportes-anonimos";
import { limiteDeAportesAnonimos } from "@/lib/campanas/tope-anonimos";
import { rechazoDesdeFila } from "@/lib/campanas/rechazo";
import { ESTADOS_PUBLICOS, condicionDeVisibilidad } from "@/lib/campanas/visibilidad";
import { agregarEtiquetas, guardarEtiquetasDeCampana } from "@/lib/etiquetas/catalogo";
import { validarProposito } from "@/lib/campanas/proposito";
import { crearPropuestas, revisarTematicaDeCampana } from "@/lib/tematicas/catalogo";
import { hasRootSession } from "@/lib/rootSession";
import { campanasParaTi } from "@/lib/usuarios/inicio";
import { puedeAportar } from "@/lib/usuarios/rol-asignable";
import { activateScheduledCampaigns, ahoraEnZona, calculateCampaignDaysRemaining, errorDeFinAntesDeInicio, errorDeInicioPasado, finalizeExpiredCampaigns, normalizeCampaignDate, normalizeCampaignTime } from "@/lib/campaign-date";
import { limpiarImagen, type ImagenLimpia } from "@/lib/aportes/imagen";
import { borrarArchivo, guardarArchivo } from "@/lib/minio";
import { camposDelBanner } from "@/lib/campanas/banner-predeterminado";
import { clavesVisiblesPara, sqlEnAlcance } from "@/lib/supervision/alcance-tematico";
import { obtenerCampanasSimilares } from "@/lib/supervision/similares";

async function obtenerIdsGuardados(usuarioId: number): Promise<Set<number>> {
  const result = await pool.query<{ campana_id: number }>(
    `SELECT campana_id FROM campanas_guardadas WHERE usuario_id = $1`,
    [usuarioId],
  );
  return new Set(result.rows.map((row) => row.campana_id));
}

function normalizeDataTypes(input: unknown): string[] {
  if (!Array.isArray(input)) {
    return [];
  }

  const allowed = new Set(["texto", "foto", "video", "audio", "documento"]);
  return input
    .map((item) => String(item ?? "").trim().toLowerCase())
    .filter((item) => allowed.has(item));
}

function normalizeCampaignStatus(input: unknown): string {
  const value = String(input ?? "borrador").trim().toLowerCase();
  const allowed = new Set([
    "borrador",
    "en_revision",
    "activa",
    "pausada",
    "finalizada",
    "rechazada",
  ]);

  return allowed.has(value) ? value : "borrador";
}

function normalizeChecklistOpciones(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return Array.from(
    new Set(
      input
        .map((item) => String(item ?? "").trim())
        .filter((item) => item.length > 0 && item.length <= 120)
    )
  ).slice(0, 20);
}

function mapCampaign(row: Record<string, unknown>) {
  const dataTypes = Array.isArray(row.data_types)
    ? row.data_types
    : Array.isArray(row.data_types ?? [])
      ? row.data_types
      : [];

  // La lista plana de antes de los títulos ya no existe (checklists en tablas desde el 2026-10-30).
  const checklistOpciones: string[] = [];

  return {
    id: String(row.id ?? ""),
    creatorId: String(row.creator_id ?? ""),
    creatorName: String(row.creator_name ?? ""),
    supervisorId: row.supervisor_id != null ? String(row.supervisor_id) : null,
    supervisedByRoot: Boolean(row.supervisado_por_root),
    latestSupervisionAction: row.latest_supervision_action ? String(row.latest_supervision_action) : null,
    name: String(row.name ?? ""),
    description: String(row.description ?? ""),
    // Siempre con imagen: la suya o la de su temática (2026-11-21).
    ...camposDelBanner(row),
    tematica: String(row.tematica ?? row.tag ?? ""),
    tag: String(row.tag ?? String(row.tematica ?? "")),
    // Subtemáticas (2026-10-27): las pone agregarEtiquetas antes de mapear; las pendientes solo para el creador y la supervisión.
    etiquetas: Array.isArray(row.etiquetas) ? row.etiquetas : [],
    // ¿Para qué se usarán los datos? (2026-10-27, lib/campanas/proposito.ts).
    proposito: row.proposito ? String(row.proposito) : null,
    propositoOtro: row.proposito_otro ? String(row.proposito_otro) : null,
    status: String(row.status ?? "borrador"),
    dataTypes,
    permiteAnonimos: row.permite_anonimos === true,
    // Tope de aportes sin cuenta (2026-11-24): el porcentaje de la meta que eligió el creador (null = el 10%) y los
    // aportes que salen de él con la meta actual.
    porcentajeAnonimos: row.porcentaje_anonimos == null ? null : Number(row.porcentaje_anonimos),
    topeAnonimos: limiteDeAportesAnonimos(
      Number(row.goal_contributions ?? 0),
      row.porcentaje_anonimos == null ? null : Number(row.porcentaje_anonimos),
    ),
    // Formatos de "Archivo" que acepta (2026-10-28); [] = todos.
    formatosDeDocumento: normalizarFormatosDeDocumento(row.formatos_de_documento),
    collectionMode: String(row.collection_mode ?? "checklist"),
    checklistOpciones,
    checklistSecciones: seccionesDesdeFila(row),
    goalContributions: Number(row.goal_contributions ?? 0),
    quotaPerUser: Number(row.quota_per_user ?? 0),
    // Límite total por tipo de dato (2026-10-28, lib/campanas/limite-por-tipo.ts) y lo enviado de cada uno.
    limitePorTipo: limitePorTipoDesdeFila(row),
    cuotaPorTipo: cuotaPorTipoDesdeFila(row),
    // Aprobada y esperando a que su creador la active (2026-10-31).
    esperaActivacion: row.espera_activacion === true,
    enviadosPorTipo: enviadosPorTipoDesdeFila(row),
    currentContributions: Number(row.current_contributions ?? 0),
    approvedContributions: Number(row.approved_contributions ?? 0),
    pendingContributions: Number(row.pending_contributions ?? 0),
    rejectedContributions: Number(row.rejected_contributions ?? 0),
    participants: Number(row.participants ?? 0),
    startDate: normalizeCampaignDate(row.start_date),
    startTime: normalizeCampaignTime(row.start_time),
    endDate: normalizeCampaignDate(row.end_date),
    endTime: normalizeCampaignTime(row.end_time),
    locationCity: String(row.location_city ?? ""),
    locationState: String(row.location_state ?? ""),
    locationColonia: String(row.location_colonia ?? ""),
    todoElPais: row.todo_el_pais === true,
    organizer: String(row.organizer ?? ""),
    xpPerContribution: Number(row.xp_per_contribution ?? 0),
    isSpecial: Boolean(row.is_special),
    especial: especialDesdeFila(row),
    // Quién la pausó y por qué (null si no está pausada).
    pausa: pausaDesdeFila(row),
    datosAbiertos: datosAbiertosDesdeFila(row),
    // Por qué se rechazó (solo en ?mine=true y mientras siga rechazada).
    rechazo: rechazoDesdeFila(row),
    aceptacion: row.aceptacion_en ? {
      fecha: new Date(String(row.aceptacion_en)).toISOString(),
      mensaje: row.aceptacion_nota ? String(row.aceptacion_nota) : null,
      relacionada: row.aceptacion_relacionada_id ? {
        id: String(row.aceptacion_relacionada_id),
        nombre: String(row.aceptacion_relacionada_nombre),
        abrible: row.aceptacion_relacionada_abrible === true,
      } : null,
    } : null,
    daysRemaining: calculateCampaignDaysRemaining(row.end_date ?? row.endDate),
    hasReviewerAssigned: Boolean(row.has_reviewer_assigned),
    myContributionsCount: row.mis_aportes_count != null ? Number(row.mis_aportes_count) : undefined,
    ...(row.can_delete != null ? { canDelete: row.can_delete === true } : {}),
  };
}

function ajustarBanner(value: unknown, minimo: number, maximo: number, predeterminado: number) {
  const numero = Number(value);
  return Number.isFinite(numero) ? Math.min(maximo, Math.max(minimo, numero)) : predeterminado;
}

// GET: campañas. Modos por query: ?id= (una, con viewer; sin sesión, aporteSinCuenta y topeAnonimoLleno), ?mine=true (creadas por ti),
// ?misAportes=true (aportaste o guardaste), ?available=true (puedes aportar), ?supervised=true (supervisas),
// ?paraTi=true ("Campañas para ti": hasta 3, como en /inicio; otra forma, CampanaParaTi de lib/usuarios/inicio.ts);
// con &todas=true, todas en el orden de recomendación (/campanas las filtra y muestra 3; 2026-11-02).
// Sin parámetros: activas, sin sesión.
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const campaignId = url.searchParams.get("id");
    const similarDe = url.searchParams.get("similarDe");
    const mine = url.searchParams.get("mine") === "true";
    const available = url.searchParams.get("available") === "true";
    const supervised = url.searchParams.get("supervised") === "true";
    // Campañas donde ya se aportó o que se guardaron: el conjunto que muestra "Mis aportes".
    const misAportes = url.searchParams.get("misAportes") === "true";
    // "Campañas para ti" de /campanas (2026-10-27): las mismas hasta 3 que en /inicio.
    const paraTi = url.searchParams.get("paraTi") === "true";
    // Siempre se intenta leer la sesión (aunque el modo no la exija) para poder marcar isSaved.
    const user = await getSessionUser();

    await activateScheduledCampaigns();
    await finalizeExpiredCampaigns();

    if ((mine || available || misAportes || supervised || paraTi) && !user) {
      return NextResponse.json({ error: "Debes iniciar sesion" }, { status: 401 });
    }
    if (paraTi) {
      const todas = url.searchParams.get("todas") === "true";
      return NextResponse.json({ data: await campanasParaTi(user!, todas ? null : undefined) });
    }

    const [savedIds, bannedIds] = user
      ? await Promise.all([obtenerIdsGuardados(user.id), idsDeCampanasConBaneo(user.id)])
      : [new Set<number>(), new Set<number>()];
    // Sin sesión (ni la raíz) no van los ids de creador y supervisor (2026-11-20,
    // lib/campanas/sin-datos-internos.ts).
    const conDatosInternos = user !== null || (await hasRootSession());
    const conIsSaved = (row: Record<string, unknown>) => ({
      ...(conDatosInternos ? mapCampaign(row) : sinDatosInternos(mapCampaign(row))),
      isSaved: savedIds.has(Number(row.id)),
      // Su creador lo baneó: las listas la marcan y no la ofrecen para aportar.
      isBanned: bannedIds.has(Number(row.id)),
      isMine: user ? Number(row.creator_id) === Number(user.id) : false,
    });

    if (supervised) {
      const result = await pool.query(
        `SELECT c.*, ${columnasCalculadas("c")},
                latest_review.accion AS latest_supervision_action
         FROM campanas c
         LEFT JOIN LATERAL (
           SELECT cs.accion
           FROM campana_supervisores cs
           WHERE cs.campana_id = c.id
             AND cs.supervisor_id = $1
           ORDER BY cs.created_at DESC, cs.id DESC
           LIMIT 1
         ) latest_review ON true
         WHERE c.supervisor_id = $1
         ORDER BY c.created_at DESC`,
        [user!.id]
      );
      await agregarEtiquetas(result.rows, user, await hasRootSession());
      return NextResponse.json({ data: result.rows.map(conIsSaved) });
    }

    if (campaignId) {
      const visible = await condicionDeVisibilidad(user, "campanas", 2);
      let result = await pool.query(`SELECT *, ${columnasCalculadas()} FROM campanas WHERE id = $1 AND ${visible.sql} LIMIT 1`, [campaignId, ...visible.params]);
      let soloConsultaSimilar = false;
      // Una programada ajena aún no es pública. Se permite consultarla desde otra campaña en revisión
      // únicamente si ambas figuran como similares y el supervisor puede revisar la campaña de origen.
      if (result.rowCount === 0 && user?.role.includes("supervisor") && similarDe && /^\d{1,15}$/.test(similarDe)) {
        const alcance = await clavesVisiblesPara(Number(user.id));
        const origen = await pool.query(
          `SELECT 1 FROM campanas c WHERE c.id = $1 AND c.status = 'en_revision' AND c.creator_id <> $2
             AND ((c.supervisor_id IS NULL AND NOT c.supervisado_por_root) OR c.supervisor_id = $2)
             AND ${sqlEnAlcance("c", "$3")}`,
          [similarDe, user.id, alcance.propias],
        );
        if (origen.rowCount) {
          const similares = await obtenerCampanasSimilares(similarDe);
          const esSimilarProgramada = similares?.campanas.some((campana) => campana.id === campaignId && campana.status === "aceptada");
          if (esSimilarProgramada) {
            result = await pool.query(
              `SELECT *, ${columnasCalculadas()} FROM campanas WHERE id = $1 AND status = 'aceptada' LIMIT 1`,
              [campaignId],
            );
            soloConsultaSimilar = result.rowCount !== 0;
          }
        }
      }
      if (result.rowCount === 0) return NextResponse.json({ error: "Campaña no encontrada" }, { status: 404 });
      await agregarEtiquetas(result.rows, user, await hasRootSession());
      const campaign = conIsSaved(result.rows[0]);
      const dictamenDeAceptacion = user && campaign.supervisorId === String(user.id)
        ? (await pool.query(
            `SELECT cs.accion, cs.created_at, cs.nota_para_creador, relacionada.name AS relacionada_nombre
             FROM campana_supervisores cs
             LEFT JOIN campanas relacionada ON relacionada.id = cs.campana_relacionada_id
             WHERE cs.campana_id = $1 AND cs.supervisor_id = $2 AND cs.accion IN ('aceptada', 'rechazada')
             ORDER BY cs.created_at DESC, cs.id DESC LIMIT 1`,
            [campaignId, user.id],
          )).rows[0]
        : null;
      // Visita sin sesión (2026-11-11): "Aportar sin cuenta" lleva a /participa/[id], que no usa el enlace
      // del creador (antes aquí se renovaba el enlace y sus visitas se mezclaban). Con el tope de anónimos
      // lleno no se ofrece: la ficha muestra el aviso.
      const sinCuentaPosible = !user && campaign.status === "activa" && campaign.permiteAnonimos;
      const topeAnonimoLleno = sinCuentaPosible
        ? await avisoDeTopeAnonimoLleno(Number(campaign.id), Number(campaign.goalContributions), campaign.porcentajeAnonimos ?? null)
        : null;
      const aporteSinCuenta = sinCuentaPosible && !topeAnonimoLleno;
      return NextResponse.json({
        data: soloConsultaSimilar ? { ...campaign, hasBanner: false } : {
          ...campaign,
          dictamenDeAceptacion: dictamenDeAceptacion?.accion === "aceptada" ? {
            fecha: new Date(dictamenDeAceptacion.created_at).toISOString(),
            mensaje: dictamenDeAceptacion.nota_para_creador || null,
            campanaRelacionada: dictamenDeAceptacion.relacionada_nombre || null,
          } : null,
        },
        viewer: {
          conSesion: user !== null,
          aporteSinCuenta,
          topeAnonimoLleno,
          isCreator: user ? campaign.creatorId === String(user.id) : false,
          isMySupervision: user ? campaign.supervisorId === String(user.id) : false,
          soloConsultaSimilar,
          // Baneado de esta campaña por su creador: la pantalla avisa antes de que intente aportar,
          // con el motivo que escribió el creador.
          baneado: campaign.isBanned,
          motivoDeBaneo: user && campaign.isBanned ? await motivoDeBaneo(campaign.id, user.id) : null,
          // El SuperUsuario le quitó el rol de aportador (2026-11-22): la pantalla avisa en vez de ofrecer aportar.
          sinRolDeAportador: user ? !puedeAportar(user.role) : false,
          // Ya reportó la campaña: /campanas/[id] no le ofrece reportarla otra vez.
          yaReportada: user ? await yaReporto({ tipo: "campana", id: Number(campaign.id) }, Number(user.id)) : false,
          // Ya aceptó los acuerdos para aportar (lib/campanas/inscripciones.ts).
          inscrito: user ? (await inscripcionDe(campaign.id, user.id)) !== null : false,
        },
      });
    }

    const result = mine
      ? await pool.query(
          // Si está rechazada, el motivo, la fecha y la sanción del último rechazo (lib/campanas/rechazo.ts).
          // El reporte con sanción se escribe en la misma transacción que el rechazo: mismo NOW().
          `SELECT c.*, ${columnasCalculadas("c")},
                  -- Eliminar (2026-11-01): borrador, sin aportes o todos en revisión; nunca finalizada (lib/campanas/eliminar.ts).
                  ${sqlPuedeEliminar("c")} AS can_delete,
                  r.motivo AS rechazo_motivo, r.created_at AS rechazo_en, r.por_superusuario AS rechazo_por_root,
                  s.tipo AS rechazo_sancion_tipo, s.dias AS rechazo_sancion_dias,
                  a.created_at AS aceptacion_en, a.nota_para_creador AS aceptacion_nota,
                  relacionada.id AS aceptacion_relacionada_id, relacionada.name AS aceptacion_relacionada_nombre,
                  (relacionada.status = ANY($2::text[]) OR relacionada.creator_id = $1) AS aceptacion_relacionada_abrible,
                  -- Las campañas a las que se parece, si se rechazó por similar (2026-11-11).
                  (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                            'id', p.id, 'nombre', p.name, 'estado', p.status,
                            'abrible', p.status = ANY($2::text[])) ORDER BY rs.orden), '[]'::jsonb)
                     FROM rechazo_campanas_similares rs JOIN campanas p ON p.id = rs.campana_id
                    WHERE rs.dictamen_id = r.id) AS rechazo_similares
           FROM campanas c
           LEFT JOIN LATERAL (
             SELECT cs.accion, cs.created_at, cs.nota_para_creador, cs.campana_relacionada_id
             FROM campana_supervisores cs WHERE cs.campana_id = c.id
               AND cs.accion IN ('aceptada', 'rechazada')
             ORDER BY cs.created_at DESC, cs.id DESC LIMIT 1
           ) ultima ON true
           LEFT JOIN LATERAL (
             SELECT ultima.created_at, ultima.nota_para_creador, ultima.campana_relacionada_id
             WHERE ultima.accion = 'aceptada' AND c.status IN ('aceptada', 'activa', 'pausada', 'finalizada')
           ) a ON true
           LEFT JOIN campanas relacionada ON relacionada.id = a.campana_relacionada_id
           LEFT JOIN LATERAL (
             SELECT cs.id, cs.motivo, cs.created_at, cs.por_superusuario
             FROM campana_supervisores cs
             WHERE cs.campana_id = c.id AND cs.accion = 'rechazada' AND c.status = 'rechazada'
             ORDER BY cs.created_at DESC, cs.id DESC
             LIMIT 1
           ) r ON true
           LEFT JOIN LATERAL (
             SELECT sa.tipo, sa.dias
             FROM reportes rp JOIN sanciones sa ON sa.id = rp.sancion_id
             WHERE rp.campana_id = c.id AND rp.origen = 'rechazo' AND rp.resuelto_en = r.created_at
             LIMIT 1
           ) s ON true
           WHERE c.creator_id = $1
           ORDER BY c.created_at DESC`,
          [user!.id, [...ESTADOS_PUBLICOS]],
        )
      : available
        ? await pool.query(
            `SELECT *, ${columnasCalculadas()} FROM campanas
             WHERE creator_id <> $1 AND status = 'activa'
               AND NOT EXISTS (SELECT 1 FROM campana_baneados b WHERE b.campana_id = campanas.id AND b.usuario_id = $1)
             ORDER BY created_at DESC`,
            [user!.id],
          )
        : misAportes
          ? await pool.query(
              `SELECT campanas.*, ${columnasCalculadas()},
                      (SELECT COUNT(*)::int FROM aportes a2 WHERE a2.campaign_id = campanas.id AND a2.user_id = $1) AS mis_aportes_count
               FROM campanas
               -- Las propias solo si las guardó (2026-10-19: el creador guardaba la suya y no la
               -- veía en ningún lado); en las propias no se aporta.
               WHERE (creator_id <> $1 AND EXISTS (SELECT 1 FROM aportes a WHERE a.campaign_id = campanas.id AND a.user_id = $1))
                  OR EXISTS (SELECT 1 FROM campanas_guardadas g WHERE g.campana_id = campanas.id AND g.usuario_id = $1)
               ORDER BY created_at DESC`,
              [user!.id],
            )
          : await condicionDeVisibilidad(user).then((visible) =>
              pool.query(`SELECT *, ${columnasCalculadas()} FROM campanas WHERE ${visible.sql} ORDER BY created_at DESC`, visible.params),
            );

    await agregarEtiquetas(result.rows, user, await hasRootSession());
    return NextResponse.json({ data: result.rows.map(conIsSaved) });
  } catch (error) {
    console.error("Error listando campanas", error);
    return NextResponse.json({ error: "No se pudieron listar las campanas" }, { status: 500 });
  }
}

// POST: crea una campaña. Exige el rol de creador de campaña (2026-11-22; 403 sin él) y organización en el
// perfil, y valida campos obligatorios salvo en borrador.
export async function POST(request: Request) {
  try {
    // La campaña siempre es de quien tiene la sesión: nunca se toma el creador del body.
    const sessionUser = await getSessionUser();
    if (!sessionUser) return NextResponse.json({ error: "Debes iniciar sesión" }, { status: 401 });
    const errorDeRol = errorDeRolDeCreador(sessionUser.role, null, null);
    if (errorDeRol) return NextResponse.json({ error: errorDeRol }, { status: 403 });
    if (!sessionUser.organizacion?.trim()) {
      return NextResponse.json(
        { error: "Debes pertenecer a una organización para crear una campaña. Agrégala en Mi cuenta." },
        { status: 403 }
      );
    }
    let body: Record<string, unknown> = {};
    let bannerFile: File | null = null;
    let bannerImagen: ImagenLimpia | null = null;
    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      const form = await leerFormulario(request);
      if (!form) return respuestaDeFormularioInvalido();
      try {
        body = JSON.parse(String(form.get("payload") ?? "{}")) as Record<string, unknown>;
      } catch {
        return NextResponse.json({ error: "Los datos de la campaña no son válidos" }, { status: 400 });
      }
      const entrada = form.get("banner");
      bannerFile = entrada instanceof File && entrada.size > 0 ? entrada : null;
    } else {
      body = await request.json().catch(() => ({}));
    }

    if (bannerFile) {
      if (bannerFile.size > 5 * 1024 * 1024) {
        return NextResponse.json({ error: "El banner no puede superar los 5 MB" }, { status: 400 });
      }
      const bannerLimpio = await limpiarImagen(bannerFile);
      if (!bannerLimpio.ok) return NextResponse.json({ error: bannerLimpio.error }, { status: 400 });
      bannerImagen = bannerLimpio.imagen;
    }

    const name = String(body.name ?? "").trim();
    const description = String(body.description ?? "").trim();
    const tematicaPedida = String(body.tematica ?? body.theme ?? body.tag ?? "").trim();

    if (!name || !description || !tematicaPedida) {
      return NextResponse.json(
        { error: "name, description y tematica son obligatorios" },
        { status: 400 }
      );
    }
    // Temática del catálogo, o una nueva que propone el creador con `tematicaNueva: true` (2026-10-29):
    // queda pendiente hasta que el SuperUsuario la revisa y se da de alta justo antes de guardar.
    const tematicaRevisada = await revisarTematicaDeCampana(tematicaPedida, Number(sessionUser.id), {
      proponer: body.tematicaNueva === true,
    });
    if (!tematicaRevisada.ok) return NextResponse.json({ error: tematicaRevisada.error }, { status: 400 });
    const tematica = tematicaRevisada.tematica;
    const tag = tematica;

    const creatorId = Number(sessionUser.id);
    const bannerScale = ajustarBanner(body.bannerScale, 0.75, 2, 1);
    const bannerPositionX = ajustarBanner(body.bannerPositionX, 0, 100, 50);
    const bannerPositionY = ajustarBanner(body.bannerPositionY, 0, 100, 50);
    const creator = `${sessionUser.nombre} ${sessionUser.apellidos}`.trim();
    if (!creator) {
      return NextResponse.json(
        { error: "El nombre del usuario creador es obligatorio" },
        { status: 400 }
      );
    }

    const dataTypes = normalizeDataTypes(body.dataTypes ?? body.data_types ?? []);
    // Formatos de "Archivo" (2026-10-28): solo si pide archivos; [] = todos.
    const formatosDeDocumento = dataTypes.includes("documento") ? normalizarFormatosDeDocumento(body.formatosDeDocumento) : [];
    const status = normalizeCampaignStatus(body.status ?? "borrador");
    const errorDeEstado = await errorDeEstadoPedido(status, creatorId);
    if (errorDeEstado) return NextResponse.json({ error: errorDeEstado }, { status: 400 });
    // Propósito (2026-10-27): obligatorio para enviar a revisión; un borrador puede no tenerlo.
    const proposito = validarProposito(body.proposito, body.propositoOtro ?? body.proposito_otro, status !== "borrador");
    if (!proposito.ok) return NextResponse.json({ error: proposito.error }, { status: 400 });
    // Checklists con título (la descripción del aporte siempre es obligatoria:
    // es el texto libre). Un cliente viejo que manda la lista plana
    // checklistOpciones la guarda como un solo checklist titulado "Checklist".
    const seccionesEnviadas =
      body.checklistSecciones ?? body.checklist_secciones ??
      (Array.isArray(body.checklistOpciones ?? body.checklist_opciones)
        ? [{ titulo: "Características", opciones: normalizeChecklistOpciones(body.checklistOpciones ?? body.checklist_opciones) }]
        : []);
    // Cada checklist va con su tipo de dato (2026-10-28); los de tipos que no pide se quitan.
    const secciones = normalizarSecciones(seccionesEnviadas, dataTypes);
    if (!secciones.ok) {
      return NextResponse.json({ error: secciones.error }, { status: 400 });
    }
    const checklistSecciones = secciones.secciones;
    const collectionMode = checklistSecciones.length > 0 ? "checklist" : "texto_libre";

    // Meta por tipo de dato (por defecto: un límite por tipo y la meta es su suma) o meta general
    // (2026-10-28, lib/campanas/limite-por-tipo.ts). Los límites solo de los tipos que pide.
    const limitePorTipo = resolverMetaYLimites(body, dataTypes, status !== "borrador");
    if (!limitePorTipo.ok) return NextResponse.json({ error: limitePorTipo.error }, { status: 400 });
    const goalContributions = limitePorTipo.metaDeLaSuma ?? Number(body.goalContributions ?? body.goal_contributions ?? 0);
    // Máximo por persona de cada tipo (2026-10-31, lib/campanas/cuota-por-tipo.ts): con meta por tipo, la
    // cuota es la suma de los máximos; con meta general, la escrita y máximos opcionales.
    const cuotaPorTipo = resolverCuotaYMaximos({
      porTipo: body.metaPorTipo === true && "cuotaPorTipo" in body,
      maximos: body.cuotaPorTipo,
      tipos: dataTypes,
      cuotaEscrita: Number(body.quotaPerUser ?? body.quota_per_user ?? 1),
      exigirCompleto: status !== "borrador",
    });
    if (!cuotaPorTipo.ok) return NextResponse.json({ error: cuotaPorTipo.error }, { status: 400 });
    const errorDeMaximo = errorDeMaximoSobreLimite(cuotaPorTipo.maximos, limitePorTipo.limite);
    if (errorDeMaximo) return NextResponse.json({ error: errorDeMaximo }, { status: 400 });
    const quotaPerUser = cuotaPorTipo.cuota;
    // XP, contadores, "especial" y "revisor asignado" los decide el sistema, no el body: una campaña
    // nueva empieza en cero (su fila de campana_estadisticas la crea un trigger), no especial y sin revisor.
    const xpPerContribution = XP_POR_APORTE;

    const startDate = normalizeCampaignDate(body.startDate ?? body.start_date);
    const endDate = normalizeCampaignDate(body.endDate ?? body.end_date);
    // Para todo el país: sin estado, municipio ni colonia (lib/campanas/ubicacion.ts).
    const todoElPais = body.todoElPais === true;
    const locationCity = todoElPais ? "" : String(body.locationCity ?? body.location_city ?? "").trim();
    const locationState = todoElPais ? "" : String(body.locationState ?? body.location_state ?? "").trim();
    // Sin municipio la campaña abarca todo el estado, y la colonia no aplica.
    const locationColonia = locationCity ? String(body.locationColonia ?? body.location_colonia ?? "").trim() : "";
    let organizer = String(body.organizer ?? "").trim();
    const errorOrganizacion = errorDeOrganizacion(organizer);
    if (errorOrganizacion) return NextResponse.json({ error: errorOrganizacion }, { status: 400 });
    // Solo una organización aprobada o la que propuso el creador (2026-11-29, lib/usuarios/organizaciones.ts).
    if (organizer) {
      const resuelta = await resolverOrganizacionDeCampana(organizer, sessionUser);
      if (!resuelta.ok) return NextResponse.json({ error: resuelta.error }, { status: 400 });
      organizer = resuelta.valor ?? "";
    }

    // Ni siquiera un borrador empieza antes de hoy (día de Tepic; hoy sí se permite)
    // ni termina antes de empezar.
    const errorDeInicio = errorDeInicioPasado(startDate) ?? errorDeFinAntesDeInicio(startDate, endDate);
    if (errorDeInicio) {
      return NextResponse.json({ error: errorDeInicio }, { status: 400 });
    }

    // Un borrador puede quedar incompleto a propósito; para cualquier otro
    // estado (en_revision, activa...) sí se exigen los campos importantes,
    // igual que ya hace NuevaCampanaForm en el cliente.
    if (status !== "borrador") {
      if (dataTypes.length === 0) {
        return NextResponse.json({ error: "Selecciona al menos un tipo de dato" }, { status: 400 });
      }
      if (!goalContributions || goalContributions <= 0) {
        return NextResponse.json({ error: "La meta de aportes debe ser mayor a 0" }, { status: 400 });
      }
      if (!quotaPerUser || quotaPerUser <= 0) {
        return NextResponse.json({ error: "La cuota por persona debe ser mayor a 0" }, { status: 400 });
      }
      if (!startDate) {
        return NextResponse.json({ error: "La fecha de inicio es obligatoria" }, { status: 400 });
      }
      if (!endDate) {
        return NextResponse.json({ error: "La fecha de finalización es obligatoria" }, { status: 400 });
      }
      if (!locationState && !todoElPais) {
        return NextResponse.json({ error: "Selecciona un estado" }, { status: 400 });
      }
    }

    await crearPropuestas(tematicaRevisada.porCrear, creatorId);

    const ahora = ahoraEnZona();
    const horaDeCreacion = `${String(ahora.hour).padStart(2, "0")}:${String(ahora.minute).padStart(2, "0")}`;

    // La campaña y sus etiquetas (subtemáticas, opcionales) se guardan juntas: una etiqueta
    // inválida no deja una campaña a medias.
    const cliente = await pool.connect();
    let result;
    try {
      await cliente.query("BEGIN");
      result = await cliente.query(
        `INSERT INTO campanas (
          creator_id,
          creator_name,
          name,
          description,
          tematica,
          tag,
          status,
          collection_mode,
          goal_contributions,
          quota_per_user,
          start_date,
          end_date,
          location_city,
          location_state,
          location_colonia,
          organizer,
          xp_per_contribution,
          start_time,
          end_time,
          todo_el_pais,
          proposito,
          proposito_otro
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
          $16, $17, $18, $19, $20, $21, $22
        ) RETURNING id`,
        [
          creatorId,
          creator,
          name,
          description,
          tematica,
          tag,
          status,
          collectionMode,
          goalContributions,
          quotaPerUser,
          startDate,
          endDate,
          locationCity,
          locationState,
          locationColonia,
          organizer,
          xpPerContribution,
          horaDeCreacion,
          horaDeCreacion,
          todoElPais,
          proposito.proposito,
          proposito.otro,
        ]
      );
      if (bannerImagen) {
        const guardado = await guardarArchivo(bannerImagen.contenido, {
          subdir: `campanas/${creatorId}`,
          extension: bannerImagen.extension,
          mimeType: bannerImagen.mimeType,
        });
        try {
          await cliente.query(
            `UPDATE campanas SET banner_path = $2, banner_scale = $3, banner_position_x = $4, banner_position_y = $5, updated_at = NOW() WHERE id = $1`,
            [result.rows[0].id, guardado.relativePath, bannerScale, bannerPositionX, bannerPositionY],
          );
        } catch (error) {
          await borrarArchivo(guardado.relativePath).catch(() => {});
          throw error;
        }
      }
      // Checklists (tabla campana_checklists, 2026-10-30).
      await guardarChecklists(cliente, result.rows[0].id, checklistSecciones);
      // Tipos de dato con su límite y formatos (tabla campana_tipos, 2026-10-30).
      await guardarTiposDeCampana(cliente, result.rows[0].id, {
        tipos: dataTypes,
        limite: limitePorTipo.limite,
        cuota: cuotaPorTipo.maximos,
        formatos: formatosDeDocumento,
      });
      if ("etiquetas" in body) {
        const errorDeEtiquetas = await guardarEtiquetasDeCampana(cliente, {
          campanaId: Number(result.rows[0].id),
          tematica,
          nombres: body.etiquetas,
          usuarioId: creatorId,
        });
        if (errorDeEtiquetas) {
          await cliente.query("ROLLBACK");
          return NextResponse.json({ error: errorDeEtiquetas }, { status: 400 });
        }
      }
      result = await cliente.query(`SELECT c.*, ${columnasCalculadas("c")} FROM campanas c WHERE c.id = $1`, [
        result.rows[0].id,
      ]);
      await cliente.query("COMMIT");
    } catch (error) {
      await cliente.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      cliente.release();
    }
    await agregarEtiquetas(result.rows, sessionUser);

    if (result.rows[0].status === "en_revision") {
      avisarCampanaPorRevisar({ id: Number(result.rows[0].id), creadorId: creatorId });
    }

    return NextResponse.json(
      {
        message: "Campaña creada",
        data: mapCampaign(result.rows[0]),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error creando campaña", error);
    return NextResponse.json(
      { error: "No se pudo crear la campaña" },
      { status: 500 }
    );
  }
}
