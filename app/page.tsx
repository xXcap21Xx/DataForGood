// Pantalla / (landing pública). Server Component.
// Datos: cifras con SQL directo (lib/db.ts) y conjuntos destacados de lib/open-data.ts.
// Se arma en cada visita y se actualiza en vivo (ActualizacionEnVivo, 2026-10-31; antes revalidate = 300). Las
// consultas van en try/catch: si la BD no responde, las cifras salen en 0 en vez de tumbar la página.
// Diseño del 2026-11-06 (a pedido del usuario, con kaggle.com como referencia de estructura y estilo): portada
// centrada con ilustración propia, secciones con etiqueta en mono y mucho aire y tarjetas.

import Link from "next/link";
import PublicHeader from "@/components/layout/PublicHeader";
import PublicFooter from "@/components/layout/PublicFooter";
import ActualizacionEnVivo from "@/components/layout/ActualizacionEnVivo";
import ButtonLink from "@/components/ui/ButtonLink";
import ContadorAnimado from "@/components/ui/ContadorAnimado";
import ProgressBar from "@/components/ui/ProgressBar";
import { BASE_PATH } from "@/lib/base-path";
import FranjaDeCampo from "@/components/landing/FranjaDeCampo";
import TarjetaDeConjunto from "@/components/landing/TarjetaDeConjunto";
import PalabraRotativa from "@/components/landing/PalabraRotativa";
import CampanasDestacadas, { type CampanaDePortada } from "@/components/landing/CampanasDestacadas";
import TarjetaDeCampanaPublica from "@/components/campanas/TarjetaDeCampanaPublica";
import { buscarCampanasParaExplorar } from "@/lib/campanas/publicas";
import { retraso } from "@/lib/animaciones";
import { pool } from "@/lib/db";
import { activateScheduledCampaigns, calculateCampaignDaysRemaining, finalizeExpiredCampaigns } from "@/lib/campaign-date";
import { porcentajeDeMeta } from "@/lib/campanas/meta";
import { sqlDatosPublicados } from "@/lib/campanas/datos-abiertos";
import TablaDeLideres from "@/components/gamificacion/TablaDeLideres";
import { obtenerTablasPorPeriodo, tablaTieneDatos } from "@/lib/gamificacion/clasificacion";
import { DATA_TYPE_LABELS, buscarConjuntosAbiertos, contarConjuntosPublicados } from "@/lib/open-data";
import type { DataType } from "@/types";
import { camposDelBanner } from "@/lib/campanas/banner-predeterminado";
import { aportesDeLaPortada, type AporteDeLaComunidad } from "@/lib/aportes/comunidad";
import TarjetaDeAporteDeLaComunidad from "@/components/aportes/TarjetaDeAporteDeLaComunidad";

// En vivo (2026-10-31): se arma en cada visita, sin la caché de cinco minutos de antes.
export const dynamic = "force-dynamic";

const nf = new Intl.NumberFormat("es-MX");

const PASOS = [
  {
    numero: "01",
    titulo: "Crea una campaña",
    texto: "Define qué información necesitas, a quién va dirigida y bajo qué reglas de consentimiento.",
  },
  {
    numero: "02",
    titulo: "La comunidad participa",
    texto: "Desde la app, desde el navegador o con un enlace y código QR, sin necesidad de registro.",
  },
  {
    numero: "03",
    titulo: "Recibe y valida los datos",
    texto: "Consulta, aprueba y sigue los resultados en tiempo real desde tu panel.",
  },
];

/** Campañas de "Lo más reciente": una fila de 3 en escritorio (2026-11-13; antes 6, en dos filas). */
const CAMPANAS_RECIENTES = 3;

const PUBLICOS = ["organizaciones", "voluntarios", "investigadores", "comunidades"];

// Solo promesas que el sistema cumple (dominio.md § 5 y § 9).
const GARANTIAS = [
  "Cada aporte lo revisa una persona antes de contar",
  "Los datos abiertos no incluyen quién aportó",
  "La supervisión decide qué se publica",
];

const ANCHO = "mx-auto max-w-[1180px] px-6";
const TITULO_DE_SECCION = "text-[28px] font-semibold leading-tight tracking-tight text-system-900 md:text-[34px]";
const ETIQUETA_DE_SECCION = "mb-3 font-mono text-[13px] text-system-600";

interface CifrasReales {
  campanasActivas: number;
  campanasCreadas: number;
  usuariosRegistrados: number;
  datosRecolectados: number;
  organizaciones: number;
}

const CIFRAS_VACIAS: CifrasReales = {
  campanasActivas: 0,
  campanasCreadas: 0,
  usuariosRegistrados: 0,
  datosRecolectados: 0,
  organizaciones: 0,
};

/**
 * Tracción real de la plataforma: sin "+" ni cifras redondeadas, son conteos
 * exactos de la BD. Igual que contarFilas en metricas.ts, si la BD no responde
 * se muestra en 0 en vez de tumbar la página.
 */
async function obtenerCifras(): Promise<CifrasReales> {
  try {
    // Qué cuenta cada cifra (2026-10-24, decisiones del usuario; antes contaba todas las campañas, todos
    // los aportes, solo personas con cuenta y creadores distintos):
    //   - campañas activas (2026-11-12, a pedido del usuario): solo las de estado `activa`, las que reciben
    //     aportes ahora (sin las pausadas);
    //   - bases de datos disponibles (antes "Campañas publicadas"; nombre del 2026-11-12, a pedido del
    //     usuario): solo las finalizadas cuyos datos publicó su supervisor o el SuperUsuario, igual que
    //     /datos (2026-11-09, decisión del usuario; antes activa, pausada y finalizada);
    //   - usuarios registrados: todas las cuentas con el correo verificado, sin las ya eliminadas (2026-11-09,
    //     a pedido del usuario: "todos", no solo quienes aportaron o crearon una campaña; antes "Participantes",
    //     personas y dispositivos sin cuenta con al menos un aporte aprobado). Las que están en baja todavía
    //     cuentan: siguen registradas hasta que se eliminan;
    //   - datos: solo aportes aprobados, como la meta y los datos abiertos;
    //   - organizaciones: quién organiza las campañas activas y finalizadas (2026-11-09, decisión del usuario;
    //     antes también las pausadas): la organización escrita o, si no hay, el nombre del creador, como
    //     quienOrganiza(), sin distinguir mayúsculas.
    const result = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM campanas WHERE status = 'activa') AS campanas_activas,
        (SELECT COUNT(*)::int FROM campanas WHERE ${sqlDatosPublicados("campanas")}) AS campanas_creadas,
        (SELECT COUNT(*)::int FROM usuarios WHERE email_verificado AND eliminada_en IS NULL) AS usuarios_registrados,
        (SELECT COUNT(*)::int FROM aportes WHERE status = 'aceptado') AS datos_recolectados,
        (SELECT COUNT(DISTINCT lower(COALESCE(NULLIF(trim(organizer), ''), NULLIF(trim(creator_name), ''))))::int
           FROM campanas WHERE status IN ('activa', 'finalizada')) AS organizaciones
    `);
    const row = result.rows[0] ?? {};
    return {
      campanasActivas: Number(row.campanas_activas ?? 0),
      campanasCreadas: Number(row.campanas_creadas ?? 0),
      usuariosRegistrados: Number(row.usuarios_registrados ?? 0),
      datosRecolectados: Number(row.datos_recolectados ?? 0),
      organizaciones: Number(row.organizaciones ?? 0),
    };
  } catch {
    return CIFRAS_VACIAS;
  }
}

const FECHA_CORTA = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" });

/** La lista de participación también alimenta las cinco tarjetas de la franja. */
const ORDEN_DE_LA_VITRINA = "est.participants DESC, est.current_contributions DESC, c.id DESC";

async function campanasDeLaVitrina(orden: string, limite: number): Promise<CampanaDePortada[]> {
  const result = await pool.query(
    `SELECT c.id, c.name, c.tematica, c.banner_path, c.updated_at, c.banner_scale, c.banner_position_x, c.banner_position_y,
            c.goal_contributions, to_char(c.start_date, 'YYYY-MM-DD') AS inicio,
            to_char(c.end_date, 'YYYY-MM-DD') AS cierre, est.approved_contributions,
            (SELECT COALESCE(array_agg(t.tipo ORDER BY t.tipo), '{}') FROM campana_tipos t WHERE t.campana_id = c.id) AS tipos
     FROM campanas c
     JOIN campana_estadisticas est ON est.campana_id = c.id
     WHERE c.status = 'activa'
     ORDER BY ${orden}
     LIMIT $1`,
    [limite]
  );
  return result.rows.map((row) => ({
    id: String(row.id),
    name: String(row.name ?? ""),
    tematica: String(row.tematica ?? ""),
    // Siempre con imagen: la suya o la de su temática (2026-11-21).
    ...camposDelBanner(row),
    tipos: (row.tipos as DataType[]).map((tipo) => DATA_TYPE_LABELS[tipo] ?? tipo),
    startDate: row.inicio ? String(row.inicio) : null,
    daysRemaining: calculateCampaignDaysRemaining(row.cierre),
    pct: porcentajeDeMeta(Number(row.approved_contributions ?? 0), Number(row.goal_contributions ?? 0)),
    cierre: row.cierre ? FECHA_CORTA.format(new Date(`${row.cierre}T00:00:00Z`)) : null,
  }));
}

/** Campañas destacadas; vacío si no hay campañas activas o la BD no responde. */
async function obtenerVitrina(): Promise<CampanaDePortada[]> {
  try {
    // Una programada cuya hora de inicio ya llegó entra sin esperar a la tarea de cada minuto.
    await activateScheduledCampaigns();
    await finalizeExpiredCampaigns();
    return await campanasDeLaVitrina(ORDEN_DE_LA_VITRINA, 5);
  } catch {
    return [];
  }
}

/**
 * Últimos aportes YA APROBADOS de campañas visibles públicamente, completos (con su archivo) desde el
 * 2026-11-22 (lib/aportes/comunidad.ts, que también abre su archivo sin sesión). "Ver más" lleva a /comunidad. Nunca incluye quién
 * aportó (dominio.md § 9). Deliberadamente sin aportes "pendiente": nada sin revisar en la página pública.
 */
async function obtenerAportesRecientes(): Promise<AporteDeLaComunidad[]> {
  try {
    return await aportesDeLaPortada();
  } catch {
    return [];
  }
}

/** Encabezado de sección: etiqueta en mono, título, texto y un enlace a la derecha. */
function EncabezadoDeSeccion({
  id,
  etiqueta,
  titulo,
  texto,
  enlace,
}: {
  id: string;
  etiqueta?: string;
  titulo: string;
  texto: string;
  enlace?: { href: string; texto: string };
}) {
  return (
    <div className="landing-revelar mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        {etiqueta && <p className={ETIQUETA_DE_SECCION}>{etiqueta}</p>}
        <h2 id={id} className={TITULO_DE_SECCION}>
          {titulo}
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-system-600">{texto}</p>
      </div>
      {enlace && (
        <ButtonLink href={enlace.href} variant="secondary" size="sm">
          {enlace.texto} →
        </ButtonLink>
      )}
    </div>
  );
}

export default async function LandingPage() {
  const [{ conjuntos: destacados }, totalConjuntos, aportesRecientes, cifras, vitrina, recientes] = await Promise.all([
    buscarConjuntosAbiertos({ orden: "cobertura" }),
    contarConjuntosPublicados(),
    obtenerAportesRecientes(),
    obtenerCifras(),
    obtenerVitrina(),
    // "Lo más reciente" (2026-11-12): las mismas campañas y tarjetas que /explorar, de la más nueva a la más vieja.
    buscarCampanasParaExplorar({ orden: "recientes", limite: CAMPANAS_RECIENTES }),
  ]);
  // Tabla de líderes (datos reales de la BD). Sin datos (BD vacía o recién construida), la sección no se pinta.
  // Con datos desde siempre se pinta la sección; los periodos cortos pueden venir vacíos (lo dice la tabla).
  const tablas = await obtenerTablasPorPeriodo();
  const tablaDeLideres = tablaTieneDatos(tablas.siempre) ? tablas : null;
  const campanasDestacadas = vitrina;

  return (
    <div className="min-h-screen bg-white">
      <PublicHeader enInicio variante="portada" />

      {/* Todo el contenido va en <main> (antes las secciones de abajo quedaban fuera de toda región). */}
      <main id="contenido">
        <section className="pt-14 text-center md:pt-20">
          <div className="mx-auto max-w-3xl px-6">
            <p className="landing-entrada mb-4 font-mono text-[13px] text-system-600">
              <PalabraRotativa inicio="DataForGood es para" palabras={PUBLICOS} />
            </p>
            <h1
              style={retraso(90)}
              className="landing-entrada text-[36px] font-semibold leading-[1.1] tracking-tight text-system-900 md:text-[48px]"
            >
              Cada dato cuenta, cuando lo cuenta la comunidad
            </h1>
            <p style={retraso(180)} className="landing-entrada mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-system-600 md:text-[19px]">
              <span className="marca-animada">DataForGood</span> conecta a quienes quieren ayudar con quienes están en el lugar de los hechos.
              Crea una campaña y deja que tu comunidad la alimente con fotos, videos, audios, documentos o testimonios para causas
              sociales, ambientales y comunitarias.
            </p>
            <div style={retraso(270)} className="landing-entrada mt-8 flex flex-wrap justify-center gap-2.5">
              <ButtonLink href="/registro" variant="primary">
                Crear una campaña
              </ButtonLink>
              <ButtonLink href="/explorar" variant="secondary">
                Explorar campañas
              </ButtonLink>
            </div>
          </div>

          <FranjaDeCampo style={retraso(360)} className="landing-entrada mt-12 min-h-[260px] md:min-h-[300px]">
            {campanasDestacadas.length > 0 && (
              <section aria-labelledby="campanas-mas-participacion" className={`${ANCHO} relative py-6 text-left md:py-8`}>
                <h2 id="campanas-mas-participacion" className="text-xl font-semibold tracking-tight text-system-900 md:text-2xl">
                  Campañas con más participación
                </h2>
                <ol className="-mx-2 mt-2 flex snap-x snap-proximity gap-3 overflow-x-auto p-2 lg:grid lg:grid-cols-5 lg:overflow-visible">
                  {campanasDestacadas.map((c) => (
                    <li key={c.id} className="w-[78%] max-w-64 shrink-0 snap-center sm:w-56 lg:w-auto lg:min-w-0">
                      <Link href={`/campanas/${c.id}`} className="landing-tarjeta flex h-full flex-col rounded-[18px] bg-white p-3 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
                        <div className="h-24 overflow-hidden rounded-lg bg-system-100">
                          {/* eslint-disable-next-line @next/next/no-img-element -- el banner conserva el encuadre elegido para la campaña. */}
                          <img
                            src={`${BASE_PATH}/api/campanas/${c.id}/banner?v=${encodeURIComponent(c.bannerVersion ?? "")}`}
                            alt=""
                            className="h-full w-full object-cover"
                            style={{ objectPosition: `${c.bannerPositionX}% ${c.bannerPositionY}%`, transform: `scale(${c.bannerScale})` }}
                          />
                        </div>
                        <h3 className="mt-3 line-clamp-2 break-words text-[15px] font-semibold leading-snug text-system-900">{c.name}</h3>
                        <p className="mt-1 text-[12px] text-system-600">{c.cierre ? `Cierra el ${c.cierre}` : "Sin fecha de cierre"}</p>
                        <div className="mt-auto pt-3">
                          <p className="mb-1 text-[12px] text-system-600">Meta de aportes</p>
                          <ProgressBar pct={c.pct} tone="ok" conPorcentaje />
                        </div>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </FranjaDeCampo>
        </section>

        <section aria-label="La plataforma en cifras" className={`${ANCHO} py-12`}>
          <p className="mb-6 text-center font-mono text-[13px] text-system-600">DataForGood, en cifras reales</p>
          {/* 5 cifras: en 2 columnas la última ocupa la fila entera para quedar centrada. */}
          <div className="grid grid-cols-2 gap-6 text-center sm:grid-cols-5 max-sm:[&>*:last-child]:col-span-2">
            {[
              { valor: cifras.organizaciones, etiqueta: "Organizaciones" },
              { valor: cifras.usuariosRegistrados, etiqueta: "Usuarios registrados" },
              { valor: cifras.campanasActivas, etiqueta: "Campañas activas" },
              { valor: cifras.datosRecolectados, etiqueta: "Aportes aprobados" },
              { valor: cifras.campanasCreadas, etiqueta: "Bases de datos disponibles" },
            ].map((k) => (
              <div key={k.etiqueta}>
                <ContadorAnimado valor={k.valor} className="block text-[30px] font-semibold tracking-tight text-system-900" />
                <p className="mt-1 text-[13px] text-system-600">{k.etiqueta}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Lo más reciente: las campañas activas más nuevas de todas las temáticas. */}
        {recientes.length > 0 && (
          <section aria-labelledby="campanas-recientes" className={`${ANCHO} py-12 md:py-20`}>
            <EncabezadoDeSeccion
              id="campanas-recientes"
              etiqueta="Lo más reciente"
              titulo="Campañas más recientes"
              texto="Las últimas campañas que empezaron a recibir aportes, de todas las temáticas."
              enlace={{ href: "/explorar", texto: "Ver todas" }}
            />
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recientes.map((c, i) => (
                // flex: cada tarjeta ocupa todo el alto de su fila.
                <li key={c.id} className="flex min-w-0 *:w-full">
                  <TarjetaDeCampanaPublica campana={c} indice={i} nivel="h3" compacta />
                </li>
              ))}
            </ul>
          </section>
        )}

        {vitrina.length > 0 && (
          <section aria-labelledby="campanas-destacadas" className={`${ANCHO} py-12 md:py-20`}>
            <EncabezadoDeSeccion
              id="campanas-destacadas"
              etiqueta="Campañas destacadas"
              titulo="Súmate a lo que está pasando"
              texto="Campañas activas que reciben aportes ahora mismo."
              enlace={{ href: "/explorar", texto: "Ver todas" }}
            />
            <div className="landing-revelar">
              <CampanasDestacadas campanas={vitrina} />
            </div>
          </section>
        )}

        {destacados.length > 0 && (
          <section aria-labelledby="datos-abiertos" className={`${ANCHO} py-12 md:py-20`}>
            <EncabezadoDeSeccion
              id="datos-abiertos"
              etiqueta="Datos abiertos"
              titulo="Datos de campañas, abiertos para todos"
              texto={`Cuando una campaña termina y la supervisión lo aprueba, la información que reunió se publica como un conjunto de datos que cualquiera puede consultar y descargar. ${nf.format(totalConjuntos)} ${totalConjuntos === 1 ? "conjunto disponible" : "conjuntos disponibles"}.`}
              enlace={{ href: "/datos", texto: "Explorar el catálogo" }}
            />
            <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {destacados.slice(0, 4).map((c, i) => (
                <li key={c.id} className="landing-revelar">
                  <TarjetaDeConjunto conjunto={c} indice={i} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {aportesRecientes.length > 0 && (
          <section aria-labelledby="aportes-recientes" className={`${ANCHO} pb-14 md:pb-24`}>
            <EncabezadoDeSeccion
              id="aportes-recientes"
              etiqueta="Desde el campo"
              titulo="Lo último que aportó la comunidad"
              texto="Aportes ya aprobados, sin datos de quién los envió."
            />
            {/* 8 aportes en dos filas de 4 en escritorio (2026-11-22, a pedido del usuario), con el aporte completo arriba. */}
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {aportesRecientes.map((post) => (
                <TarjetaDeAporteDeLaComunidad key={post.id} aporte={post} className="landing-revelar landing-tarjeta" />
              ))}
            </ul>
            {/* Los 50 aportes más recientes de la comunidad, en vivo (/comunidad; 50 fijos desde el 2026-11-23, fa42cc4). */}
            <div className="landing-revelar mt-8 flex justify-center">
              <ButtonLink href="/comunidad" variant="secondary" size="sm">
                Ver más →
              </ButtonLink>
            </div>
          </section>
        )}

        {tablaDeLideres && (
          <section aria-labelledby="tabla-de-lideres" className="bg-system-100">
            <div className={`${ANCHO} py-14 md:py-20`}>
              <EncabezadoDeSeccion
                id="tabla-de-lideres"
                titulo="Quienes más aportan a la comunidad"
                texto="Solo cuentan los aportes aprobados. Mira quién más aportó hoy, este mes, este año o desde siempre."
                enlace={{ href: "/progreso/leaderboard", texto: "Ver tabla completa" }}
              />
              <div className="landing-revelar">
                <TablaDeLideres tablas={tablaDeLideres} />
              </div>
            </div>
          </section>
        )}

        <section id="como-funciona" aria-labelledby="titulo-como-funciona" className={`${ANCHO} py-14 md:py-24`}>
          <div className="landing-revelar mx-auto max-w-2xl text-center">
            <h2 id="titulo-como-funciona" className={TITULO_DE_SECCION}>
              Tres pasos, de la idea al dato
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-system-600">
              Tú defines qué necesitas, la comunidad lo recolecta y tú decides qué sirve.
            </p>
            <ButtonLink href="/registro" variant="secondary" size="sm" className="mt-6">
              Crear una campaña →
            </ButtonLink>
          </div>
          <ol className="mx-auto mt-12 grid max-w-4xl grid-cols-1 gap-4 md:grid-cols-3">
            {PASOS.map((p, i) => (
              <li
                key={p.numero}
                className={`landing-revelar rounded-[18px] border-2 border-system-900 bg-white p-5 ${i === 1 ? "md:mt-8" : i === 2 ? "md:mt-16" : ""}`}
              >
                <p className="mb-6 font-mono text-[13px] text-system-600" aria-hidden="true">
                  {p.numero}
                </p>
                <h3 className="mb-1.5 text-[16px] font-semibold text-system-900">{p.titulo}</h3>
                <p className="text-[13.5px] leading-relaxed text-system-600">{p.texto}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="sobre-dataforgood" className="border-t border-system-200">
          <div className={`${ANCHO} grid grid-cols-1 gap-10 py-14 md:grid-cols-2 md:py-20`}>
            <div className="landing-revelar">
              <p className={ETIQUETA_DE_SECCION}>Acerca de DataForGood</p>
              <h2 id="sobre-dataforgood" className={TITULO_DE_SECCION}>
                ¿Tienes un proyecto con impacto social?
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-system-600">
                Publica tu primera campaña y empieza a recolectar datos en minutos.
              </p>
              <ButtonLink href="/registro" variant="primary" className="mt-6">
                Comenzar ahora
              </ButtonLink>
            </div>
            <ul className="landing-revelar flex flex-col justify-center gap-3">
              {GARANTIAS.map((g) => (
                <li key={g} className="flex items-start gap-2.5 text-[15px] text-system-900">
                  <span aria-hidden="true" className="font-bold text-success-700">
                    ✓
                  </span>
                  {g}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <ActualizacionEnVivo />
      <PublicFooter />
    </div>
  );
}
