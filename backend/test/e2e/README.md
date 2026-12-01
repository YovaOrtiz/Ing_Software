# Pruebas de punta a punta, de seguridad y de carga

Estas pruebas hablan con el sistema **real** (API + base de datos), no con simulaciones. Las unitarias de las reglas de dominio están en `src/**/*.spec.ts` y corren con `npm test`.

> ⚠️ Crean datos de prueba (propiedades, ofertas, cuentas de compradores `…@sagi.test`) en la base a la que apunte el backend. Úsalas solo en **desarrollo**. Nunca en producción.

## Requisitos
- Base de datos y backend corriendo (`npm run start:dev` o `node dist/src/main.js`), con los datos del seed (`npx prisma db seed`).
- `npm run build` hecho, si usas `tareas.cjs` o las pruebas de seguridad (cargan `dist/`).
- Variable opcional `BASE` (por defecto `http://localhost:3000/api`).

## Límites de tráfico: léelo antes de correr varias seguidas
El login permite **10 intentos por minuto** y el registro **5 por minuto** por IP (es una protección real). Si ves `429`, espera un minuto. Cada prueba indica cuánto gasta; corre una por minuto.

## Por fase

| Script | Comando | Qué cubre |
|---|---|---|
| `fase2-valoracion.mjs` | `npm run e2e:fase2` | Agenda sin traslapes, valoración, documentos y revisión legal, pausa, publicación y edición con historial |
| `fase3-catalogo.mjs` | `npm run e2e:fase3` | Catálogo con filtros, privacidad del dueño, alertas, solicitud de contacto y confirmación del Gerente. **Ejecuta también la fase 2** |
| `fase4-ofertas.mjs` | `npm run e2e:fase4` | Ofertas, documentos, contraofertas, carrera de aceptaciones, expediente, formalización, comisiones, posposición y cancelación |
| `fase5-credito-rentas.mjs` | `npm run e2e:fase5` | Crédito (aprobado, rechazado y sus 3 salidas), calendario de cobros, atrasos y pagos. Ejecuta las tareas programadas reales |
| `estres-carrera.mjs` | `node test/e2e/estres-carrera.mjs` | 10 carreras de dos aceptaciones simultáneas: siempre un ganador y ningún 500 |

## Seguridad

Necesitan una **segunda instancia del backend sin tope general de tráfico** (si no, el limitador distorsiona la medición):

```bash
PORT=3001 THROTTLE_LIMIT=1000000 node dist/src/main.js &
npm run e2e:seguridad
```

| Script | Qué cubre |
|---|---|
| `seguridad-permisos.cjs` | Enumera **todas** las rutas leyendo los `@Permiso` y prueba cada una con los 8 roles, sin sesión y con tokens falsos (basura, firma ajena, expirado, `alg: none`). Los permisos de cada rol se leen de la base (`rol_permiso`). Detecta cualquier ruta sin protección |
| `fotos-dueno.cjs` (`npm run e2e:fotos`) | El dueño sube y quita fotos de **su** propiedad (al registrar o después) y el asesor las actualiza: archivo falso rechazado, otro cliente recibe 404, el asesor ajeno no puede, aviso al asesor con la primera foto, tope de 20 y bloqueo del dueño cuando la propiedad ya está publicada (27 comprobaciones). Usa tokens firmados con `JWT_SECRET` (no gasta el límite de login) y borra sus datos y archivos. Necesita el seed de desarrollo |
| `agenda-calendario.cjs` (`npm run e2e:agenda`) | Calendario mensual de la Agenda: `GET /agenda/visitas-rango` trae las visitas de un rango (de un asesor o de todos, con fecha, asesor, tipo y contacto), excluye las canceladas, valida el rango (máximo 62 días) y solo lo permite a la Secretaria; y las listas «por agendar» sin elegir asesor. Usa datos propios |
| `contacto-directo.cjs` (`npm run e2e:contacto`) | Contacto directo Cliente → Asesor: la solicitud nace confirmada y avisa al asesor, al cliente y a la Secretaria; agenda de visitas de clientes (sin traslapes, confirmar/reprogramar/cancelar, recordatorio al cliente); supervisión y reasignación del gerente (no con oferta activa ni visita agendada); ofertas sin espera; escalamiento a las 24 h y su reporte; y el escáner de avisos sobre lo que generó (86 comprobaciones). Crea clientes y propiedades de prueba y los borra |
| `documento-corregido.cjs` (`npm run e2e:documento`) | El flujo cuando Legal rechaza un documento: la propiedad queda En pausa, el asesor sube la versión **corregida** y reanuda, **Legal recibe un aviso** (uno solo, con enlace a esa propiedad) y la ve de nuevo (solo la versión nueva), la aprueba, y el gerente ve una fila por documento —la vigente— y no el rechazo viejo; con todo aprobado ya se publica (20 comprobaciones). Usa datos propios |
| `avisos-enlaces.cjs` (`npm run e2e:avisos`) | Revisa **todos** los avisos creados en los últimos `MINUTOS` (180 por defecto): ninguno sin enlace, y cada enlace lleva a una pantalla que el rol de su destinatario puede abrir (las reglas de `App.tsx`). Úsalo **después** de correr las fases 2 a 5: en una base nueva revisó 215 avisos de 42 tipos. Solo lee, no cambia nada |
| `sin-plaza.cjs` (`npm run e2e:sinplaza`) | Gerencia Comercial responde las propiedades registradas en ciudades **sin plaza**: las rechaza (el dueño recibe el aviso con dónde sí hay plaza y los rangos de venta y renta, y la ve «Rechazada») y ya no pueden asignarlas a una plaza (la ruta no existe). Comprueba permisos, mensajes, historial, que no se responda dos veces y que lo rechazado deje de escalarse. Calcula los rangos esperados desde la base; usa datos propios |
| `asesor-plaza.cjs` (`npm run e2e:asesor`) | Un asesor se muda de plaza (Mazatlán → Culiacán) cambiando solo `asesor.plaza_id`: lo ve el gerente de la plaza nueva y ya no el de la anterior, se le asignan casas de la plaza nueva y no de la anterior, y su ficha cuelga del gerente actual (14 comprobaciones). Usa a Daniela (sin casos abiertos) y la regresa a su plaza al terminar |
| `plaza-gerente.cjs` (`npm run e2e:plaza`) | El asesor pertenece a la **plaza**, no al gerente: comprueba que `asesor.gerente_id` ya no existe, que al intercambiar a los dos gerentes (un solo `UPDATE` en `plaza`) los asesores **no se mueven**, que cada gerente ve solo la plaza que ahora lleva y que avisos y archivos siguen al gerente actual de la plaza (15 comprobaciones). Los regresa a su plaza al terminar, aun si algo falla |
| `reasignacion-motivo.cjs` (`npm run e2e:reasignacion`) | Cambiar de asesor exige un motivo de la lista (vacaciones, incapacidad…; «otro» exige explicación); la primera asignación no lo pide; el motivo queda en el historial del gerente y **no llega al dueño**; el gerente de otra plaza recibe 403 (16 comprobaciones). Restaura la carga de los asesores y borra sus datos |
| `gerente-detalle.cjs` (`npm run e2e:gerente`) | El Gerente de Plaza abre la solicitud completa (dueño con contacto, datos, fotos, documentos, historial) y los casos de un asesor de **su** plaza. Comprueba que el gerente de otra plaza recibe 404, que asesor y cliente reciben 403, y que el gerente abre las fotos de una propiedad aún sin asesor (21 comprobaciones). Usa tokens firmados y borra sus datos |
| `roles-dinamicos.cjs` (`npm run e2e:roles`) | Crea un rol **solo en la base**, lo asigna, le agrega y quita permisos, lo desactiva y comprueba que no se borra con usuarios. Sin reiniciar el servidor (espera ~6 s entre pasos por la caché de permisos). No necesita datos previos |
| `seguridad-aislamiento.cjs` | Un asesor, un gerente de otra plaza y un cliente sin relación intentan tocar datos ajenos (IDOR) |
| `seguridad-http.mjs` | (contra `:3000`) cabeceras, CORS, errores sin fuga, entradas hostiles, rotación y reutilización de tokens, tiempo del login. Gasta ~11 logins/registros: corre sola |

## Tareas programadas
```bash
node test/e2e/tareas.cjs creditos|atrasos|pagos|ofertas|sinofertas|escalar|borradores|visitas|todas
```
Ejecuta la tarea real tres veces y muestra cuántos registros movió cada pasada: la primera debe mover algo y las demás `0`.

## Carga (RNF-02, RNF-07)
`carga.cjs` mide el buscador con 50 usuarios simultáneos, 40 ofertas simultáneas a una misma propiedad y 3 rondas de 8 aceptaciones simultáneas. **Requiere datos sintéticos** (5,000 propiedades publicadas y 40 compradores `carga1@sagi.test` …). El script no los crea ni los borra; usa:
```bash
docker exec -i sagi_mariadb mariadb -uroot -p"$DB_ROOT_PASSWORD" sagi < test/e2e/datos-carga.sql          # cargar
PORT=3001 THROTTLE_LIMIT=1000000 node dist/src/main.js &                                                    # servidor sin tope
node test/e2e/carga.cjs
docker exec -i sagi_mariadb mariadb -uroot -p"$DB_ROOT_PASSWORD" sagi < test/e2e/limpiar-datos-carga.sql   # BORRAR al terminar
```
Solo en una base de **desarrollo**.

Resultados de referencia (Mac de desarrollo, 5,010 propiedades): buscador p50 87 ms · p95 207 ms · p99 754 ms con 454 peticiones/s; ficha p95 40 ms; 40 ofertas simultáneas guardadas en 126 ms sin pérdidas ni duplicados.

## Accesibilidad
```bash
npm i --no-save puppeteer-core axe-core          # no modifica package.json
CHROME_PATH="/ruta/a/Chrome" node test/e2e/accesibilidad.cjs
```
`accesibilidad.cjs` corre **axe-core** (reglas WCAG 2.1 A y AA) en Chrome real, entrando por la interfaz con cada perfil, en escritorio y celular. `SOLO_RUTA=/notificaciones` audita una pantalla en todos los perfiles; `CUENTA_NUEVA=1` audita una cuenta recién registrada (estado vacío).

**Los hallazgos dependen de los datos.** Durante la Fase 6, una lista de avisos con elementos sin leer y el estado vacío de otra pantalla revelaron defectos que una cuenta con datos normales no mostraba: audita siempre también con `CUENTA_NUEVA=1`.

Lighthouse (`npx lighthouse http://localhost:4173/entrar`, sobre `npm run build && npx vite preview`) solo alcanza las páginas públicas. Resultado del login: accesibilidad 100, buenas prácticas 100, SEO 92, rendimiento 98 (celular) y 100 (escritorio).
