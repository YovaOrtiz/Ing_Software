# Roles y permisos en la base de datos

Un **rol** ya no es un valor fijo escrito en el código: es una **fila** de la tabla `rol`, y lo que puede hacer se guarda en `rol_permiso`. Se pueden **crear roles nuevos, cambiar sus permisos o moverlos entre usuarios solo con SQL**, sin programar ni reiniciar el servidor (los cambios se ven en unos 5 segundos).

## 1. El modelo

```
 usuario ──rol_id──► rol ◄──── rol_permiso ────► permiso
 (quién es)          (qué es)   (qué puede)       (capacidad concreta)
```

| Tabla | Qué guarda | Ejemplo |
|---|---|---|
| `rol` | `codigo` (estable), `nombre` (lo que se ve), `descripcion` (frase en el inicio), `de_sistema`, `activo` | `ASESOR`, «Asesor inmobiliario» |
| `permiso` | `codigo` y `descripcion` de una capacidad | `ofertas.gestionar` |
| `rol_permiso` | Qué permisos tiene cada rol | ASESOR → `ofertas.gestionar` |
| `usuario` | `rol_id`: a qué rol pertenece la persona | `asesor1@sagi.test` → ASESOR |

**Cómo se aplica:** cada ruta del backend pide un permiso (`@Permiso('ofertas.gestionar')`). El guardia busca en la base el rol de la persona y sus permisos (con una caché de 5 segundos) y deja pasar o responde 403. El frontend recibe los permisos en `/api/auth/yo` y arma con ellos el **menú, las rutas y las tarjetas del inicio**.

Reglas que garantiza la base:
- No se puede borrar un rol que todavía tiene usuarios (clave foránea).
- Un rol con `activo = 0` no deja entrar a sus usuarios (401).
- Un usuario con `activo = 0` tampoco.
- Los 8 roles originales están marcados `de_sistema = 1`.

## 2. Catálogo de permisos (20)

| Permiso | Qué abre |
|---|---|
| `propiedades.registrar` | Registrar su propiedad, borrador y seguimiento; subir y quitar las fotos de **su** propiedad mientras no esté publicada |
| `catalogo.consultar` | Buscar en el catálogo, ver fichas, búsquedas con alerta, «Mi actividad» |
| `contacto.solicitar` | Pedir que un asesor lo contacte |
| `ofertas.presentar` | Presentar ofertas y responder contraofertas |
| `plazas.resolver` | Responder las propiedades registradas en ciudades **sin plaza**: **solo rechazarlas** (con aviso al dueño; ya no se pueden asignar a una plaza). Lo tiene Gerencia Comercial |
| `plaza.administrar` | Ver la plaza, abrir la solicitud completa de cada propiedad y los casos de cada asesor de su plaza, y asignar o reasignar asesores |
| `solicitudes.confirmar` | **Supervisar** las solicitudes de contacto de los clientes de su plaza y **reasignar** al asesor (ya no hay que confirmarlas: llegan directo al asesor). El nombre del permiso se conserva por compatibilidad |
| `casos.atender` | Ver casos y visitas asignadas |
| `valoracion.gestionar` | Valorar, subir fotos y documentos, pausar, publicar y editar fichas |
| `interesados.atender` | Atender a los clientes interesados |
| `ofertas.gestionar` | Transmitir ofertas al dueño y registrar su decisión |
| `operaciones.gestionar` | Expediente, notario, formalización, posponer y cancelar |
| `creditos.gestionar` | Solicitar crédito hipotecario a la financiera (Credix u otra) |
| `agenda.gestionar` | Agendar y confirmar visitas de valoración |
| `legal.revisar` | Aprobar o rechazar documentos legales |
| `archivos.ver` | Abrir fotos y documentos a su alcance |
| `comisiones.consultar` | Consultar porcentajes de comisión |
| `comisiones.definir` | Cambiar los porcentajes de comisión |
| `reportes.ver` | Reportes de propiedades, operaciones e ingresos |
| `contratos.administrar` | Rentas administradas: cobros, pagos y atrasos |

Lista actualizada: `SELECT codigo, descripcion FROM permiso;` o `npm run rol:crear -- --permisos`.

## 3. Los 8 roles de sistema y sus permisos

| Rol | Permisos |
|---|---|
| `DUENO_CLIENTE` | propiedades.registrar, catalogo.consultar, contacto.solicitar, ofertas.presentar, archivos.ver |
| `ASESOR` | casos.atender, valoracion.gestionar, interesados.atender, ofertas.gestionar, operaciones.gestionar, creditos.gestionar, archivos.ver |
| `GERENTE_PLAZA` | plaza.administrar, solicitudes.confirmar, archivos.ver |
| `SECRETARIA` | agenda.gestionar |
| `AREA_LEGAL` | legal.revisar, archivos.ver |
| `GERENCIA_COMERCIAL` | comisiones.consultar, comisiones.definir, plazas.resolver, reportes.ver |
| `GERENCIA_ADMIN_PROPIEDADES` | contratos.administrar |
| `DIRECCION_GENERAL` | comisiones.consultar, reportes.ver |

La migración `008_roles_permisos.sql` reproduce **exactamente** el acceso que tenían las 78 rutas antes del cambio (verificado ruta por ruta).

## 4. Cómo hacerlo en vivo

Entra a la base:

```bash
cd db && set -a && . ./.env && set +a
docker exec -it sagi_mariadb mariadb -uroot -p"$DB_ROOT_PASSWORD" sagi
```

### Crear un rol nuevo y darle permisos

```sql
INSERT INTO rol (codigo, nombre, descripcion)
VALUES ('SUPERVISOR_LEGAL', 'Supervisor legal', 'Revisa documentos y consulta reportes');

INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id FROM rol r JOIN permiso p
 WHERE r.codigo = 'SUPERVISOR_LEGAL' AND p.codigo IN ('legal.revisar', 'archivos.ver', 'reportes.ver');
```

### Asignarlo a una persona

```sql
UPDATE usuario SET rol_id = (SELECT id FROM rol WHERE codigo = 'SUPERVISOR_LEGAL')
 WHERE correo = 'legal@sagi.test';
```

En unos 5 segundos esa cuenta ve el menú «Revisión» y «Reportes», y el servidor ya no le deja entrar a otras rutas. La persona puede seguir con la sesión abierta; si no ve el cambio, que recargue la página.

### Agregar o quitar un permiso a un rol

```sql
INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id FROM rol r JOIN permiso p WHERE r.codigo='SUPERVISOR_LEGAL' AND p.codigo='comisiones.consultar';

DELETE rp FROM rol_permiso rp JOIN rol r ON r.id=rp.rol_id JOIN permiso p ON p.id=rp.permiso_id
 WHERE r.codigo='SUPERVISOR_LEGAL' AND p.codigo='reportes.ver';
```

### Desactivar un rol o una cuenta

```sql
UPDATE rol SET activo = 0 WHERE codigo = 'SUPERVISOR_LEGAL';          -- nadie con ese rol puede entrar
UPDATE usuario SET activo = 0 WHERE correo = 'alguien@sagi.test';      -- una sola cuenta
```

### Con el script (hace lo mismo con validaciones)

```bash
cd backend && npm run build
node dist/src/scripts/crear-rol.js --listar
node dist/src/scripts/crear-rol.js --permisos
node dist/src/scripts/crear-rol.js --codigo SUPERVISOR_LEGAL --nombre "Supervisor legal" \
     --descripcion "Revisa documentos y consulta reportes" --permisos legal.revisar,archivos.ver,reportes.ver
node dist/src/scripts/crear-usuario.js --rol SUPERVISOR_LEGAL --correo ana@sagi.example
```

### Consultas útiles

```sql
-- Qué puede hacer cada rol
SELECT r.codigo, GROUP_CONCAT(p.codigo ORDER BY p.codigo) permisos
  FROM rol r LEFT JOIN rol_permiso rp ON rp.rol_id=r.id LEFT JOIN permiso p ON p.id=rp.permiso_id GROUP BY r.codigo;
-- Quién tiene qué rol
SELECT u.correo, r.codigo FROM usuario u JOIN rol r ON r.id=u.rol_id ORDER BY r.codigo, u.correo;
```

## 5. Lo que hay que saber (límites honestos)

1. **Un permiso abre rutas y pantallas, no crea identidad.** Los permisos que trabajan sobre datos personales (`casos.atender`, `valoracion.gestionar`, `interesados.atender`, `plaza.administrar`, `agenda.gestionar`, `propiedades.registrar`) exigen además que la cuenta tenga su **fila de perfil** (`asesor`, `gerente_plaza`, `secretaria`, `cliente`). Un rol nuevo con esos permisos sobre una cuenta sin perfil verá las pantallas, pero el servidor le responderá 403 con «Tu cuenta no tiene perfil de asesor» (o de cliente, según el caso). Los permisos de consulta o revisión (`legal.revisar`, `reportes.ver`, `comisiones.*`, `contratos.administrar`, `archivos.ver`) funcionan con cualquier cuenta.
2. **Los permisos son un catálogo cerrado.** Un permiso nuevo (una capacidad que el sistema no tiene) **sí requiere programar**: la ruta del backend debe pedirlo (`@Permiso('...')`) y el frontend mostrarlo. Lo que se puede hacer sin programar es combinar los 19 existentes en roles nuevos.
3. **Los avisos automáticos** (escalamientos, recordatorios) se mandan por código de rol (`AREA_LEGAL`, `GERENCIA_COMERCIAL`…). Un rol nuevo no los recibe aunque tenga permisos equivalentes.
4. **Los 8 roles de sistema** pueden editarse con SQL, pero conviene no hacerlo: el sistema y las pruebas los esperan tal cual. Crea roles nuevos en lugar de modificar esos.
5. **La caché dura 5 segundos** (`PERMISOS_CACHE_MS`). No es un fallo si el cambio tarda ese tiempo.

## 6. Cómo se comprueba

| Prueba | Qué demuestra |
|---|---|
| `npm run e2e:roles` | Crea un rol en la base, lo asigna, le agrega y le quita permisos, lo desactiva y confirma que no se puede borrar con usuarios. Todo sin reiniciar. |
| `npm run e2e:seguridad` | 87 rutas × 8 roles × tokens falsos (1066 comprobaciones): cada rol pasa solo donde su fila de `rol_permiso` lo permite. |
