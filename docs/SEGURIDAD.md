# SAGI · Revisión de seguridad (Fase 6)

Revisión contra el OWASP Top 10 (2021) hecha el 25 de noviembre de 2026. Cada afirmación indica **cómo se comprobó**. Lo que no se pudo comprobar está en la sección «Lo que no se verificó».

Las pruebas viven en `backend/test/e2e/` (ver su `README.md`) y se pueden repetir.

## Resumen

| # | Riesgo | Estado | Evidencia principal |
|---|---|---|---|
| A01 | Control de acceso roto | ✅ Sin hallazgos abiertos | Matriz automática: **87 rutas × 8 roles + 5 tipos de token falso = 1066 comprobaciones, 0 fallos**. Aislamiento entre usuarios del mismo rol: **29 casos, 0 fallos** |
| A02 | Fallos criptográficos | ✅ con riesgos residuales | argon2id, tokens hasheados, JWT con algoritmo fijo, secretos validados al arrancar |
| A03 | Inyección | ✅ | Consultas parametrizadas, validación con lista blanca, 7 entradas hostiles probadas |
| A04 | Diseño inseguro | ✅ | Invariantes de negocio respaldados por la base de datos; 10 carreras y 3 rondas de 8 contendientes sin un solo 500 |
| A05 | Configuración incorrecta | ✅ | Usuario de base con permisos mínimos probado con el sistema completo; CSP verificada en navegador real |
| A06 | Componentes vulnerables | ⚠️ 1 aceptado | `npm audit`: frontend 0; backend 4 altos **solo en la CLI de Prisma, que ya no está en la imagen de producción** |
| A07 | Fallas de autenticación | ⚠️ riesgos residuales | Rotación y detección de reutilización probadas; bloqueo por intentos; sin segundo factor |
| A08 | Integridad de software y datos | ✅ | `package-lock.json` + `npm ci`; migraciones con suma de control; respaldos con SHA-256 |
| A09 | Registro y monitoreo | ⚠️ parcial | Bitácora de accesos y de estatus; **sin alertas ni log centralizado** |
| A10 | SSRF | ✅ No aplica hoy | El servidor no consulta direcciones que escriba el usuario |

## Hallazgos de esta revisión (todos corregidos)

| Gravedad | Hallazgo | Corrección |
|---|---|---|
| Alta | El evento `ACCESO_DOCUMENTO` existía en la bitácora pero **nunca se escribía**: no había rastro de quién abría documentos legales o financieros, aunque `PROYECTO.md` §8 lo promete | Cada apertura de documento queda en `bitacora_acceso` (usuario, IP, documento y rol) |
| Alta | La aplicación corría con `ALL PRIVILEGES` sobre la base: una inyección o un bug podía alterar o borrar tablas | `db/crear-usuario-app.sh` crea un usuario solo con `SELECT/INSERT/UPDATE/DELETE`. **Se probó con el sistema completo**: Fase 4 (92/92) y Fase 5 (58/58) pasan con ese usuario, y la base rechaza `ALTER`, `DROP` y `CREATE` |
| Alta | El seed de desarrollo crea 8 cuentas con una contraseña **publicada en el README**, y nada impedía correrlo en producción | Se niega a correr con `NODE_ENV=production` salvo autorización explícita y contraseña propia (probado) |
| Alta | Sin `APP_URL`, CORS quedaba abierto a cualquier origen | El servidor **no arranca** sin `APP_URL`; en producción exige https, `JWT_SECRET` de 32+ caracteres y que no sea el de ejemplo |
| Media | Detrás de un proxy, la IP registrada y el límite de intentos verían siempre la IP del proxy; y un `TRUST_PROXY` mal puesto permite falsearla | `TRUST_PROXY` explícito. **Probado**: con `X-Forwarded-For: 9.9.9.9` la bitácora registra la IP real |
| Media | El login tardaba distinto si el correo existía o no (permite descubrir cuentas) | Siempre se verifica un hash (el real o uno de relleno). **Medido**: 40 ms existente / 41 ms inexistente |
| Media | El token de acceso no fijaba el algoritmo | `HS256` fijo al firmar y al verificar (se rechaza `alg: none`, probado) |
| Media | La imagen de producción traía la CLI de Prisma, `effect`, `deepmerge-ts` y `typescript` (los paquetes del hallazgo de `npm audit`) | Se excluyen de la imagen (339 MB → 182 MB) y la construcción verifica que el cliente de Prisma sigue funcionando |
| Media | No existía forma de **cambiar la contraseña** ni de **crear cuentas internas** en producción | `Mi cuenta` (cierra las demás sesiones al cambiarla) y `crear-usuario.js` (contraseña aleatoria mostrada una sola vez) |
| Baja | `npm run start:prod` apuntaba a `dist/main`, que no existe | Corregido a `dist/src/main` |
| Baja | nginx duplicaba cabeceras de seguridad en `/api/` con valores contradictorios (`X-Frame-Options: SAMEORIGIN` y `DENY`) | nginx ya no las agrega ahí |
| Baja | La política CSP reportaba `eval` por una sonda de zod | zod en modo `jitless`, cargado antes que los esquemas |

## Evidencia por riesgo

### A01 · Control de acceso
- **Matriz automática de rutas** (`seguridad-permisos.cjs`): enumera todas las rutas del backend leyendo los decoradores, y prueba cada una con los 8 roles, sin sesión, con token basura, con firma ajena, expirado y con `alg: none`. Resultado: 87 rutas, 82 protegidas; las 5 públicas son exactamente registro, login, refresh, logout y `GET /api/salud` (que no devuelve datos). Las únicas rutas sin restricción de rol son los avisos, el perfil propio y el cambio de contraseña propio (que exige la contraseña actual); todas actúan solo sobre el usuario del token.
- **Motivo de un cambio de asesor** (vacaciones, incapacidad…): puede ser un dato personal del asesor. Se guarda en una columna aparte (`cambio_estatus.motivo_interno`, migración 009) que solo devuelve la ficha del Gerente de Plaza; el endpoint del dueño no la selecciona (comprobado con `e2e:reasignacion`: el dueño no la recibe).
- **Aislamiento entre usuarios** (`seguridad-aislamiento.cjs`): un asesor, un gerente de otra plaza y un cliente sin relación intentan leer o modificar operaciones, ofertas, créditos, propiedades y documentos ajenos. 29 de 29 responden 403/404.
- **Restricción 2.4**: el catálogo no expone dirección exacta ni datos del dueño (probado en las pruebas de la Fase 3).
- **Documentos**: los de una oferta (datos financieros del cliente) los ven solo quien la presentó, el Asesor y su Gerente; ni el dueño ni el Área Legal. Los del expediente de una operación, además el Área Legal y las dos partes. Probado.

### A02 · Criptografía
- Contraseñas con **argon2id**. Tokens de sesión (refresh) aleatorios de 48 bytes, guardados **solo como SHA-256**, rotativos; reutilizar uno ya usado cierra todas las sesiones del usuario (probado).
- Cookie de sesión, verificada en el navegador contra el stack de producción: `HttpOnly; Secure; SameSite=Strict; Path=/api/auth`. El token de acceso vive solo en memoria (no hay `localStorage` con tokens).
- Los respaldos se escriben con permisos `600`. **Residual**: la base y los archivos subidos **no están cifrados en reposo**; conviene cifrar el disco/volumen y los respaldos fuera del servidor.

### A03 · Inyección
- Prisma parametriza todo; las 4 consultas SQL directas usan plantillas etiquetadas (parametrizadas).
- `ValidationPipe` con lista blanca: un campo desconocido responde 400.
- Probado contra el catálogo: `' OR 1=1 --`, `'; DROP TABLE propiedad;--`, byte nulo, comilla en enumeraciones, `1e999`, página negativa y gigante → todas 200 o 400, y el catálogo sigue funcionando.
- Archivos: se valida el **contenido real** (firma del archivo), no la extensión ni el tipo declarado; nombre aleatorio; ruta con `basename`. Un ejecutable disfrazado de PDF se rechaza (probado en 5 puntos de subida, entre ellos la foto que sube el dueño).
- Frontend: sin `dangerouslySetInnerHTML`, `eval` ni `innerHTML`.

### A04 · Diseño
- Las reglas que no pueden fallar bajo concurrencia **tienen respaldo en la base de datos** (restricciones únicas y columnas generadas): una visita por horario, una solicitud de contacto por cliente y propiedad, una oferta activa por cliente y una aceptada por propiedad, una solicitud de crédito en trámite y una aprobada por operación.
- Las transiciones son atómicas (`UPDATE … WHERE estatus = …`) y los deadlocks se reintentan. Se encontró y corrigió un 500 intermitente; luego **10 carreras de 2 contendientes y 3 rondas de 8 contendientes** dieron siempre exactamente un ganador.
- **Residual** (decisión de diseño): el registro público responde «ese correo ya está registrado», lo que permite saber si un correo tiene cuenta. Es un compromiso de usabilidad habitual; el login sí es uniforme.

### A05 · Configuración
- `helmet` en la API; nginx agrega CSP estricta, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy` y `Cross-Origin-Opener-Policy`.
- **CSP verificada en Chrome real** contra el stack de producción: cero violaciones en el recorrido completo (login, catálogo, asistente de registro, cambio de contraseña).
- CORS: un solo origen. Un origen ajeno recibe el origen de la aplicación, que su navegador no puede usar (verificado).
- Cuerpo de 13 MB → 413 en nginx; 200 KB de JSON → 413 en el backend.
- Errores sin rastro interno (JSON roto → 400, ruta inexistente → 404).
- En producción la base y el backend **no publican puertos**; solo `web`.

### A06 · Componentes
- Frontend: `npm audit` → 0 vulnerabilidades.
- Backend: 4 altos (`prisma`, `@prisma/config`, `effect` ReDoS, `deepmerge-ts`), todos de la **CLI de Prisma**, que solo se usa al compilar. **Ya no están en la imagen de producción** (verificado dentro de la imagen). `npm audit` del repositorio los seguirá listando mientras Prisma no publique una versión corregida sin cambio mayor; el CI lo reporta sin bloquear.

### A07 · Autenticación
- Mínimo 10 caracteres. Límites: login 10/min y registro 5/min por IP, y bloqueo de la cuenta tras 5 fallos en 15 minutos. Ambos se probaron contra el stack de producción. El límite por IP **resiste la suplantación**: 13 intentos, cada uno con una `X-Forwarded-For` distinta y un correo distinto → 10 pasan y 3 reciben 429. El bloqueo por cuenta se activó tras 5 fallos al mismo correo.
- **Residual**: el bloqueo por cuenta permite que alguien deje fuera a un usuario a propósito (negación de servicio dirigida). Se acepta a cambio de frenar el ataque de fuerza bruta.
- **Residual**: sin segundo factor de autenticación ni recuperación de contraseña olvidada (hoy solo la cambia quien ya entró; las cuentas internas las restablece SAGI creándolas de nuevo).
- **Residual**: un usuario desactivado conserva su token de acceso hasta 15 minutos (no existe aún la función de desactivar cuentas).

### A08 · Integridad
- `npm ci` con `package-lock.json`; el ejecutor de migraciones guarda la suma de control de cada una y **se niega a continuar si una ya aplicada fue editada** (probado).
- Los respaldos llevan SHA-256 y `restaurar.sh` se niega a usar uno alterado (probado).

### A09 · Registro y monitoreo
- `bitacora_acceso`: inicios de sesión correctos y fallidos, cierres de sesión y **accesos a documentos**. `cambio_estatus` e `historial_edicion` para propiedades.
- **Residual**: no hay alertas (por ejemplo, picos de fallos de login) ni envío a un sistema central de logs; los errores de autorización (403) no se registran.

### A10 · SSRF
El servidor no hace peticiones a direcciones elegidas por el usuario. Las financieras son simuladas; al integrar una real, su URL debe salir solo de la configuración.

## Lo que no se verificó

- **HTTPS**: la verificación se hizo por HTTP en local. Las cookies `Secure` funcionan en `localhost`, pero el certificado, HSTS efectivo y la configuración del terminador TLS dependen del servidor real.
- **Visor de PDF bajo la CSP**: la política permite `frame-src blob:`, pero el navegador sin interfaz usado en las pruebas no muestra PDF; conviene revisarlo a mano en el despliegue.
- **Antivirus**: los archivos subidos se validan por tipo real y tamaño, pero **no se escanean en busca de malware**.
- **Carga con muchos más datos**: se midió con 5,010 propiedades y 50 usuarios simultáneos, no con volúmenes de años.
- **Pruebas de penetración externas** y revisión por un tercero.

## Antes de publicar (lista)

1. Generar secretos nuevos y largos (`openssl rand -base64 48`) y completar `.env.produccion`.
2. Poner un terminador HTTPS delante y ajustar `TRUST_PROXY` al número real de proxies.
3. Crear las cuentas internas con `crear-usuario.js` y entregar las contraseñas por un canal seguro; pedir que las cambien en **Mi cuenta**.
4. Programar `db/respaldo.sh` a diario, copiar los respaldos **fuera del servidor** y correr `db/verificar-respaldo.sh` periódicamente.
5. Cifrar en reposo el disco o volumen de la base y de los archivos subidos.
6. Revisar a mano el visor de documentos PDF en el navegador del despliegue.
7. Definir quién recibe y revisa la bitácora de accesos.
