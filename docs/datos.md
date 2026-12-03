# Datos: PostgreSQL y MinIO

## Contenido
1. Conexión y esquema
2. Tablas
3. Ciclo de vida de una campaña
4. Ciclo de vida de un aporte
5. Archivos en MinIO
6. Convenciones y trampas

---

## 1. Conexión y esquema

- **Conexión:** `lib/db.ts` exporta `pool` (un `pg.Pool`). Lee `DATABASE_URL` (o `POSTGRES_URL`). Se crea en el primer uso, no al importar, porque `next build` importa el archivo sin variables de entorno.
- **Consultas:** SQL a mano y siempre parametrizado:
  ```ts
  const { rows } = await pool.query("SELECT * FROM campanas WHERE id = $1", [id]);
  ```
- **No hay ORM ni migraciones.** El esquema completo vive en **`lib/db-schema.ts`**: una función `ensureXTable()` por tabla, con `CREATE TABLE IF NOT EXISTS` y `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`. `ensureCoreSchema()` las llama todas en orden.
- **Cuándo corre:** una vez al arrancar el servidor (`instrumentation.ts` → `instrumentation-node.ts`). Si Postgres no responde, reintenta 30 veces cada 2 s y luego termina el proceso para que Docker lo reinicie. **No llames a `ensure*()` desde rutas ni acciones.**
- **`sql/*.sql` son scripts viejos** que ya no coinciden con el esquema. No los uses.
- **Diagrama:** `database-schema.mmd` (Mermaid) en la raíz.

### Cambiar el esquema

1. **Columna nueva:** agrégala dentro del `CREATE TABLE` (para bases nuevas) **y** como `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` (para bases existentes).
2. **Tabla nueva:** crea su `ensureXTable()` y llámala desde `ensureCoreSchema()` después de las tablas a las que referencia.
3. **Restricciones o cambios que no son idempotentes:** envuélvelos en un bloque `DO $$ ... IF NOT EXISTS (...) $$` (hay un ejemplo en `campana_supervisores`).
4. **Renombrar o borrar columnas** no tiene camino seguro: coméntalo con el equipo.

## 2. Tablas

| Tabla | Para qué | Columnas clave |
| --- | --- | --- |
| `usuarios` | Cuenta y perfil | `nombre`, `apellidos`, `email`, `organizacion` (2026-10-26, opcional en el perfil; requerida para crear campañas desde el 2026-11-02), `password_hash`, `state`, `city`, `specialty`, `intereses` (JSONB, nombres de temáticas), `intereses_texto` (lo que escribió sobre sus gustos), `xp_total`, `level`, `streak_days`, `email_verificado`, `failed_login_attempts`, `locked_until`, `google_id` (los códigos por correo están en `codigos_usuario` desde el 2026-10-30), baja voluntaria (`baja_solicitada_en`, `baja_efectiva_en`, `baja_destino_aportes`, `eliminada_en`: la fila se vacía, nunca se borra) · `avatar` (ícono del perfil: NULL = iniciales; `masculino`, `femenino`, `otro` o `foto`) y `avatar_foto` (clave en MinIO de la foto propia, `perfiles/<id>/<uuid>.jpg`), desde el 2026-10-13 · `enfoque` (2026-11-26, Andrey: clave de `enfoques`; NULL = aún no elige; mientras el enfoque esté retirado, desde el 2026-11-28, ya no sale la ventana para elegirlo). Las Preferencias de `/cuenta` están en `usuario_preferencias` y los roles en `usuario_roles` desde el 2026-10-30 |
| `usuario_roles` | Roles de cada persona (2026-10-30; antes `usuarios.role`, JSONB). `lib/usuarios/tabla-roles.ts`: `columnaDeRoles()` los devuelve como `role` (`["usuario","supervisor"]`) | Llave (`usuario_id`, `rol`): `rol` (`usuario`, `creador`, `aportador`, `supervisor`, `revisor`, `admin`), `asignado_en`. "usuario", "creador" y "aportador" los pone un trigger al crear la cuenta (los dos últimos desde el 2026-11-22; las cuentas de antes los recibieron una sola vez al ampliar la regla CHECK). El SuperUsuario quita o devuelve `creador` y `aportador` |
| `usuario_preferencias` | Preferencias de `/cuenta` (2026-10-30; antes columnas de `usuarios`). Una fila por usuario: la crea un trigger al insertar en `usuarios` | `usuario_id` (llave), `avisos_campanas_nuevas`, `avisos_aportes`, `resumen_mensual`, `notificaciones_activas` (encendidas por defecto), `recordatorio_semanal` (apagado), `ultimo_recordatorio` y `ultimo_resumen` (último envío de `lib/notificaciones/periodicas.ts`); de la gamificación, `avisos_gamificacion` y `oculto_en_lideres` (desde el 2026-11-26 lo cambia "Aparecer en la clasificación": oculta a la persona de las tablas de líderes y de la landing) |
| `codigos_usuario` | Códigos de 6 dígitos por correo (2026-10-30; antes, columnas `verification_*` y `recuperacion_*` de `usuarios`) | Llave (`usuario_id`, `proposito`): `verificacion` (`lib/verification.ts`) o `contrasena` (`lib/usuarios/recuperacion.ts`). `codigo_hash` (sha256), `vence_en`, `intentos`, `enviado_en` (espera entre correos). Solo en `verificacion` (2026-11-20): `ficha_hash` (sha256 de la ficha de la cookie `verificacion_pendiente`, índice único parcial) y `ficha_creada_en` (vale 24 h), y `envios_en_hora` / `envios_desde` (5 códigos por hora). La fila se borra al usarse el código, y en la baja de la cuenta |
| `verificaciones_senuelo` | Registro con un correo que ya tiene cuenta (2026-11-20) | `ficha_hash` (sha256 de la cookie `verificacion_pendiente`), `email`, `vence_en`, `intentos`, `enviado_en`, `envios_en_hora`, `envios_desde`, `creada_en`. No se liga a la cuenta: con esa ficha `/verificar` se ve igual y ningún código sirve. Se borran a las 24 h (al crear otra) |
| `tematicas` | Catálogo de temáticas (intereses y temática de campaña) | `nombre`, `clave` (única, sin acentos ni mayúsculas), `origen` (`base`, `usuario` o `panel`: creada por el SuperUsuario, 2026-10-26), `creada_por`, `oculta`, `aprobada`. Se siembra con las 23 de `lib/intereses.ts` al arrancar |
| `etiquetas` | Subtemáticas de una temática (2026-10-27) | `tematica_id`, `nombre`, `clave` (única en la temática), `origen` (`panel`/`usuario`), `creada_por`, `aprobada`, `oculta` |
| `campana_etiquetas` | Etiquetas de cada campaña (hasta 5) | `campana_id`, `etiqueta_id` (llave compuesta) |
| `usuario_etiquetas` | Subtemáticas que la persona marcó en sus intereses | `usuario_id`, `etiqueta_id` (llave compuesta) |
| `especialidades` | Catálogo de especialidades del perfil (2026-10-26) | `nombre`, `clave` (única, sin acentos ni mayúsculas), `origen` (`base`, `usuario` o `panel`), `creada_por`. Se siembra al arrancar con `ESPECIALIDADES` de `lib/perfil-opciones.ts` y con las que ya estaban en `usuarios.specialty` y pasan la validación. `usuarios.specialty` guarda el nombre |
| `especialidad_tematicas` (2026-11-28) | Grupo de temáticas de cada especialidad: decide qué campañas en revisión ve y dictamina un supervisor con esa especialidad (`lib/supervision/alcance-tematico.ts`). Lo arma el SuperUsuario en Usuarios › Especialidades | `especialidad_id` (→ `especialidades`, CASCADE), `tematica_id` (→ `tematicas`, CASCADE), `created_at`; llave primaria de los dos |
| `organizaciones` | Catálogo de organizaciones del perfil (2026-10-26) | `nombre`, `clave` (única), `origen` (`usuario` o `panel`; no hay base), `creada_por`. La primera vez (tabla vacía) se siembra con las `campanas.organizer` que pasan la validación. `usuarios.organizacion` guarda el nombre (una, opcional) |
| `medallas` | Catálogo de medallas de la gamificación (2026-10-13; lógica pendiente) | `nombre` (único), `descripcion`, imagen en MinIO (`file_type`, `file_path`, `file_original_name`, `file_mime_type`, `file_size_bytes`), `criterio` (JSONB: regla para ganarla, la define la gamificación), `activa` |
| `medallas_usuario` | Medallas ganadas (2026-10-13) | `usuario_id` + `medalla_id` (llave primaria: una vez por persona), `fecha_obtencion`. Una medalla con ganadores no se borra: se desactiva |
| `enfoques` | Catálogo de enfoques de la gamificación (2026-11-26, Andrey): DataTracker, DataCollector y DataExplorer. Se copia de `lib/datos/enfoques.json` en cada arranque (`ensureEnfoquesTables()`); uno que sale del JSON se desactiva | `clave` (llave: `tracker`, `collector`, `explorer`), `nombre`, `subtitulo`, `descripcion`, `orden`, `activo` |
| `enfoque_cambios` | Cada vez que alguien elige o cambia su enfoque (2026-11-26, Andrey). La última fila fija la espera de 7 días; los periodos dicen con qué enfoque se envió cada aporte (logros de enfoque). La baja definitiva la borra | `usuario_id` (CASCADE), `enfoque`, `anterior`, `elegido_en` (TIMESTAMPTZ); índice `(usuario_id, elegido_en DESC)` |
| `usuario_avatar` | Avatar de gamificación de cada persona (2026-11-29, Andrey): apariencia y lo que lleva puesto. Sin fila = apariencia por defecto. Solo la persona lo ve | `usuario_id` (PK, CASCADE), `cuerpo` (`hombre`/`mujer`), `piel` (1-3), `peinado`, `cabeza_id`, `cuello_id`, `espalda_id`, `mano_id`, `compania_id` (→ `objetos`, SET NULL), `mano_pose` (`colgado`/`mano`). Los objetos del avatar están en `objetos` (`origen` `rango`/`sorpresa`, copiados de `lib/datos/objetos-avatar.json`) y `usuario_objetos` (una copia por persona desde el 2026-11-29) |
| `sessions` | Sesiones de usuario | `token_hash` (sha256 del token de la cookie), `usuario_id`, `expires_at` |
| `root_sessions` | Sesiones del SuperUsuario | `token_hash`, `expires_at` (sin usuario) |
| `campanas` | Campañas | `creator_id`, `name`, `description`, `proposito` + `proposito_otro` (¿para qué se usarán los datos?, 2026-10-27, `lib/campanas/proposito.ts`), `tag` (temática), `goal_contributions`, `quota_per_user` (el reparto por tipo es solo una sugerencia, `lib/campanas/reparto-sugerido.ts`; `cuota_por_tipo` se borró el 2026-10-30), `status`, `start_date`/`start_time`, `end_date`/`end_time`, ubicación (`location_state` obligatorio fuera de borrador; `location_city` opcional: vacío = todo el estado; `location_colonia` solo con municipio; `todo_el_pais` = para toda la República, con los tres vacíos, 2026-10-21). Los checklists están en `campana_checklists` (2026-10-30). Los tipos de dato, el límite por tipo y los formatos de "Archivo" están en `campana_tipos`, y "tiene revisor" se calcula de `campana_revisores` (2026-10-30; al leer, `columnasCalculadas()` de `lib/campanas/tipos-de-campana.ts` los devuelve como `data_types`, `limite_por_tipo`, `enviados_por_tipo`, `formatos_de_documento` y `has_reviewer_assigned`), `supervisor_id`, `supervisado_por_root`, `pausa_por` + `pausa_motivo` + `pausada_en` (quién la pausó, `creador` o `supervision`, y por qué; 2026-10-15), `permite_anonimos` (apagado por defecto en las campañas nuevas desde el 2026-11-13) y `porcentaje_anonimos` (qué porcentaje de la meta acepta como aportes sin cuenta: entero de 1 a 100; NULL = el 10%; 2026-11-24, `lib/campanas/tope-anonimos.ts`; reemplaza a `limite_anonimos`, un número de aportes del 2026-11-13, que se pasó a porcentaje y se borró al arrancar). Los contadores están en `campana_estadisticas` y los incentivos de campaña especial en `campana_especial` (2026-10-30; `columnasCalculadas()` los devuelve con los nombres de antes); `en_revision_desde` (2026-11-13): la última vez que entró a `en_revision`, la pone el trigger `dfg_marcar_envio_a_revision` (para el dashboard de `/supervision`) |
| `campana_estadisticas` | Contadores de cada campaña (2026-10-30; antes en `campanas`). Una fila por campaña: la crea un trigger al insertar en `campanas` | `campana_id` (llave), `current_contributions`, `approved_contributions`, `pending_contributions`, `rejected_contributions`, `participants` (los recalcula `recalcularContadores` desde `aportes`), `downloads_count` (descargas del ZIP de datos abiertos), `ultimo_hito_avisado` (25/50/75/100 % ya avisado, `lib/notificaciones/socializacion.ts`) |
| `campana_especial` | Campaña especial (2026-10-14; tabla propia desde el 2026-10-30, `lib/campanas/especial.ts`). 0 o 1 fila por campaña: si existe, la campaña es especial | `campana_id` (llave), `inicio`, `fin` (días de Tepic), `multiplicador` (1 a 3), `insignia` (opcional) |
| `campana_supervisores` | Historial de dictámenes | `campana_id`, `supervisor_id` (NULL si fue el SuperUsuario), `por_superusuario`, `accion` (`aceptada`, `rechazada`, `reasignada`; `reportada` solo en el historial), `motivo`, `en_revision_desde` (2026-11-13: copia de la hora en que la campaña entró a revisión, la pone un trigger al registrar el dictamen; NULL en los de antes) |
| `rechazo_campanas_similares` | Campañas a las que se parece una rechazada por "Ya existe una campaña similar" (2026-11-11; `lib/supervision/decision.ts`). Las ve el creador en el rechazo (`rechazo.similares` de `GET /api/campanas?mine=true`) | `dictamen_id` (→ `campana_supervisores`), `campana_id` (la parecida; si se borra, sale de la lista), `orden` |
| `campana_datos_abiertos` | Decisión de datos abiertos de una campaña terminada (2026-11-04) | `campana_id`, `estado` (`pendiente`, `publicada`, `no_publicada`), `motivo`, `decidido_por`, `por_superusuario`, `decidido_en` |
| `campana_tipos` | Tipos de dato que pide cada campaña (2026-10-30; antes JSONB en `campanas`) | Llave (`campana_id`, `tipo`): `orden` (el del formulario), `limite` (total de aportes de ese tipo; NULL = sin límite), `cuota_por_persona` (máximo por persona de ese tipo, 2026-10-31; NULL = sin máximo), `enviados` (no rechazados; lo recalcula `recalcularContadores`), `formatos` (solo en `documento`: formatos de "Archivo", `[]` = todos). Lógica en `lib/campanas/tipos-de-campana.ts` |
| `campana_revisores` | Revisores por campaña | `campana_id`, `usuario_id`, `estado` (`invitado`, `aceptado`, `rechazado`) |
| `campana_baneados` | Participantes baneados de una campaña | `campana_id`, `usuario_id`, `motivo`, `baneado_por` |
| `dispositivos_bloqueados` | Bloqueos de personas sin cuenta | `anonimo_id`, `campana_id` (NULL = global), `motivo`, `bloqueado_por`, `aporte_id`, `hasta`, `activo`, `restaurado_en` |
| `campana_enlaces` | Enlaces públicos `/c/[token]` (historial: una fila por token) | `campana_id`, `token` (único), `creado_por`, `creado_en`, `expira_en` (24 h), `revocado_en` (al regenerar), `visitas`. Vigente = sin revocar y sin vencer. Reemplaza a `campanas.share_token`, que ya no se usa |
| `campanas_guardadas` | Favoritos | `usuario_id`, `campana_id` |
| `campana_inscripciones` | Inscripción para aportar: aceptó los acuerdos de confirmación y de uso (2026-10-15) | `campana_id`, `usuario_id`, `aceptada_en` |
| `push_suscripciones` | Navegadores o teléfonos con los avisos push activos (`lib/notificaciones/push.ts`). Se borran solas si el servicio de push responde 404/410, al cerrar sesión y en la baja definitiva | `usuario_id`, `endpoint` (único), `p256dh`, `auth`, `user_agent`, `ultimo_envio_en` |
| `usuario_zona_detectada`, `usuario_avisos_de_zona` | Zona detectada por GPS (2026-10-31) | Estado y municipio de la última ubicación (sin coordenadas) y cuándo se avisó de cada zona (una vez cada 24 h). Se borran al dejar de usar la ubicación y con la baja |
| `notificaciones` | Avisos para el usuario. Se crean con `notificar()` (`lib/notificaciones/notificaciones.ts`); los 16 tipos están en `TipoDeNotificacion` (`lib/notificaciones/tipos.ts`). Índice `(usuario_id, created_at DESC)` | `usuario_id`, `tipo` (p. ej. `invitacion_revisor`, `aporte_rechazado`), `titulo`, `mensaje`, `campana_id`, `metadata` (JSONB; `metadata.enlace` es la ruta a la que lleva), `leida_en` |
| `aportes` | Aportes | `campaign_id`, `user_id` (NULL = anónimo), `participant_name`/`participant_email`, `description`, `file_type` (tipo de dato del aporte), `archivo_id` (su archivo en `archivos`, 2026-10-30; NULL = solo texto), `status`, `rejection_reason`, `first_pass_by`/`first_pass_by_user_id` (revisor), `enlace_id` (enlace público por el que llegó, o NULL), `anonimo_id` (aporte sin cuenta: sha256 de la cookie del dispositivo, para su cuota; NULL si tiene cuenta), `inapropiado`/`inapropiado_por`/`inapropiado_en`, `consentimiento_en` (cuándo aceptó los avisos de uso y contenido; NULL antes del 2026-10-13), `submitted_at`, `reviewed_at`. Un aporte anónimo tiene `user_id` NULL, `participant_name` "Anónimo" y ni correo ni nombre original del archivo. Al leer, `columnasDeArchivo()` (`lib/aportes/tabla-archivos.ts`) devuelve `file_path`, `file_original_name`, `file_mime_type`, `file_size_bytes` y `archivo_borrado_en` como antes |
| `archivos` | Archivos subidos a MinIO (2026-10-30; antes columnas `file_*` y `archivo_borrado_en` de `aportes`). Hoy solo de aportes: las medallas siguen con sus columnas `file_*` | `ruta` (clave en MinIO), `nombre_original` (los aportes no lo guardan), `mime`, `tamano_bytes`, `borrado_en` (se borró de MinIO; la fila se conserva), `creado_en`. Un trigger borra la fila al borrarse su aporte |
| `sanciones` | Sanciones de cuenta | `usuario_id`, `tipo` (`STRIKE` = aviso; `SUSPENSION_TEMPORAL` y `BANEO_DE_CAMPANA` = lo que bloquea), `detalle`, `dias`, `activa`, `aplicada_en`, `aplicada_por` (`Automático` = la consecuencia de un aviso), `restaurada_en`, `anulada_en` (anulada por una apelación aceptada, 2026-11-22) |
| `tickets` | Tickets de supervisión (2026-11-24): acciones importantes de un supervisor que esperan al SuperUsuario | `tipo` (`sancion` \| `datos_abiertos`), `estado` (`pendiente` \| `aprobado` \| `rechazado`), `supervisor_id`, `usuario_id`, `campana_id`, `datos` (lo pedido), `respuesta`, `resultado`, `creado_en`, `resuelto_en`; `reportes.ticket_id` liga los reportes que esperan |
| `apelaciones` | Apelaciones de sanciones y de baneos en una campaña (2026-11-22) | `usuario_id`, `tipo`, `sancion_id`, `baneo_id`, `campana_id`, `decision` (copia de lo apelado), `motivo`, `estado`, `respuesta`, `creada_en`, `resuelta_en` |
| `reportes` | Reportes a la plataforma (bandejas `/supervisar/reportes` y `/supervision/reportes`): de una campaña (contra su creador) o de un aporte (contra quien lo envió). Índices únicos parciales: uno por persona y campaña, uno por persona y aporte, y uno por aporte con `origen = 'supervision'` ("Reportar a supervisión"; hasta el 2026-10-30 eran `aportes.reporte_*`) | `tipo` (`campana`, `aporte`), `campana_id`, `aporte_id` (NULL si es de campaña o si el aporte se borró), `reportado_id`, `reportado_por`, `motivo` y/o `descripcion`, `estado` (`pendiente`, `descartado`, `sancionado`), `nota_de_resolucion`, `sancion_id`, `resuelto_en`. Desde el 2026-10-16, `por_superusuario` y `origen` (`usuario`, `rechazo` o, desde el 2026-10-30, `supervision`) |
| `lista_negra_correos` | Correos de cuentas baneadas (al 4.º aviso o con baneo inmediato): no pueden registrarse ni entrar con Google como cuenta nueva. Restaurar el baneo saca el correo | `email` (PK, minúsculas), `usuario_id`, `sancion_id`, `motivo`, `creado_en` |
| `audit_log` | Bitácora de acciones sensibles (solo inserción) | `actor_tipo`, `actor_id`, `accion`, `objetivo_tipo`, `objetivo_id`, `detalle` (JSONB), `ip`, `created_at` |

Nombres mezclados: hay tablas y columnas en español (`campanas`, `motivo`) y en inglés (`status`, `campaign_id`). Al tocar una tabla, sigue lo que ya usa.

Los checklists de una campaña están en tablas desde el 2026-10-30 (`lib/campanas/tabla-checklists.ts`):

| Tabla | Qué guarda | Columnas clave |
| --- | --- | --- |
| `campana_checklists` | Un checklist de la campaña (antes JSONB `campanas.checklist_secciones`) | `campana_id`, `titulo`, `tipo` (tipo de dato; NULL = vale para todos), `orden`, `retirado_en` (se quitó pero hay aportes que lo marcaron). Único por campaña, tipo y título sin mayúsculas. `columnaDeChecklists()` lo devuelve como `checklist_secciones` |
| `checklist_opciones` | Opciones de cada checklist | `checklist_id`, `texto`, `orden`, `retirada_en` (igual que arriba). Una opción sin respuestas que se quita se borra |
| `aporte_respuestas` | Lo que marcó cada aporte (antes JSONB `aportes.caracteristicas`) | Llave (`aporte_id`, `opcion_id`). `columnaDeRespuestas()` lo devuelve como `caracteristicas` (`["Título: opción"]`) |

El 2026-10-30 se borraron `campanas.aportes` (JSONB; los aportes reales están en la tabla `aportes`), `cuota_por_tipo`, `days_remaining` (se calcula de `end_date`) y `share_token`/`share_token_expires_at` (`campana_enlaces`).

## 3. Ciclo de vida de una campaña

```
                  ┌──────────────► rechazada ──(el creador edita y reenvía)──┐
                  │                                                          │
borrador ──► en_revision ──(supervisor acepta)──► aceptada ──(llega start_date)──► activa ⇄ pausada
   ▲              ▲                                   │                             │
   └──────────────┴───────────────────────────────────┘                             ▼
                                                     (si start_date ya pasó, directo a activa)  finalizada
                                                                                    │
                                                                (el creador la reactiva) ──► activa
```

| Estado | Qué significa | Quién lo pone |
| --- | --- | --- |
| `borrador` | Guardada sin enviar; puede estar incompleta | El creador (`POST`/`PATCH /api/campanas`) |
| `en_revision` | Enviada, esperando supervisor | El creador al enviar o reenviar |
| `aceptada` | Aprobada, pero su fecha de inicio es futura | El supervisor (`lib/supervision/decision.ts`) |
| `activa` | Recibe aportes | El supervisor (si ya empezó) o la activación automática |
| `pausada` | Detenida temporalmente | El creador |
| `finalizada` | Cerrada; aparece en `/datos` como dato abierto | El creador (botón "Finalizar") o automático al vencer `end_date` |
| `rechazada` | El supervisor la rechazó con un motivo | El supervisor |

El creador puede eliminar una campaña sin aportes desde «Mis campañas», en cualquier estado; la operación pide confirmación y se rechaza si ya existe un aporte.

- **Transiciones automáticas sin cron.** `activateScheduledCampaigns()` (`aceptada` → `activa`) y `finalizeExpiredCampaigns()` (`activa` → `finalizada`) de `lib/campaign-date.ts` se ejecutan **cada minuto** en la tarea de `instrumentation-node.ts` y además cada vez que se lee `GET /api/campanas`, `/explorar`, la landing o la portada de `/sistema`. Una `pausada` no se finaliza sola. No hay tope de activas: toda `aceptada` se activa al llegar su inicio (2026-11-04).
- **Enlace público automático.** Cada vez que una campaña **pasa a `activa`** (el supervisor la acepta y ya empezó, llega su fecha de inicio o se reactiva) se le genera un enlace `/c/[token]` de 24 h si no tiene uno vigente (`asegurarEnlaceVigente` de `lib/campanas/enlaces.ts`). Si la acepta con inicio futuro, el enlace se crea el día que arranca, no antes, para que no venza sin usarse. Después solo el creador lo regenera.
- **"Reportada"** no cambia el estado: queda registrada en `campana_supervisores`.
- **Tomar una campaña:** un supervisor la reserva con un `UPDATE ... WHERE supervisor_id IS NULL AND NOT supervisado_por_root`. Si dos la toman a la vez, solo uno gana; el otro recibe 409.
- **Qué se puede editar según el estado** (`PATCH /api/campanas/[id]`):
  - `borrador`, `en_revision`, `rechazada`: todo.
  - `activa`: solo la meta y la fecha de fin; también se puede finalizar.
  - `aceptada` (programada, 2026-11-10): lo mismo que la pausada por el creador, y también el inicio. Si solo cambian meta, límites o fin, sigue programada; cualquier otro cambio la manda a revisión.
  - `pausada` (2026-10-22): además nombre, descripción, organización (desde el 2026-11-02), temática, propósito, tipos de dato (con la cuota y su reparto), checklists (texto y orden), inicio (solo por la API, y si se mueve, no antes de hoy; el formulario lo deja bloqueado) y ubicación (`CAMPOS_EDITABLES_EN_PAUSA` de `lib/campanas/estado-del-creador.ts`). Si la pausó el creador, al guardar una edición pasa a `en_revision` en el mismo PATCH y se avisa a la supervisión (con 5 en revisión da 400 y no se guarda, y con el cierre vencido exige una fecha futura); la pausa por sí sola no la envía. Si solo cambian meta/límites o fin, se guarda sin revisión con `status: "activa"` (exige que el cierre que queda sea futuro) o `"pausada"`, sin avisar a la supervisión y con `campana.editar_pausada` en la bitácora; cambiar la cuota o los máximos por persona sí la manda a revisión. Si la pausó la supervisión, sigue pausada: un cambio real guarda `ajustes_en`, avisa a quien la supervisa con `campana_editada` y habilita su botón "Reanudar". Los aportes que ya llegaron no cambian. Si se pulsa Editar desde una campaña activa, `/mis-campanas` primero pide confirmación y la pausa; guardar los cambios también la envía a revisión. También se puede finalizar sin editar.
  - `finalizada`: solo reactivar (`status: "activa"`) con una fecha de fin nueva.

## 4. Ciclo de vida de un aporte

| Estado | Significado |
| --- | --- |
| `pendiente` | Recién enviado, sin revisar |
| `espera_final` | Ya no se usa (2026-10-06): era la espera de la segunda instancia. Si queda alguno, el creador o el revisor lo deciden como un `pendiente` |
| `aceptado` | Aprobado; cuenta para la meta y para los datos abiertos |
| `rechazado` | Rechazado con `rejection_reason`; **sigue contando para la cuota** de la persona hasta que ella lo borra (puede borrar uno rechazado, no uno aceptado) |

Reglas al enviar (`POST /api/aportes`): campaña `activa`, no ser el creador, no estar baneado (`campana_baneados`), tener cuota disponible, archivo de un tipo que acepta la campaña (foto 10 MB, video 50 MB, audio y documento 20 MB, texto 1 MB; se comprueba la firma real, y a fotos y documentos se les quitan los metadatos; sin archivo si la campaña acepta texto) y descripción obligatoria (máx. 1000 caracteres). La cuota se cuenta dentro de una transacción con candado, así que dos envíos simultáneos no la pasan.

**Contadores:** cuando un aporte se crea, cambia de estado o se borra, el handler actualiza los contadores de `campanas` (`pending_contributions`, `approved_contributions`...). Si escribes código que cambia aportes, actualiza también los contadores.

## 5. Archivos en MinIO

- **Módulo:** `lib/minio.ts`.
  - `guardarArchivo(buffer, { subdir, extension, mimeType })` guarda el objeto como `<subdir>/<uuid><ext>` y devuelve la clave, el mime y el tamaño. Los aportes usan `subdir = campanas/<campaignId>` y llegan ya limpios desde `guardarFotoDelAporte()` (`lib/aportes/comun.ts`).
  - `borrarArchivo(key)` borra el objeto (archivo de un aporte anónimo que el creador quitó).
  - `readUploadedFile(key)` descarga el objeto completo a un `Buffer`.
- **El archivo pasa por el servidor.** El navegador sube `multipart/form-data` a `POST /api/aportes`, y el handler lo sube a MinIO. No hay URLs firmadas.
- **Para mostrarlo**, usa `GET /api/aportes/[id]/archivo` como `src`: verifica permisos y lo sirve con `Cache-Control: private`. **Nunca armes URLs directas a MinIO:** el bucket es privado y no se publica.
- **Datos abiertos:** `GET /api/datos/[id]/descarga` arma un ZIP (`archiver`) con los aportes aceptados de una campaña finalizada, renombrados `aporte-001.jpg`... sin datos personales.
- **Credenciales:** la app usa un usuario de MinIO limitado al bucket (`MINIO_ACCESS_KEY`). El usuario root solo lo usa el servicio `minio-init` de `docker-compose.yml`, que crea el bucket, la política y ese usuario. Si necesitas una operación nueva de S3, amplía la política ahí.

## 6. Convenciones y trampas

- **IDs:** `SERIAL` en la BD, `string` en el frontend.
- **JSONB** para listas cortas que se leen completas (`intereses`, `metadata`). Los tipos de dato, los roles y los checklists ya no son JSONB: se filtran con `condicionDeTipos()` (`lib/campanas/tipos-de-campana.ts`) y `condicionDeRol()` (`lib/usuarios/tabla-roles.ts`), y las respuestas se cuentan con un JOIN a `aporte_respuestas`.
- **Valores válidos:** los estados y tipos de texto llevan una regla CHECK (`ensureRestricciones` en `lib/db-schema.ts`, 2026-10-30): estado de campaña y de aporte, `collection_mode`, `pausa_por`, `proposito`, `calificacion`, estado y origen del reporte, tipo de sanción, `avatar` y `baja_destino_aportes`. Un valor nuevo se agrega a esa lista (o a la constante de la que sale) en el mismo cambio.
- **Índices:** toda llave foránea lleva índice en su columna (`ensureIndicesDeLlaves`); al agregar una, agrégalo a la lista.
- **Carreras:** resuélvelas con `UPDATE ... WHERE <condición> RETURNING` y revisa `rowCount`, no leyendo y luego escribiendo.
- **Fechas:** todo instante es `TIMESTAMPTZ` (las últimas columnas sin zona, como `aportes.submitted_at` y los `created_at`/`updated_at` de `usuarios`, `campanas` y `aportes`, se convirtieron el 2026-10-30 en `ensureFechasConZona`). La hora de Tepic es `col AT TIME ZONE 'America/Mazatlan'`, sin pasar antes por UTC. Las fechas de campaña son `DATE` + `TIME` separados y se interpretan con `lib/campaign-date.ts`.
- **Páginas prerenderizadas** (`revalidate` o estáticas; desde el 2026-10-31 ninguna, las públicas son `force-dynamic`) que leen la BD deben envolver sus consultas en `try/catch`: el build de Docker corre sin base de datos.
- **Solo PostgreSQL**, también para pruebas.
