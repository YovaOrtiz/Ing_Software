# SAGI de pies a cabeza: base de datos, backend y frontend

SAGI es el sistema de la **inmobiliaria SAGI**. **Credix** es la financiera del grupo y solo aparece cuando un comprador no tiene el capital completo (crédito hipotecario). Este documento explica cómo están hechas las tres capas y cómo se hablan entre sí.

---

## 1. Vista general

```
   NAVEGADOR (celular o escritorio)                      SERVIDOR
 ┌──────────────────────────────┐        ┌───────────────────────────────────────────┐
 │  FRONTEND  (React + Vite)    │  HTTP  │  BACKEND  (NestJS + TypeScript)           │
 │  - pantallas por rol         │ ─────► │  - controladores (rutas /api/...)         │
 │  - api.ts: fetch + token     │  JSON  │  - guardia: token + rol                   │
 │  - TanStack Query (caché)    │ ◄───── │  - servicios (lógica) + reglas.ts         │
 └──────────────────────────────┘        │  - Prisma (cliente de base de datos)      │
        │  cookie httpOnly                └──────────────────┬────────────────────────┘
        │  (refresh token)                                   │ SQL (puerto 3306)
        │                                 ┌──────────────────▼────────────────────────┐
        │                                 │  BASE DE DATOS  (MariaDB 10.11, InnoDB)   │
        │                                 │  32 tablas · 4 vistas · restricciones     │
        │                                 └───────────────────────────────────────────┘
        │                                 ┌───────────────────────────────────────────┐
        └────────────────────────────────►│  ARCHIVOS  backend/uploads/ (fotos, docs) │
                                          └───────────────────────────────────────────┘
```

| Capa | Tecnología | Carpeta | Puerto (desarrollo) |
|---|---|---|---|
| Frontend | React 19, Vite, Tailwind, TanStack Query, react-router, zod | `frontend/` | 5173 |
| Backend | NestJS 11, TypeScript, Prisma 6 | `backend/` | 3000 |
| Base de datos | MariaDB 10.11 en Docker (`sagi_mariadb`) | `db/` | 3306 |

**Regla de oro de la conexión:** el navegador **nunca** habla con la base de datos. Solo habla con el backend, y solo el backend habla con la base de datos. La base está separada del backend porque es un servicio con vida propia: se respalda, se actualiza y se reinicia sin tocar el código, y no se pierde si el backend se reconstruye.

---

## 2. La base de datos

### 2.1 Qué guarda (32 tablas)

| Grupo | Tablas | Para qué sirven |
|---|---|---|
| Personas y acceso | `usuario`, `cliente`, `gerente_plaza`, `asesor`, `secretaria` | `usuario` guarda correo, contraseña (hash) y `rol_id`. Cada perfil (`cliente`, `asesor`…) es 1 a 1 con su usuario y guarda nombre y teléfono. |
| Roles y permisos | `rol`, `permiso`, `rol_permiso` | Un rol es una fila; sus permisos están en `rol_permiso`. Se crean roles con un INSERT. Ver `ROLES_Y_PERMISOS.md`. |
| Organización | `plaza` | Una plaza por ciudad (Culiacán, Mazatlán), con su gerente (`plaza.gerente_id`). **Los asesores pertenecen a la plaza** (`asesor.plaza_id`): su gerente es siempre el de su plaza, no se guarda en el asesor (migración 011). Un gerente puede cambiar de plaza sin llevarse a los asesores. |
| Propiedad | `propiedad`, `fotografia`, `cambio_estatus` (con el motivo interno de las reasignaciones, que no ve el dueño), `documento`, `historial_edicion`, `borrador_propiedad` | La ficha, sus fotos, su historial de estatus y de ediciones, los documentos legales y el borrador del registro. |
| Agenda, contacto y avisos | `visita`, `solicitud_contacto`, `busqueda_guardada`, `notificacion` | Visitas de valoración, clientes que piden contacto, alertas de búsqueda y los avisos que ve cada usuario. |
| Negociación y operación | `oferta`, `operacion`, `operacion_venta`, `operacion_arrendamiento`, `notario` | Ofertas y contraofertas, la operación que nace de una oferta aceptada (venta o renta) y el notario. |
| Comisión y renta | `comision`, `configuracion_comision`, `pago_renta` | Comisión del asesor y de SAGI, porcentajes con vigencia y el calendario de cobros de rentas administradas. |
| Crédito | `solicitud_credito`, `institucion_financiera` | Solicitud de crédito hipotecario y la financiera (Credix, que es la propia, o una externa). |
| Sistema | `refresh_token`, `bitacora_acceso`, `schema_migraciones` | Sesiones renovables, registro de accesos y control de migraciones. |

Cuatro **vistas** ya calculadas: `v_catalogo_publico` (lo que ve cualquier cliente, sin datos del dueño), `v_carga_asesor`, `v_publicadas_sin_ofertas` y `v_pagos_atrasados`.

### 2.2 Cómo se protege la información (aunque el backend falle)

La base **se defiende sola**. Las reglas más delicadas no dependen solo del código:

| Regla | Cómo la fuerza la base |
|---|---|
| Un horario de un asesor no se duplica | `UNIQUE` sobre asesor, fecha, hora y una columna calculada que se anula al cancelar |
| Una propiedad solo acepta **una** oferta | `UNIQUE (propiedad_id, aceptada)`, donde `aceptada` es una columna calculada |
| Un cliente solo tiene **una** oferta activa por propiedad | `UNIQUE (cliente_id, propiedad_id, activa)` |
| Un solo crédito en trámite y uno aprobado por operación | `UNIQUE` con columnas calculadas (`en_tramite`, `aprobada`) |
| Una comisión por beneficiario | `UNIQUE (operacion_id, beneficiario)` |
| Un cobro por mes | `UNIQUE (operacion_id, periodo)` |
| Un documento pertenece a **una** sola cosa (propiedad, oferta u operación) | `CHECK` |
| Administración de rentas solo en rentas | `CHECK ck_prop_admin` |
| Montos positivos, carga del asesor ≥ 0 | `CHECK` |
| El correo no se repite | `UNIQUE` |

Esto importa porque dos personas pueden pulsar «aceptar» al mismo tiempo: gana una y la base rechaza a la otra, sin importar qué haga el código.

### 2.3 Cómo cambia (migraciones)

- `db/sagi_bd.sql` es la base inicial. Contiene `DROP DATABASE`: **no se ejecuta a mano**.
- `db/migraciones/001…007` agregan lo que el diseño no cubría (sesiones, bitácora, borrador, crédito, renta…).
- `db/migrar.sh` aplica en orden solo las pendientes y guarda una suma de control de cada una en `schema_migraciones`.
- `db/respaldo.sh`, `restaurar.sh` y `verificar-respaldo.sh` respaldan y comprueban la base y los archivos subidos.

---

## 3. El backend

### 3.1 Cómo está organizado

Cada área del negocio es una carpeta en `backend/src/` con tres piezas:

```
controlador  →  recibe la petición HTTP, pide permiso y valida los datos (DTO)
servicio     →  hace el trabajo: reglas de negocio + consultas a la base
reglas.ts    →  funciones puras (sin base de datos) con las reglas del negocio y sus pruebas
```

| Carpeta | Qué hace | Rutas |
|---|---|---|
| `autenticacion` | Registro, entrada, renovación de sesión, salida, cambio de contraseña | 6 |
| `propiedades` | Registro de la propiedad por el dueño, borrador, seguimiento, fotos del dueño (subir y quitar mientras no esté publicada), detalle de solicitud y de asesor para el gerente | 13 |
| `valoracion` | Valoración, fotos, documentos, revisión legal, pausa, publicación y edición | 15 |
| `agenda` | Visitas de valoración sin traslapes | 8 |
| `catalogo` | Búsqueda con filtros, ficha pública, alertas de búsqueda | 7 |
| `contacto` | Solicitud de contacto y confirmación del gerente | 6 |
| `ofertas` | Ofertas, documentos, contraofertas y respuestas | 5 |
| `operaciones` | Expediente, notario, formalización, comisiones, posponer y cancelar | 10 |
| `creditos` | Solicitud de crédito a la financiera | 4 |
| `rentas` | Cobros mensuales y pagos | 3 |
| `plazas` | Gerencia Comercial responde las propiedades de ciudades sin plaza: las rechaza (aviso al dueño) o las asigna a una plaza | 3 |
| `reportes` | Cifras para Gerencia Comercial y Dirección | 1 |
| `servicios` | Avisos (notificaciones) y bitácora de estatus. Cada aviso lleva su **enlace** (la pantalla a la que pertenece) y las rutas viven en un solo catálogo, `servicios/enlaces.ts` | 3 |
| `salud` | Comprobación de que el servidor vive (`/api/salud`) | 1 |

Son **87 rutas** en total, todas bajo `/api`.

### 3.2 Qué pasa con cada petición

1. **Límites de tráfico** (`ThrottlerGuard`): máximo 120 por minuto por IP, 10 intentos de entrada y 5 registros por minuto.
2. **Guardia de acceso** (`AuthGuard`, `roles.ts`): verifica el token, **lee de la base el rol de la persona y sus permisos** (caché de 5 segundos) y compara con el `@Permiso('…')` de la ruta. Sin token o cuenta inactiva → 401. Sin el permiso → 403.
3. **Validación** (`ValidationPipe` + DTO): rechaza campos que no deben llegar y los mal formados.
4. **Servicio**: aplica reglas y toca la base mediante Prisma.
5. **Respuesta JSON**. Los errores traen un mensaje en español claro para la persona, nunca datos internos.

### 3.3 Cómo habla con la base de datos

- **Prisma** (`backend/prisma/schema.prisma`, 28 modelos) es el traductor entre TypeScript y SQL. `PrismaService` abre una sola conexión al arrancar con la variable `DATABASE_URL`.
- Las operaciones que deben ser todo o nada usan **transacciones** (`$transaction`).
- Las acciones que compiten (dos aceptaciones simultáneas) usan **cambios condicionales** (`updateMany` con la condición dentro) y **`conReintento`**, que repite una vez si InnoDB detecta un deadlock y, si persiste, responde 409.

### 3.4 Lo que corre solo (cada hora)

`TareasService` revisa: recordatorio de visitas, ofertas sin respuesta del dueño (48 h), solicitudes de crédito pendientes, pagos de renta atrasados, recordatorio de pago (≤ 3 días) y propiedades publicadas sin ofertas (60 días). Cada aviso se manda **una sola vez**.

### 3.5 Piezas que se pueden cambiar sin tocar el negocio

- **Financiera** (`adaptadores/`): el sistema habla con una interfaz `AdaptadorFinanciera`. Hoy hay dos simuladas: `CredixSofom` (tope $3,000,000) y una institución externa (tope $2,000,000). Cuando exista la API real de Credix solo se reemplaza el adaptador.
- **Correo**: simulado; el aviso se guarda en `notificacion` y se ve en pantalla.
- **Archivos** (`archivos/almacen.service.ts`): valida el **contenido real** (no la extensión) y el tamaño (10 MB) antes de guardar en `backend/uploads/`.

---

## 4. El frontend

### 4.1 Cómo está organizado (`frontend/src/`)

| Elemento | Qué hace |
|---|---|
| `main.tsx` | Arranca React, el caché de datos y la sesión |
| `App.tsx` | Mapa de pantallas. `Protegida` exige sesión; `SoloRol` exige el rol correcto |
| `auth.tsx` | Guarda quién eres (`usuario`), entra, sale y renueva la sesión |
| `api.ts` | **Único punto de contacto con el backend** |
| `pantallas/` | Una pantalla por función (Panel, MisPropiedades, Catalogo, Ofertas, Operacion, Reportes…) |
| `componentes/` | Piezas reutilizables: `Layout` (barra lateral), `ui.tsx` (botón, campo, tarjeta, insignia), Visor de fotos y PDF, Oferta, Crédito, Cobros |
| `estatus.ts`, `tipos.ts` | Textos en español para cada estatus y los tipos de datos que devuelve la API |

### 4.2 Cómo pide datos al backend

Todas las pantallas llaman a `api('/ruta')`, que:
1. Antepone `/api` y manda el **token de acceso** en la cabecera `Authorization: Bearer …`.
2. Si el servidor responde **401** (token vencido), pide **una** renovación de sesión y repite la petición sola.
3. Convierte los errores en mensajes claros para la persona.

**TanStack Query** guarda las respuestas en memoria (caché), evita pedir lo mismo dos veces, muestra «cargando» y refresca los avisos cada minuto.

### 4.3 Cómo llega `/api` al backend

| Entorno | Quién lo reenvía |
|---|---|
| Desarrollo | Vite: `server.proxy['/api'] → http://localhost:3000` (por eso el navegador cree que todo es un solo sitio) |
| Producción | nginx: `location /api/ → http://backend:3000`; el resto sirve la aplicación compilada |

Como front y API quedan bajo el **mismo origen**, la cookie de sesión funciona sin configuración especial de CORS.

### 4.4 Cada rol ve su mundo

La barra lateral (`Layout.tsx`), las rutas (`App.tsx`) y las tarjetas del inicio (`Panel.tsx`) se arman con la **lista de permisos** que devuelve `/api/auth/yo`, no con el nombre del rol. Por eso un rol creado en la base aparece con su menú sin tocar el frontend. Además, el servidor **vuelve a validar** cada ruta: esconder un botón es comodidad, no seguridad.

---

## 5. Cómo se conectan: la sesión (login)

```
 1. Pantalla "Entrar"  ── correo + contraseña ──►  POST /api/auth/login
 2. Backend: busca el usuario, verifica el hash argon2 (siempre, aunque el correo no exista)
 3. Backend responde:
       · access token (JWT, 15 min)  →  en el cuerpo, lo guarda api.ts SOLO EN MEMORIA
       · refresh token (opaco)       →  cookie httpOnly "sagi_refresh" (JavaScript no la puede leer)
 4. Cada petición lleva  Authorization: Bearer <access token>
 5. A los 15 min el token vence → 401 → api.ts llama POST /api/auth/refresh (la cookie viaja sola)
       el backend entrega un access nuevo y ROTA el refresh (el anterior queda inválido)
 6. Si alguien reutiliza un refresh ya usado, el backend revoca TODAS las sesiones de esa cuenta
 7. Al salir, el refresh se revoca en la base (tabla refresh_token)
```

Protecciones: bloqueo de 15 minutos tras 5 contraseñas incorrectas, límite de intentos por IP, cookie `SameSite=Strict` y `Secure` en producción, y cada acceso se anota en `bitacora_acceso`.

---

## 6. Un recorrido completo: «presentar una oferta»

Así viaja un dato desde el dedo del cliente hasta el disco y de regreso:

| Paso | Dónde | Qué ocurre |
|---|---|---|
| 1 | **Pantalla** `FichaCatalogo` + `componentes/Oferta.tsx` | El cliente escribe el monto, adjunta documentos y pulsa «Enviar oferta» |
| 2 | **`api.ts`** | Arma un `FormData`, agrega el token y llama `POST /api/ofertas` |
| 3 | **Vite o nginx** | Reenvía la petición al backend (puerto 3000) |
| 4 | **Límite de tráfico y `AuthGuard`** | Verifica el token y que el rol de la persona tenga el permiso `ofertas.presentar` |
| 5 | **`OfertasController.presentar`** | Valida el DTO (monto numérico) y recibe los archivos |
| 6 | **`OfertasService.presentar`** | Comprueba que la propiedad esté `PUBLICADA`, que no sea del propio cliente, que los documentos requeridos (en renta) estén completos y que no tenga ya una oferta activa |
| 7 | **`AlmacenService`** | Verifica el contenido real de cada archivo y lo guarda en `backend/uploads/documentos/` |
| 8 | **Prisma → MariaDB** | En **una transacción**: crea la fila en `oferta`, una fila en `documento` por archivo y las notificaciones |
| 9 | **Base de datos** | Si algo choca con una regla (`UNIQUE` de oferta activa), rechaza el cambio |
| 10 | **Avisos** | El dueño y el asesor reciben una fila en `notificacion` |
| 11 | **Respuesta** | El backend devuelve JSON; `api.ts` lo entrega a la pantalla |
| 12 | **TanStack Query** | Invalida el caché de «mis ofertas» y la pantalla se actualiza |

---

## 7. Cómo se despliega

**Desarrollo (tu máquina):**

```
docker compose (db/)        →  MariaDB en :3306
backend:  npm run start:dev →  API en :3000
frontend: npm run dev       →  aplicación en :5173 (proxy /api → :3000)
```

**Producción** (`docker-compose.prod.yml`): cuatro contenedores.

```
 Internet ──HTTPS──► [ web: nginx :8080 ] ──/api/──► [ backend :3000 ] ──► [ db: MariaDB ]
                          │ sirve la app compilada          │ usuario de BD SOLO con permisos de datos
                          └ cabeceras de seguridad (CSP)    └ imagen mínima, usuario sin privilegios
```

Solo `web` publica un puerto. La base no es accesible desde fuera. Un contenedor `preparar` aplica las migraciones antes de arrancar.

Variables obligatorias del backend: `DATABASE_URL`, `JWT_SECRET`, `APP_URL`. Sin ellas el servidor **no arranca**.

---

## 8. Cómo se comprueba que funciona

| Qué | Cómo | Resultado más reciente |
|---|---|---|
| Reglas de negocio | 102 pruebas unitarias (`npm test`) | 102 / 102 |
| Flujos completos contra la API real | Scripts `e2e:fase2…5` en `backend/test/e2e/` | Ver `backend/test/e2e/README.md` |
| Permisos | Todas las rutas × 8 roles × tokens falsos (1066 comprobaciones) | 0 fallos |
| Roles en la base | Crear, cambiar y desactivar un rol solo con SQL (`npm run e2e:roles`) | 10 / 10 |
| Aislamiento entre usuarios | 29 casos de acceso a datos ajenos | 0 fallos |
| Accesibilidad | axe-core WCAG 2.1 AA en Chrome real | 0 hallazgos en lo auditado |
| Carga | 50 usuarios simultáneos y 40 ofertas a la vez | buscador p95 207 ms, sin pérdidas |
| Base de datos | Esquema real contra Prisma, reglas y enumerados | Coincide (ver §2) |

---

## 9. Mapa rápido: «si quiero cambiar X, ¿dónde voy?»

| Quiero cambiar… | Voy a… |
|---|---|
| Un texto o el aspecto de una pantalla | `frontend/src/pantallas/…` o `componentes/ui.tsx`; colores en `frontend/src/index.css` |
| Un menú de un rol | `frontend/src/componentes/Layout.tsx` |
| Una regla de negocio (p. ej. fotos para publicar) | `backend/src/reglas.ts` + su prueba en `reglas.spec.ts` |
| Qué puede hacer un rol | Solo SQL: tablas `rol_permiso` (ver `ROLES_Y_PERMISOS.md`) |
| Qué permiso pide una ruta | El `@Permiso('…')` del controlador en `backend/src/<área>/` |
| Un rol nuevo | `INSERT INTO rol …` o `npm run rol:crear` |
| Una tabla o columna | Una migración nueva en `db/migraciones/`, luego `backend/prisma/schema.prisma` y `npx prisma generate` |
| La financiera real (Credix) | Un adaptador nuevo en `backend/src/adaptadores/` |
| Las cuentas de prueba | `backend/prisma/cuentas-desarrollo.json` y `npx prisma db seed` |
| Los límites de tráfico | `backend/src/app.module.ts` y el controlador de autenticación |

---

## 10. Nombres que conviene no confundir

- **SAGI** = la inmobiliaria (marca, asesores, administración de rentas, comisión de la inmobiliaria).
- **Credix / CredixSofom** = la financiera; solo interviene en el crédito de una venta.
- En la base de datos y el código, por compatibilidad, la comisión de la inmobiliaria se llama `CREDIX` (`comision.beneficiario`, `porcentaje_credix`, notario `CREDIX`). **Significa «la inmobiliaria»**, no la financiera.
