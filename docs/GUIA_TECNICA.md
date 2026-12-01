# SAGI · Guía técnica

Para quien instala, opera o mantiene el sistema. El manual de las personas que lo usan está en [`MANUAL_USUARIO.md`](MANUAL_USUARIO.md); la revisión de seguridad, en [`SEGURIDAD.md`](SEGURIDAD.md); el plan y las decisiones, en [`../PROYECTO.md`](../PROYECTO.md).

## 1. Arquitectura

```
Navegador ──► nginx (web, :8080) ──┬─► archivos estáticos (React + PWA)
                                   └─► /api/*  ──► backend NestJS (:3000, red interna)
                                                      │
                                                      ├─► MariaDB 10.11 (red interna, sin puerto publicado)
                                                      └─► uploads/ (fotos y documentos, volumen privado)
```

| Capa | Tecnología |
|---|---|
| Frontend | React 19 + Vite + Tailwind + TanStack Query + React Router, PWA |
| Backend | NestJS 11 + TypeScript + Prisma 6 |
| Base de datos | MariaDB 10.11 (`db/sagi_bd.sql` + migraciones) |
| Tareas programadas | `@nestjs/schedule` (cron cada hora dentro del backend) |
| Financieras y correo | **Simulados** hasta tener credenciales (ver §8) |

Estructura del repositorio:

```
backend/src/        un módulo por área: autenticacion, propiedades, agenda, valoracion, catalogo, contacto,
                    ofertas, operaciones, creditos, rentas, reportes, tareas, servicios, adaptadores, salud
backend/prisma/     schema.prisma, seed.ts (solo desarrollo)
backend/test/e2e/   pruebas de punta a punta, de seguridad y de carga (ver su README)
frontend/src/       pantallas/, componentes/, api.ts (cliente de la API), auth.tsx
db/                 sagi_bd.sql, migraciones/, migrar.sh, respaldo.sh, restaurar.sh, verificar-respaldo.sh,
                    crear-usuario-app.sh, docker-compose.yml (desarrollo)
docs/               esta guía, el manual de usuario y la revisión de seguridad
docker-compose.prod.yml, .env.produccion.example    despliegue
```

## 2. Desarrollo local

Requisitos: Node 22+, Docker Desktop.

```bash
# 1. Base de datos (primera vez: copia db/.env.example a db/.env y pon las contraseñas)
cd db && docker compose up -d

# 2. Backend → http://localhost:3000/api   (primera vez: copia backend/.env.example a backend/.env)
cd backend && npm install && npx prisma generate && npx prisma db seed && npm run start:dev

# 3. Frontend → http://localhost:5173
cd frontend && npm install && npm run dev
```

La contraseña de `DATABASE_URL` debe coincidir con `DB_PASSWORD`. Cuentas de prueba (solo desarrollo, cada una con su propia contraseña en `backend/prisma/cuentas-desarrollo.json`): `cliente@`, `asesor1@`, `gerente.culiacan@`, `secretaria@`, `legal@`, `comercial@`, `admin.propiedades@`, `direccion@` + `sagi.test`.

### Pruebas

| Qué | Comando | Notas |
|---|---|---|
| Unitarias (reglas de dominio) | `cd backend && npm test` | No necesitan base de datos |
| Lint y tipos | `npx eslint src` · `npx tsc --noEmit` · frontend: `npm run lint` · `npx tsc -b` | También corren en el CI |
| De punta a punta por fase | `npm run e2e:fase2` … `e2e:fase5` | Necesitan backend y base corriendo; **crean datos de prueba** |
| Fotos del dueño y del asesor | `npm run e2e:fotos` | 27 comprobaciones; borra sus datos y archivos |
| Detalle del Gerente de Plaza | `npm run e2e:gerente` | 21 comprobaciones (aislamiento entre plazas incluido); borra sus datos |
| Todos los avisos tienen enlace válido | `MINUTOS=240 npm run e2e:avisos` | Córrelo después de las fases 2 a 5; solo lee |
| Contacto directo al asesor, agenda con clientes y escalamiento | `npm run e2e:contacto` | 86 comprobaciones (incluye el aviso de renta y la lista de todos los asesores); usa datos propios |
| Calendario de la Agenda (visitas por rango) | `npm run e2e:agenda` | Rango, validaciones, permisos y «por agendar» sin asesor; usa datos propios |
| Documento rechazado y corregido (Legal vuelve a revisar) | `npm run e2e:documento` | 20 comprobaciones; usa datos propios |
| Ciudades sin plaza (solo rechazar) | `npm run e2e:sinplaza` | Comprobaciones con datos propios; verifica que asignar ya no exista (404) |
| Un asesor cambia de plaza | `npm run e2e:asesor` | 14 comprobaciones; la regresa a su plaza al terminar |
| Cambio de gerente de una plaza | `npm run e2e:plaza` | 15 comprobaciones; intercambia gerentes y **siempre** los regresa |
| Cambio de asesor con motivo | `npm run e2e:reasignacion` | 16 comprobaciones; restaura la carga de los asesores y borra sus datos |
| Seguridad | `npm run e2e:seguridad` | Ver `backend/test/e2e/README.md` |

### Límites que afectan a las pruebas
El login permite 10 intentos por minuto y el registro 5 por minuto **por IP** (es una protección real). Si corres varias pruebas seguidas verás `429`: espera un minuto. Para pruebas de carga o de la matriz de permisos, arranca una segunda instancia sin tope general:
`PORT=3001 THROTTLE_LIMIT=1000000 node dist/src/main.js`. **Nunca** uses `THROTTLE_LIMIT` en producción.

## 3. Configuración (variables de entorno)

| Variable | Obligatoria | Descripción |
|---|---|---|
| `DATABASE_URL` | Sí | `mysql://usuario:clave@host:3306/sagi`. Para el pool: `?connection_limit=20` |
| `JWT_SECRET` | Sí | Firma de las sesiones. En producción: 32+ caracteres aleatorios |
| `APP_URL` | Sí | Dirección pública (`https://…`). Es el único origen que CORS acepta |
| `PORT` | No | Por defecto 3000 |
| `NODE_ENV` | No | `production` activa cookies `Secure` y las validaciones estrictas |
| `TRUST_PROXY` | No | Número de proxies delante del backend (ver abajo) |
| `UPLOADS_DIR` | No | Carpeta de archivos subidos (por defecto `./uploads`) |
| `THROTTLE_LIMIT` | No | Tope general de peticiones por minuto por IP (120). Solo para pruebas de carga |

El servidor **no arranca** con una configuración insegura (falta `APP_URL`, secreto corto o de ejemplo en producción, `APP_URL` sin https en producción). El mensaje dice qué corregir.

`TRUST_PROXY` debe ser **exactamente** el número de proxies que hay delante: un valor mayor permite falsear la IP del cliente y saltarse el límite de intentos; uno menor hace que todos parezcan venir de un mismo lugar.

## 4. Base de datos y migraciones

`db/sagi_bd.sql` es la base original y **empieza con `DROP DATABASE`**: no se ejecuta a mano sobre una base con datos. Todo cambio posterior vive en `db/migraciones/NNN_*.sql` y se aplica con el ejecutor:

```bash
./db/migrar.sh                    # aplica lo que falte (instalación nueva: base + migraciones)
./db/migrar.sh --estado           # qué está aplicado y qué falta
./db/migrar.sh --marcar-aplicadas # registra todo como aplicado SIN ejecutarlo (base ya migrada a mano)
```

- Es **idempotente** y guarda la suma de control de cada archivo en la tabla `schema_migraciones`. Si alguien edita una migración ya aplicada, se niega a continuar: **una migración aplicada no se edita, se crea una nueva**.
- Conexión: por defecto el contenedor de desarrollo; para cualquier otro servidor, `MARIADB="mariadb -h HOST -u USUARIO -pCLAVE" ./db/migrar.sh`. `DB_NAME` elige la base.
- Requiere un usuario con permisos de DDL. **No es el usuario de la aplicación.**
- Probado: una base nueva construida con el ejecutor es idéntica a la de desarrollo (mismas columnas, índices, restricciones y 32 tablas y vistas).

Para añadir un cambio: crea `db/migraciones/012_descripcion.sql` (empezando con `USE sagi;`), agrégalo al `docker-compose.yml` de desarrollo, actualiza `backend/prisma/schema.prisma` y corre `npx prisma generate`.

### Cambiar de gerente una plaza

Los asesores **pertenecen a la plaza** (`asesor.plaza_id`), no a la persona del gerente. El gerente de un asesor es siempre `plaza.gerente_id` de su plaza, así que cambiar de gerente es **solo la tabla `plaza`**, y los asesores no se mueven. Entra a la base desde `db/`:

```bash
cd db && docker compose exec mariadb sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" sagi'
```

```sql
-- Intercambiar a los gerentes de Culiacán y Mazatlán (una plaza no puede quedar sin gerente)
START TRANSACTION;
UPDATE plaza SET gerente_id = (SELECT id FROM gerente_plaza WHERE correo = 'gerente.culiacan@sagi.test') WHERE ciudad = 'Mazatlán';
UPDATE plaza SET gerente_id = (SELECT id FROM gerente_plaza WHERE correo = 'gerente.mazatlan@sagi.test') WHERE ciudad = 'Culiacán';
COMMIT;
```

Cada gerente pasa a ver solo la plaza que ahora lleva, con los asesores de esa plaza; los avisos (cierres, propiedades sin ofertas) y el acceso a archivos siguen al gerente **actual** de la plaza. Está probado con `npm run e2e:plaza`. Para mover una **propiedad** de ciudad ver [MANUAL_PRUEBAS](MANUAL_PRUEBAS.md) (escenario 17).

### Mover un asesor a otra plaza

Un asesor puede cambiar de ciudad (por ejemplo de Mazatlán a Culiacán): **solo cambia `asesor.plaza_id`**. Su gerente pasa a ser el de la plaza nueva automáticamente, y desde ese momento se le asignan propiedades de la plaza nueva y ya no de la anterior.

**Antes de moverlo, no debe tener casos abiertos.** Un caso abierto es una propiedad suya que no está vendida, rentada ni cancelada. Esos casos pertenecen a la plaza vieja: si se queda con ellos, trabajaría casas de otra plaza y los avisos de esas casas llegarían al gerente de la plaza nueva. Revisa:

```sql
SELECT a.nombre, a.carga_actual,
       (SELECT COUNT(*) FROM propiedad p WHERE p.asesor_id = a.id AND p.estatus NOT IN ('VENDIDA','RENTADA','CANCELADA')) AS casos_abiertos
FROM asesor a WHERE a.correo = 'asesor3@sagi.test';
```

- Si `casos_abiertos` es **0**, muévelo:
```sql
UPDATE asesor
SET plaza_id = (SELECT id FROM plaza WHERE ciudad = 'Culiacán')
WHERE correo = 'asesor3@sagi.test';
```
- Si tiene casos, **reasígnalos primero con la aplicación**: el gerente de su plaza actual entra a *Mi plaza → Historial de solicitudes* y usa **Cambiar de asesor** en cada uno (motivo, por ejemplo, *Otro motivo: cambio de plaza*). Así se conserva el estatus de cada caso, se ajustan las cargas y queda en el historial. Cuando `casos_abiertos` sea 0, haz el `UPDATE`.

Probado con `npm run e2e:asesor`.

### Usuario de la aplicación con permisos mínimos
```bash
APP_DB_USER=sagi_app APP_DB_PASSWORD='(16+ caracteres)' ./db/crear-usuario-app.sh
```
Solo `SELECT/INSERT/UPDATE/DELETE`: no puede crear, alterar ni borrar tablas. Se probó el sistema completo con él.

## 5. Despliegue

```bash
cp .env.produccion.example .env.produccion       # completa TODOS los valores (ver el archivo)
docker compose -f docker-compose.prod.yml --env-file .env.produccion up -d --build
```

Esto levanta: `db` (MariaDB), `preparar` (corre las migraciones y crea el usuario de mínimos permisos, una sola vez), `backend` y `web` (nginx). Solo `web` publica un puerto (`WEB_PORT`, por defecto 8080). **Pon un terminador HTTPS delante** (Caddy, Traefik, nginx del servidor o un balanceador) y ajusta `TRUST_PROXY`.

Cuentas internas (no se registran solas; las crea SAGI):
```bash
docker compose -f docker-compose.prod.yml --env-file .env.produccion exec backend \
  node dist/src/scripts/crear-usuario.js --rol GERENTE_PLAZA --correo ana@sagi.example --nombre "Ana Pérez" --telefono 6671234567 --plaza Culiacán
# …y luego los asesores de esa plaza:
  node dist/src/scripts/crear-usuario.js --rol ASESOR --correo luis@sagi.example --nombre "Luis Soto" --telefono 6671234568 --plaza Culiacán
# Roles sin perfil: AREA_LEGAL, GERENCIA_COMERCIAL, GERENCIA_ADMIN_PROPIEDADES, DIRECCION_GENERAL (solo --rol y --correo)
# Un rol NUEVO (fila de la tabla `rol`) se crea y se usa igual; ver docs/ROLES_Y_PERMISOS.md:
  node dist/src/scripts/crear-rol.js --codigo SUPERVISOR_LEGAL --nombre "Supervisor legal" --permisos legal.revisar,archivos.ver
  node dist/src/scripts/crear-usuario.js --rol SUPERVISOR_LEGAL --correo ana@sagi.example
```
Imprime una contraseña aleatoria **una sola vez**; la persona debe cambiarla en «Mi cuenta». El orden importa: la plaza se crea con su gerente, y los asesores se ligan a una plaza existente.

Salud: `GET /api/salud` responde `{"estado":"ok"}` solo si la base contesta (lo usan los contenedores).

Actualizar: `git pull` y repetir el `up -d --build`. `preparar` aplicará las migraciones nuevas antes de que arranque el backend.

### Ajustes de rendimiento
- `DB_POOL` (pool de conexiones, por defecto 20). Con 50 usuarios simultáneos el buscador respondió en p95 207 ms; la cola de latencia viene de esperar conexión, no del SQL (cada consulta tarda ≤10 ms). Si hay mucha concurrencia, súbelo.
- Un solo backend atiende a un volumen moderado. Para varias instancias, los archivos subidos deben estar en un almacenamiento compartido y los cron no deben correr duplicados (hoy están protegidos con actualizaciones condicionales, pero conviene una sola instancia que los ejecute).

## 6. Respaldos

```bash
./db/respaldo.sh               # ./db/respaldos/sagi_FECHA.sql.gz + uploads_FECHA.tar.gz (+ .sha256)
./db/verificar-respaldo.sh     # PRUEBA DE RESTAURACIÓN: respalda, restaura en una base temporal y compara tabla por tabla
./db/restaurar.sh ARCHIVO.sql.gz [BASE_NUEVA]   # se niega a pisar una base con datos sin --forzar
```
- Programa `respaldo.sh` a diario (cron) y copia los archivos **fuera del servidor**. Conservan 14 días (`RETENER_DIAS`).
- Los respaldos contienen datos personales: se crean con permisos `600`. Cifra el destino.
- Conexión para servidores distintos del contenedor de desarrollo: `MARIADB_DUMP="mariadb-dump -h HOST -u USUARIO -pCLAVE"` y `MARIADB="mariadb …"`.
- Probado: restauración verificada con huella de contenido de 29 tablas y 4 vistas idénticas; detecta un respaldo alterado (SHA-256) y se niega a sobrescribir una base existente.
- Corre `verificar-respaldo.sh` después de cada cambio importante: **un respaldo que nunca se probó no es un respaldo**.

## 7. Tareas programadas

Un cron horario dentro del backend (`TareasService`). Cada tarea avisa **una sola vez** (marca en la base + actualización condicional):

| Tarea | Regla | Aviso a |
|---|---|---|
| Borrador abandonado | 24 h sin terminar el registro | El dueño |
| Escalamiento | 24 h sin asignar asesor | Gerencia Comercial |
| Recordatorio de visita | Faltan ≤ 24 h | Dueño o cliente |
| Oferta sin respuesta | Pendiente 48 h (se repite cada 48 h) | El asesor |
| Propiedad sin ofertas (RF-10) | 60 días publicada sin ofertas (se repite cada 60) | Asesor y Gerente |
| Estatus del crédito | Consulta a la financiera | Asesor y cliente al resolverse |
| Recordatorio de pago (RNF-04) | Faltan ≤ 3 días | El inquilino |
| Pago atrasado | Fecha límite vencida | Asesor y Gerencia de Admin. de Propiedades |

`node backend/test/e2e/tareas.cjs creditos|atrasos|pagos|ofertas|sinofertas` ejecuta una tarea a mano tres veces: la primera pasada debe mover algo y las siguientes dar `0`.

## 8. Lo que es simulado

- **CredixSofom y la institución externa** (`backend/src/adaptadores/`). Comparten la interfaz `AdaptadorFinanciera`; la propia aprueba hasta $3,000,000 y rechaza por encima, la externa hasta $2,000,000 y pide coacreditado desde $1,200,000. Para integrar una real, implementa la interfaz y cámbiala en `fabrica.ts`; el dominio no se toca.
- **Avisos con enlace**: cada aviso guarda `notificacion.enlace`, la ruta de la pantalla a la que lleva al tocarlo. Al crear un aviso nuevo usa siempre una ruta de `ENLACE` (`backend/src/servicios/enlaces.ts`): `notif.enviar(ids, asunto, mensaje, canal, db, ENLACE.caso(id))`. Si el mismo aviso le llega a roles distintos, usa `notif.enviarA([{ ids, enlace }, …], …)` para que cada grupo reciba la ruta que SU rol puede abrir (el asesor va a su caso, el gerente a la propiedad de su plaza). El servidor solo acepta rutas internas. Después de agregar un aviso, corre `npm run e2e:avisos`: falla si hay un aviso sin enlace o con un enlace que su destinatario no puede abrir.
- **Correo**: las notificaciones se guardan en la base (campana de la aplicación); el envío por correo se registra en el log. Falta conectar SMTP (variables `SMTP_*` previstas en `PROYECTO.md`).

## 9. Solución de problemas

| Síntoma | Causa probable |
|---|---|
| `429 Too Many Requests` | Límite de intentos por IP; espera un minuto (ver §2) |
| El backend no conecta | Docker Desktop cerrado, o la contraseña de `DATABASE_URL` no coincide con `DB_PASSWORD` |
| El servidor no arranca: «Configuración inválida» | Falta una variable obligatoria (§3); el mensaje dice cuál |
| `npm run start:prod` | Ejecuta `node dist/src/main` |
| Todos los usuarios parecen venir de la misma IP | `TRUST_PROXY` en 0 detrás de un proxy |
| «migración … se modificó después de aplicarse» | Se editó una migración ya aplicada: revierte el cambio y crea una nueva |

## 10. Temas abiertos con SAGI

Ver `PROYECTO.md` §15 y §16. Los más importantes: base de la comisión en renta (hoy, una mensualidad), plazo de los recordatorios, quién registra los pagos de renta (hoy, Gerencia de Admin. de Propiedades), credenciales reales de CredixSofom y del correo.
