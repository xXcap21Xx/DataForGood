// Esta función NO calcula ni concede nada (RNF-GAM-06): lee lo guardado. EXP, contadores, rangos y medallas los
// escriben lib/gamificacion/recompensas.ts y lib/gamificacion/evaluacion.ts. La distribución de calificaciones sale de
// aportes.calificacion, así que también muestra los aceptados antes del lanzamiento, que el rango no cuenta (RF-GAM-67).
//
// Visibilidad (RF-GAM-78, RNF-GAM-14): la consulta lee el catálogo, pero de un rango avistado o por descubrir solo
// salen el número y los requisitos: fichas y eslabones se arman aquí, con tipos que no admiten más.

import { pool } from "@/lib/db";
import { NOMBRES_DE_ESTRELLAS, calificacionDesde, type CalificacionDeAporte } from "@/lib/aportes/calificacion";
import { ZONA_DE_CAMPANAS, hoyEnTepic } from "@/lib/fecha-de-tepic";
import { medallaVisible, medallasMasCercanas, type MedallaCercaDeSubir, type MedallaConAvance, type NivelDeMedalla } from "./medallas";
import { enfoquesElegidos, nombreDelEnfoque } from "./enfoque";
import { valoresDeMedallas } from "./evaluacion";
import { sumarDias } from "./racha-reglas";
import type {
  AporteDelDia,
  CalendarioDeRachaDelMes,
  DatosDeTrayectoria,
  EslabonDeLaTrayectoria,
  HitoDelRecorrido,
  DiaDelCalendario,
  EventoDeRacha,
  ResumenDeCalificaciones,
} from "./mi-progreso-tipos";
import { requisitosDe, type FilaDeRango } from "./progreso";
import type { EstadoDeDiaDeRacha, ResumenDeProgreso } from "./progreso-tipos";
import {
  CLAVES_DE_REQUISITO,
  estadoDeRango,
  fechaCortaDeAscenso,
  fechaDelRecorrido,
  lapsoDeAscenso,
  nombreCortoDeRango,
  nombreDeRangoConEnfoque,
  requisitosDeRango,
  textoDeAscenso,
  textoDeCompletado,
  type ClaveDeRequisito,
  type FichaDeRango,
  type ValoresPorRequisito,
} from "./rangos";

const MEDALLAS_CERCA = 3;
const ESTRELLAS: readonly CalificacionDeAporte[] = [5, 4, 3, 2, 1];
const ESTADOS_DE_DIA = new Set<string>(["confirmado", "protegido", "sin_actividad", "suspendido"]);

/** Las mismas palabras que /mis-aportes e /inicio. */
const ESTADO_DE_APORTE: Record<string, Pick<AporteDelDia, "estado" | "tono">> = {
  pendiente: { estado: "En revisión", tono: "warn" },
  espera_final: { estado: "En revisión", tono: "warn" },
  aceptado: { estado: "Aceptado", tono: "ok" },
  rechazado: { estado: "Rechazado", tono: "danger" },
};

const TEXTO_DE_EVENTO: Record<string, string> = {
  protector_consumido: "Protector consumido.",
  racha_interrumpida: "Racha interrumpida.",
  racha_recuperada: "Racha reavivada.",
};

type FilaDeAscenso = { rango: number; alcanzado_en: Date; requisitos: unknown };

/**
 * Los ascensos de una persona: la fecha de cada uno y lo que pidió. Lo que pidió sale de rango_ascensos.requisitos,
 * que evaluacion.ts guarda al subir para que un cambio posterior del catálogo no lo altere (RF-GAM-64, 83); el
 * catálogo vigente solo se usa si falta la fila o el dato guardado no es válido (por ejemplo, el rango 1).
 */
async function leerAscensos(usuarioId: number | string) {
  const { rows } = await pool.query<FilaDeAscenso>(
    `SELECT rango, alcanzado_en, requisitos FROM rango_ascensos WHERE usuario_id = $1`,
    [usuarioId],
  );
  const fila = (rango: number) => rows.find((a) => a.rango === rango);
  return {
    fecha: (rango: number): Date | null => fila(rango)?.alcanzado_en ?? null,
    pidio: (r: FilaDeRango): ValoresPorRequisito => {
      const guardado = fila(r.numero)?.requisitos as Partial<Record<ClaveDeRequisito, unknown>> | null | undefined;
      const valido =
        !!guardado && CLAVES_DE_REQUISITO.every((c) => typeof guardado[c] === "number" && Number.isFinite(guardado[c]));
      return valido ? (guardado as ValoresPorRequisito) : requisitosDe(r);
    },
  };
}

type Ascensos = Awaited<ReturnType<typeof leerAscensos>>;

/**
 * Lo que pide completar cada rango (presentación del 2026-11-22, ver rangos.ts): lo que el catálogo pide para llegar al
 * siguiente. Si ese siguiente ya se alcanzó, lo que pidió al subir (rango_ascensos); si no, el catálogo vigente. null en
 * el último rango.
 */
function paraCompletar(rangos: FilaDeRango[], numero: number, actual: number, ascensos: Ascensos): ValoresPorRequisito | null {
  const siguiente = rangos.find((r) => r.numero === numero + 1);
  if (!siguiente) return null;
  return siguiente.numero <= actual ? ascensos.pidio(siguiente) : requisitosDe(siguiente);
}

/** Una ficha por rango: los alcanzados y los por descubrir se arman aquí; actual, siguiente y avistado ya vienen armadas. */
function fichasDeLaTrayectoria(
  rangos: FilaDeRango[],
  actual: number,
  ascensos: Ascensos,
  armadas: FichaDeRango[],
): FichaDeRango[] {
  const ascenso = ascensos.fecha;
  const fichas: FichaDeRango[] = [];
  for (const r of rangos) {
    const estado = estadoDeRango(r.numero, actual);
    const completar = paraCompletar(rangos, r.numero, actual, ascensos);
    const requisitos = completar ? requisitosDeRango(completar) : [];
    if (estado === "alcanzado") {
      fichas.push({
        estado,
        numero: r.numero,
        nombre: r.nombre,
        descripcion: r.descripcion,
        etapaDelAvatar: r.etapa_avatar ?? r.numero,
        requisitos,
        textoDeAscenso: textoDeAscenso(r.numero, ascenso(r.numero), ascenso(r.numero - 1)),
        // Un rango se completa el día que se llega al siguiente; el rango 1 se tiene desde que se crea la cuenta.
        textoDeCompletado: textoDeCompletado(r.numero === 1 ? null : ascenso(r.numero), ascenso(r.numero + 1)),
      });
    } else if (estado === "oculto") {
      fichas.push({ estado, numero: r.numero, requisitos });
    } else {
      const armada = armadas.find((f) => f.numero === r.numero);
      if (armada) fichas.push(armada);
    }
  }
  return fichas;
}

function resumenDeCalificaciones(filas: { calificacion: number | null; cuenta: number }[]): ResumenDeCalificaciones {
  const cuentas: Record<CalificacionDeAporte, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sinCalificacion = 0;
  for (const f of filas) {
    const estrellas = calificacionDesde(f.calificacion);
    if (estrellas === null) sinCalificacion += f.cuenta;
    else cuentas[estrellas] += f.cuenta;
  }
  const mayor = Math.max(1, ...Object.values(cuentas));
  return {
    filas: ESTRELLAS.map((estrellas) => ({
      estrellas,
      nombre: NOMBRES_DE_ESTRELLAS[estrellas],
      cuenta: cuentas[estrellas],
      porcentaje: Math.round((cuentas[estrellas] / mayor) * 100),
    })),
    calificados: ESTRELLAS.reduce((suma, e) => suma + cuentas[e], 0),
    altos: cuentas[4] + cuentas[5],
    maximos: cuentas[5],
    sinCalificacion,
  };
}

/**
 * «Cómo calificaron tus aportes» de Mis aportes (RF-GAM-99): aportes aceptados por calificación, de 5★ a 1★. Los
 * anónimos no llevan user_id: quedan fuera (RN-GAM-26). null si falla (se loguea el error).
 */
export async function obtenerCalificacionesDeAportes(usuarioId: number | string): Promise<ResumenDeCalificaciones | null> {
  try {
    const { rows } = await pool.query<{ calificacion: number | null; cuenta: number }>(
      `SELECT calificacion, COUNT(*)::int AS cuenta
        FROM aportes WHERE user_id = $1 AND status = 'aceptado'
        GROUP BY calificacion`,
      [usuarioId],
    );
    return resumenDeCalificaciones(rows);
  } catch (error) {
    console.error("Error armando las calificaciones de los aportes", error);
    return null;
  }
}

/**
 * Las medallas con menos camino hacia su siguiente nivel (RF-GAM-46 a 49), para Inicio mientras no exista la
 * pestaña Medallas. Usa los mismos valores con los que se conceden (lib/gamificacion/evaluacion.ts). null si falla.
 */
export async function obtenerMedallasCercaDeSubir(usuarioId: number | string): Promise<MedallaCercaDeSubir[] | null> {
  try {
    const [medallasR, nivelesR, valores, elegidos] = await Promise.all([
      pool.query<{
        id: number;
        clave: string;
        nombre: string;
        grupo: string | null;
        enfoque: string | null;
        mide: string | null;
        nivel_actual: number;
        valor_actual: number;
      }>(
        `SELECT m.id, m.clave, m.nombre, m.grupo, m.criterio->>'enfoque' AS enfoque, m.mide,
                COALESCE(mu.nivel_actual, 0)::int AS nivel_actual, COALESCE(mu.valor_actual, 0)::int AS valor_actual
          FROM medallas m
          LEFT JOIN medallas_usuario mu ON mu.medalla_id = m.id AND mu.usuario_id = $1
          WHERE m.activa AND m.clave IS NOT NULL
          ORDER BY m.id`,
        [usuarioId],
      ),
      pool.query<NivelDeMedalla & { medalla_id: number }>(
        `SELECT medalla_id, nivel, nombre, umbral, ilustracion_path AS ilustracion FROM medalla_niveles ORDER BY medalla_id, nivel`,
      ),
      valoresDeMedallas(pool, usuarioId),
      enfoquesElegidos(pool, usuarioId),
    ]);
    const enfoquesConLogro = new Set(medallasR.rows.flatMap((m) => (m.enfoque ? [m.enfoque] : [])));
    const medallas: MedallaConAvance[] = medallasR.rows.filter((m) => medallaVisible(m, elegidos, enfoquesConLogro)).map((m) => ({
      clave: m.clave,
      nombre: m.nombre,
      mide: m.mide,
      nivelActual: m.nivel_actual,
      // El valor de hoy: Pulso Firme puede bajar si llega un rechazo tardío; el nivel guardado no baja (RF-GAM-47).
      valor: (m.mide && valores[m.mide]) || 0,
      niveles: nivelesR.rows.filter((n) => n.medalla_id === m.id),
    }));
    return medallasMasCercanas(medallas, MEDALLAS_CERCA);
  } catch (error) {
    console.error("Error armando las medallas cerca de subir", error);
    return null;
  }
}

// -------------
// Trayectoria 
// -------------

/** Los 20 rangos como tarjetas del camino. De avistado y por descubrir solo salen número, estado y EXP que piden. */
function eslabonesDeLaTrayectoria(
  rangos: FilaDeRango[],
  progreso: ResumenDeProgreso,
  ascensos: Ascensos,
): EslabonDeLaTrayectoria[] {
  const actual = progreso.rangoActual;
  const ascenso = ascensos.fecha;
  return rangos.map((r) => {
    const estado = estadoDeRango(r.numero, actual);
    const visible = estado === "alcanzado" || estado === "actual" || estado === "siguiente";
    const detalle =
      estado === "alcanzado"
        ? fechaCortaDeAscenso(ascenso(r.numero)) || "Alcanzado"
        : estado === "actual"
          ? progreso.siguiente
            ? `${progreso.siguiente.cumplidos} de ${progreso.siguiente.activos} requisitos`
            : "Tu rango"
          : estado === "siguiente"
            ? "Al completar tu rango"
            : estado === "avistado"
              ? "Tiene pista"
              : r.numero === progreso.totalDeRangos
                ? "El último"
                : "Por descubrir";
    return {
      numero: r.numero,
      estado,
      nombreCorto: visible ? nombreCortoDeRango(r.nombre) : null,
      nombre: visible ? r.nombre : null,
      detalle,
      // La EXP que pide completarlo (2026-11-22); null en el último rango.
      expQuePide: paraCompletar(rangos, r.numero, actual, ascensos)?.exp ?? null,
    };
  });
}

/** Lo que la pestaña Trayectoria muestra además de ResumenDeProgreso; null si falla (se loguea el error). */
export async function obtenerDatosDeTrayectoria(
  usuarioId: number | string,
  progreso: ResumenDeProgreso,
): Promise<DatosDeTrayectoria | null> {
  try {
    const [rangosR, ascensosR, enfoque] = await Promise.all([
      pool.query<FilaDeRango>(
        `SELECT numero, nombre, descripcion, etapa_avatar, req_exp, req_aportes, req_excelentes,
                req_excepcionales, req_racha, req_misiones
          FROM rangos ORDER BY numero`,
      ),
      leerAscensos(usuarioId),
      nombreDelEnfoque(pool, usuarioId),
    ]);
    const rangos = rangosR.rows.map((r) => ({ ...r, nombre: nombreDeRangoConEnfoque(r.nombre, enfoque) }));
    const actual = progreso.rangoActual;
    const ascenso = ascensosR.fecha;

    const recorrido: HitoDelRecorrido[] = rangos
      .filter((r) => r.numero <= actual)
      .sort((a, b) => b.numero - a.numero)
      .map((r) => ({
        numero: r.numero,
        nombre: r.nombre,
        // El rango 1 no tiene fila en rango_ascensos: se tiene desde que se crea la cuenta (RF-GAM-17).
        fecha: r.numero === 1 ? "" : fechaDelRecorrido(ascenso(r.numero)),
        lapso: lapsoDeAscenso(r.numero, ascenso(r.numero), ascenso(r.numero - 1)),
      }));

    // Cada fila dice lo que pide completar ese rango (2026-11-22); la del último va vacía.
    const tabla = rangos.map((r) => {
      const estado = estadoDeRango(r.numero, actual);
      const visible = estado === "alcanzado" || estado === "actual" || estado === "siguiente";
      return { numero: r.numero, estado, nombre: visible ? r.nombre : null, requisitos: paraCompletar(rangos, r.numero, actual, ascensosR) };
    });

    return {
      eslabones: eslabonesDeLaTrayectoria(rangos, progreso, ascensosR),
      recorrido,
      tabla,
      fichas: fichasDeLaTrayectoria(rangos, actual, ascensosR, progreso.fichas),
    };
  } catch (error) {
    console.error("Error armando la trayectoria de Mi progreso", error);
    return null;
  }
}

// ---------------------------------------------------------------------------------------------------
// Calendario de la racha (RF-GAM-85, 86).
// ---------------------------------------------------------------------------------------------------

const FORMATO_DE_MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const TITULO_DE_MES = new Intl.DateTimeFormat("es-MX", { month: "long", timeZone: "UTC" });
const FECHA_CORTA = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" });

export function esMesValido(mes: string): boolean {
  return FORMATO_DE_MES.test(mes);
}

/** El mes `desplazamiento` meses después de `mes` (YYYY-MM). */
function otroMes(mes: string, desplazamiento: number): string {
  const [anio, numero] = mes.split("-").map(Number);
  return new Date(Date.UTC(anio, numero - 1 + desplazamiento, 1)).toISOString().slice(0, 7);
}

function tituloDeMes(mes: string): string {
  const nombre = TITULO_DE_MES.format(new Date(`${mes}-01T00:00:00Z`));
  return `${nombre.charAt(0).toLocaleUpperCase("es-MX")}${nombre.slice(1)} ${mes.slice(0, 4)}`;
}

/** Sin `mes`, o con uno fuera de la vida de la cuenta, devuelve el mes en curso o el más cercano. null si falla. */
/**
 * Primer día con aporte de la racha actual: desde el último día con aporte hacia atrás, contando los días con aporte y
 * cruzando los protegidos, que no suman (2026-11-20). null sin racha.
 */
async function inicioDeLaRacha(usuarioId: number | string, racha: number, ultimo: string | null): Promise<string | null> {
  if (racha <= 0 || !ultimo) return null;
  const { rows } = await pool.query<{ dia: string; estado: string }>(
    `SELECT to_char(dia, 'YYYY-MM-DD') AS dia, estado FROM racha_dias
      WHERE usuario_id = $1 AND dia <= $2::date AND estado IN ('confirmado', 'protegido')
      ORDER BY dia DESC LIMIT $3`,
    [usuarioId, ultimo, racha * 4 + 10],
  );
  let contados = 0;
  let esperado = ultimo;
  for (const { dia, estado } of rows) {
    if (dia !== esperado) break;
    if (estado === "confirmado" && ++contados === racha) return dia;
    esperado = sumarDias(dia, -1);
  }
  return null;
}

export async function obtenerCalendarioDeRacha(
  usuarioId: number | string,
  mesPedido?: string,
): Promise<CalendarioDeRachaDelMes | null> {
  try {
    const hoy = hoyEnTepic();
    const mesActual = hoy.slice(0, 7);
    const cuentaR = await pool.query<{ primer_mes: string; racha: number; ultimo: string | null }>(
      `SELECT to_char(creado_en AT TIME ZONE $2, 'YYYY-MM') AS primer_mes, racha_actual AS racha,
              to_char(ultimo_dia_activo, 'YYYY-MM-DD') AS ultimo
        FROM usuario_progreso WHERE usuario_id = $1`,
      [usuarioId, ZONA_DE_CAMPANAS],
    );
    const primerMes = cuentaR.rows[0]?.primer_mes;
    if (!primerMes) return null;
    const diaDeInicio = await inicioDeLaRacha(usuarioId, cuentaR.rows[0].racha, cuentaR.rows[0].ultimo);

    const pedido = mesPedido ?? mesActual;
    const mes = pedido > mesActual ? mesActual : pedido < primerMes ? primerMes : pedido;
    const inicio = `${mes}-01`;
    const fin = `${otroMes(mes, 1)}-01`;

    const [diasR, aportesR, eventosR, inicioR] = await Promise.all([
      pool.query<{ dia: string; estado: string }>(
        `SELECT to_char(dia, 'YYYY-MM-DD') AS dia, estado
          FROM racha_dias WHERE usuario_id = $1 AND dia >= $2::date AND dia < $3::date`,
        [usuarioId, inicio, fin],
      ),
      pool.query<{
        id: number;
        campana: string;
        description: string;
        status: string;
        calificacion: number | null;
        dia: string;
        exp: number | null;
      }>(
        // Neto de EXP del aporte: con un descuento por reporte (2026-11-13) queda en 0 y se muestra su estado.
        `SELECT a.id, c.name AS campana, a.description, a.status, a.calificacion,
                to_char(a.submitted_at AT TIME ZONE $4, 'YYYY-MM-DD') AS dia,
                (SELECT SUM(m.exp)::int FROM exp_movimientos m
                  WHERE m.aporte_id = a.id AND m.usuario_id = $1
                    AND (m.tipo IN ('aporte', 'ajuste_invalidacion')
                      OR (m.tipo = 'ajuste_admin' AND m.clave_idempotencia = 'reporte-descartado:' || a.id::text))) AS exp
          FROM aportes a JOIN campanas c ON c.id = a.campaign_id
          WHERE a.user_id = $1
            AND a.submitted_at >= ($2::date::timestamp AT TIME ZONE $4)
            AND a.submitted_at < ($3::date::timestamp AT TIME ZONE $4)
          ORDER BY a.submitted_at, a.id`,
        [usuarioId, inicio, fin, ZONA_DE_CAMPANAS],
      ),
      pool.query<{ id: string; tipo: string; fecha: string; aporte: string | null }>(
        `SELECT e.id::text AS id, e.tipo,
                to_char(COALESCE(e.dia, (e.creado_en AT TIME ZONE $4)::date), 'YYYY-MM-DD') AS fecha,
                a.description AS aporte
          FROM racha_eventos e
          LEFT JOIN aportes a ON a.id = e.aporte_id
          WHERE e.usuario_id = $1
            AND COALESCE(e.dia, (e.creado_en AT TIME ZONE $4)::date) >= $2::date
            AND COALESCE(e.dia, (e.creado_en AT TIME ZONE $4)::date) < $3::date
          ORDER BY e.creado_en DESC, e.id DESC`,
        [usuarioId, inicio, fin, ZONA_DE_CAMPANAS],
      ),
      // El primero que se envió ese día, sea cual sea el resultado de su revisión (RF-GAM-102).
      pool.query<{ description: string; campana: string }>(
        `SELECT a.description, c.name AS campana
          FROM aportes a JOIN campanas c ON c.id = a.campaign_id
          WHERE a.user_id = $1 AND to_char(a.submitted_at AT TIME ZONE $3, 'YYYY-MM-DD') = $2
          ORDER BY a.submitted_at, a.id
          LIMIT 1`,
        [usuarioId, diaDeInicio, ZONA_DE_CAMPANAS],
      ),
    ]);

    const estados = new Map(diasR.rows.map((d) => [d.dia, d.estado]));
    const aportesPorDia = new Map<string, AporteDelDia[]>();
    for (const a of aportesR.rows) {
      const aporte: AporteDelDia = {
        id: a.id,
        campana: a.campana,
        descripcion: a.description,
        ...(ESTADO_DE_APORTE[a.status] ?? { estado: a.status, tono: "default" as const }),
        calificacion: a.status === "aceptado" ? calificacionDesde(a.calificacion) : null,
        exp: a.exp,
      };
      aportesPorDia.set(a.dia, [...(aportesPorDia.get(a.dia) ?? []), aporte]);
    }

    const diasDelMes = new Date(`${fin}T00:00:00Z`);
    diasDelMes.setUTCDate(0);
    const dias: DiaDelCalendario[] = [];
    for (let numero = 1; numero <= diasDelMes.getUTCDate(); numero++) {
      const dia = `${mes}-${String(numero).padStart(2, "0")}`;
      const guardado = estados.get(dia);
      const estado: DiaDelCalendario["estado"] =
        dia > hoy ? "por_venir" : guardado && ESTADOS_DE_DIA.has(guardado) ? (guardado as EstadoDeDiaDeRacha) : "sin_actividad";
      dias.push({
        dia,
        numero,
        estado,
        hoy: dia === hoy,
        inicioDeRacha: dia === diaDeInicio,
        aportes: aportesPorDia.get(dia) ?? [],
      });
    }

    const eventos: EventoDeRacha[] = eventosR.rows.map((e) => ({
      id: e.id,
      fecha: FECHA_CORTA.format(new Date(`${e.fecha}T00:00:00Z`)),
      texto: TEXTO_DE_EVENTO[e.tipo] ?? e.tipo,
      aporte: e.aporte,
    }));

    return {
      mes,
      titulo: tituloDeMes(mes),
      mesAnterior: mes > primerMes ? otroMes(mes, -1) : null,
      mesSiguiente: mes < mesActual ? otroMes(mes, 1) : null,
      desfase: (new Date(`${inicio}T00:00:00Z`).getUTCDay() + 6) % 7,
      dias,
      eventos,
      inicioDeRacha: diaDeInicio
        ? {
            fecha: FECHA_CORTA.format(new Date(`${diaDeInicio}T00:00:00Z`)),
            descripcion: inicioR.rows[0]?.description ?? null,
            campana: inicioR.rows[0]?.campana ?? null,
          }
        : null,
    };
  } catch (error) {
    console.error("Error armando el calendario de la racha", error);
    return null;
  }
}
