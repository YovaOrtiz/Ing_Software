# SAGI — Sistema de Administración y Gestión Inmobiliaria

**Cliente:** SAGI Inmobiliaria (la inmobiliaria). **Credix** es la financiera del grupo y solo interviene cuando el comprador no tiene el capital completo (crédito hipotecario, `CredixSofom`).
**Tipo de producto:** Aplicación web responsive (PWA) para captación, publicación y gestión de propiedades en venta y renta.
**Fuentes:** Especificación de Requisitos (IEEE 830) y Documento de Diseño (diagramas de interacción, clases, interfaces y base de datos).
**Script de base de datos:** `db/sagi_bd.sql` (MariaDB).

---

## Contenido

1. [Resumen ejecutivo](#1-resumen-ejecutivo)
2. [Alcance y casos de uso](#2-alcance-y-casos-de-uso)
3. [Roles de usuario](#3-roles-de-usuario)
4. [Reglas de negocio](#4-reglas-de-negocio)
5. [Stack tecnológico](#5-stack-tecnológico)
6. [Arquitectura](#6-arquitectura)
7. [Experiencia de usuario: una app intuitiva para todos](#7-experiencia-de-usuario-una-app-intuitiva-para-todos)
8. [Seguridad](#8-seguridad)
9. [Base de datos](#9-base-de-datos)
10. [Operaciones del sistema y pantallas](#10-operaciones-del-sistema-y-pantallas)
11. [Requisitos](#11-requisitos)
12. [Plan de trabajo por fases](#12-plan-de-trabajo-por-fases)
13. [Calidad, pruebas y entrega](#13-calidad-pruebas-y-entrega)
14. [Estructura del repositorio y entorno](#14-estructura-del-repositorio-y-entorno)
15. [Riesgos y temas abiertos](#15-riesgos-y-temas-abiertos)
16. [Decisiones](#16-decisiones)
17. [Matriz de trazabilidad](#17-matriz-de-trazabilidad)
18. [Apéndice: enumeraciones](#18-apéndice-enumeraciones)

---

## 1. Resumen ejecutivo

SAGI centraliza el proceso inmobiliario de SAGI. Un **Dueño** registra su propiedad para vender o rentar; el **Gerente de Plaza** asigna un **Asesor**; el Asesor valora y publica la propiedad con validación del **Área Legal**; los **Clientes** buscan, solicitan contacto, visitan y presentan ofertas; y el Asesor lleva la negociación hasta la **formalización ante Notario**, con registro de pago, comisión del Asesor y porcentaje de SAGI. Se conecta con **CredixSofom** para créditos hipotecarios.

**Objetivos del producto**

- Que un Dueño pueda registrar su propiedad y seguir su caso sin conocimientos técnicos.
- Que un Cliente encuentre una propiedad y contacte a un Asesor en pocos pasos.
- Que el personal de SAGI (Asesor, Gerente, Secretaria, Área Legal) trabaje sin traslapes ni pérdida de información.
- Que cada cambio de estatus y cada reasignación quede registrado.

**Principio rector:** *simple para quien lo usa de vez en cuando (Dueño y Cliente), eficiente para quien lo usa todo el día (personal de SAGI).*

---

## 2. Alcance y casos de uso

| CU | Descripción |
|---|---|
| CU-01 | Dueño quiere **vender** su propiedad |
| CU-02 | Dueño quiere **rentar** su propiedad, con o sin administración de SAGI |
| CU-03 | Cliente quiere **comprar** una propiedad (con crédito hipotecario opcional) |
| CU-04 | Cliente quiere **rentar** una propiedad |

**Flujo del Dueño (CU-01 / CU-02, 13 pasos):** registro → aviso al Gerente de Plaza → asignación de Asesor → aviso al Asesor → contacto → cita (Secretaria) → visita y valoración + validación legal → publicación → oferta del Cliente → presentación al Dueño → decisión (aceptar / rechazar / contraoferta) → integración del expediente → formalización ante Notario → cierre y comisiones.

**Flujo del Cliente (CU-03 / CU-04, 13 pasos):** registro y búsqueda con filtros → solicitud de contacto sobre una propiedad → **directo al Asesor de la propiedad** (aviso inmediato al Asesor, al Cliente y a la Secretaria; el Gerente solo supervisa y puede reasignar) → contacto con el Cliente → cita (Secretaria, `VISITA_CLIENTE`) con confirmación → visita acompañada → oferta de compra o solicitud de renta (con documentos) → el Asesor la transmite al Dueño → decisión → integración del expediente (y crédito hipotecario si aplica) → formalización ante Notario y cierre.

**Fuera de alcance:** firma 100 % digital sin Notario; evaluación crediticia interna de CredixSofom (solo se integra por interfaz); valoración automática con IA y panel de analítica (posibles fases futuras).

---

## 3. Roles de usuario

| Rol | Quién es | Frecuencia | Pantallas | Alta de cuenta |
|---|---|---|---|---|
| `DUENO_CLIENTE` | Dueño y/o Cliente (puede ser ambos) | Ocasional | IU-01 a IU-05 | Pública |
| `ASESOR` | Actor principal de los 4 CU | Diaria | IU-08, 10, 11 | La crea SAGI |
| `GERENTE_PLAZA` | Responsable de una plaza; asigna asesores | Frecuente | IU-06 | La crea SAGI |
| `SECRETARIA` | Agenda citas y organiza expedientes | Frecuente | IU-07 | La crea SAGI |
| `AREA_LEGAL` | Valida documentación legal | Frecuente | IU-09 | La crea SAGI |
| `GERENCIA_COMERCIAL` | Recibe escalamientos y reportes | Ocasional | Sin pantalla (notificaciones) | La crea SAGI |
| `GERENCIA_ADMIN_PROPIEDADES` | Monitorea rentas con administración | Ocasional | Sin pantalla (notificaciones) | La crea SAGI |
| `DIRECCION_GENERAL` | Consulta reportes e ingresos | Ocasional | Sin pantalla | La crea SAGI |

---

## 4. Reglas de negocio

**Restricciones del sistema**

- El contacto Cliente ↔ Dueño siempre lo media el Asesor. **Ninguna pantalla muestra datos del Dueño al Cliente ni al revés.**
- Toda asignación de Asesor pasa primero por el Gerente de Plaza de la plaza de la propiedad.
- El cierre exige firma presencial ante Notario; el sistema solo **registra** la formalización.
- Se cumple la normativa de protección de datos personales.

**Reglas de flujo**

| Regla | Comportamiento |
|---|---|
| Registro abandonado | Se guarda como borrador y se recuerda a las 24 h |
| Ciudad sin plaza | Se escala a Gerencia Comercial |
| Gerente sin asignar en 24 h | Se escala a Gerencia Comercial |
| Asesor rechaza el caso | Regresa al Gerente para reasignar |
| Solicitud de contacto de un Cliente | Va **directo al Asesor de la propiedad** (aviso inmediato); también se avisa al Cliente (quién es su asesor y su teléfono) y a la Secretaria («Cliente por agendar»). El Gerente supervisa y puede reasignar; a las 24 h sin visita agendada se le avisa una vez |
| Cita agendada o reprogramada | Se envía confirmación y recordatorio al Dueño o Cliente |
| Sin asesor disponible | Se asigna el de menor carga o se pide apoyo a otra plaza |
| Documento legal rechazado, o propiedad no habitable (renta) | La propiedad pasa a `EN_PAUSA` con el motivo registrado |
| Publicar | Solo si todos los documentos están `APROBADO` |
| Edición de publicación | Se conserva el historial de cambios |
| Propiedad sin ofertas por tiempo prolongado | Aviso al Asesor y al Gerente (ej. 60 días) |
| Cliente desiste | La propiedad regresa a `PUBLICADA` |
| Oferta de renta | No se envía si faltan documentos o referencias (RNF-03) |
| Ofertas simultáneas | Se listan ordenadas por monto |
| Oferta aceptada | La propiedad pasa a `EN_NEGOCIACION` y se notifica la respuesta al Cliente |
| Oferta rechazada | Se notifica al Cliente; la propiedad sigue publicada |
| Dueño sin responder a una oferta en el plazo definido | Recordatorio al Asesor para dar seguimiento (ext. 10a) |
| Contraoferta | Reinicia el ciclo de negociación |
| Crédito rechazado | Se cancela, se paga de contado o se hace nueva solicitud |
| Pago no completado | Se pospone el cierre y se avisa al Gerente |
| Notario detecta irregularidad | Se pospone el cierre |
| Renta con administración | Cobro mensual programado; atraso alerta al Asesor y a Gerencia de Admin. de Propiedades |

---

## 5. Stack tecnológico

| Capa | Tecnología | Motivo |
|---|---|---|
| Base de datos | **MariaDB 10.11** (definida por el equipo) | El script ya está diseñado y probado para ella |
| Backend | **Node.js + TypeScript + NestJS** | Su estructura (controladores, servicios, repositorios) coincide con el diseño de clases |
| Acceso a datos | **Prisma** | Lee el esquema existente (`prisma db pull`) sin reescribir tablas |
| Frontend | **React + Vite + TypeScript** | Ligero y sin renderizado en servidor innecesario |
| Estilos y componentes | **Tailwind CSS + shadcn/ui** | Componentes accesibles y consistentes |
| Datos en cliente | **TanStack Query**, **React Router** | Caché, estados de carga y rutas por rol |
| Formularios | **React Hook Form + Zod** | Validación clara y mensajes en línea |
| Móvil | **PWA** (`vite-plugin-pwa`) | Cumple RNF-05 sin mantener una app aparte |
| Autenticación | **JWT corto + refresh token en cookie httpOnly**, **argon2** | Ver sección 8 |
| Tareas programadas | `@nestjs/schedule` | Recordatorios, escalamientos, cobros |
| Entorno | **Docker Compose** (MariaDB) | Mismo entorno para todo el equipo |
| Pruebas | Jest (backend), Vitest + Testing Library (frontend), Playwright (flujos) | |

> La base de datos **no cambia**: Prisma es solo el intermediario. Las vistas (`v_*`) se consultan con SQL directo porque Prisma no las modela bien.

**Alternativa válida:** si el equipo domina otro lenguaje (PHP/Laravel, Java/Spring, Python/Django), usarlo puede ser más rápido. La arquitectura y la base de datos no cambian.

---

## 6. Arquitectura

```
React (PWA)  →  API REST (NestJS)  →  Prisma  →  MariaDB
                 │
                 ├─ Controladores:  ControladorPropiedad (CU-01/02)
                 │                  ControladorOperacion (CU-03/04)
                 ├─ Dominio:        entidades con lógica experta
                 ├─ Servicios:      CatalogoPropiedades, ServicioNotificaciones
                 ├─ Adaptador:      AdaptadorFinanciera (CredixSofom | externa)
                 └─ Tareas:         recordatorios, escalamientos, cobros
```

**Patrones aplicados (GRASP)**

| Patrón | Aplicación |
|---|---|
| Controlador | Un controlador por grupo de casos de uso |
| Creador | Cliente crea Propiedad; Propiedad crea Fotografía, Documento, SolicitudContacto y Oferta; Oferta crea Operación; Operación crea Comisión y PagoRenta |
| Experto | `Propiedad.documentacionEnRegla()`, `Propiedad.cumple(criterios)`, `Asesor.tieneTraslape()`, `Operacion.generarComisiones()` |
| Fabricación pura | `CatalogoPropiedades`, `ServicioNotificaciones` |
| Indirección | `AdaptadorFinanciera` oculta si la financiera es CredixSofom o externa |
| Bajo acoplamiento | La interfaz solo conoce a los controladores |

**Clases del dominio:** SAGI, Persona (→ Cliente, AsesorInmobiliario, GerentePlaza, Secretaria), Usuario, Plaza, Propiedad, Fotografia, Documento, CambioEstatus, Visita, SolicitudContacto, BusquedaGuardada, CriteriosBusqueda, Oferta, Operacion (→ OperacionVenta, OperacionArrendamiento), Comision, PagoRenta, SolicitudCredito, InstitucionFinanciera, Notario, más controladores, servicios y adaptador. `configuracion_comision` es una tabla de parámetros que el dominio lee, no una clase del diseño.

**Parámetros configurables (no fijos en código):** porcentajes de comisión, carga máxima por asesor, días sin ofertas para avisar, perfil mínimo de ingresos en renta.

---

## 7. Experiencia de usuario: una app intuitiva para todos

SAGI lo usan desde una persona mayor que vende su casa por primera vez hasta una secretaria que agenda 30 citas al día. El diseño debe servir a ambos extremos.

### 7.1 Principios

1. **Una tarea por pantalla.** Cada pantalla de Dueño y Cliente tiene un solo objetivo y un solo botón principal.
2. **Lenguaje de la gente, no del sistema.** Se evitan términos internos como «operación», «estatus» o «expediente» en las pantallas públicas.
3. **Siempre decir qué sigue.** Cada pantalla responde: *¿dónde estoy? ¿qué hago ahora? ¿qué pasa después?*
4. **Prevenir antes que corregir.** Se bloquea la acción incorrecta y se explica por qué.
5. **Tolerancia a errores.** Todo se puede corregir, se guardan borradores, se confirma lo irreversible.
6. **Misma lógica en todas partes.** Mismos colores, iconos, botones y textos para la misma acción.

### 7.2 Recomendaciones por tipo de usuario

| Usuario | Perfil | Qué hacer |
|---|---|---|
| **Dueño** | No técnico, ocasional | Asistente de registro paso a paso (1 tema por paso), **línea de progreso** del caso tipo «seguimiento de paquete», guardado automático de borrador, explicaciones breves junto a cada campo, ayuda de contacto visible |
| **Cliente** | No técnico, desde el celular | Diseño **móvil primero**, fotos grandes, filtros simples (los 3 más usados a la vista, el resto en «Más filtros»), guardar búsquedas (favoritos, después del MVP), botón fijo «Contactar al asesor» |
| **Asesor** | Uso diario | Panel con **«Lo que sigue»** (tareas pendientes ordenadas por urgencia), acciones en un clic, plantillas de mensajes (después del MVP) |
| **Gerente de Plaza** | Decide rápido | Tabla de solicitudes con **semáforo** (verde < 12 h, amarillo < 24 h, rojo > 24 h) y la carga de cada asesor junto a la acción «Asignar»; vista de seguimiento del estatus y avance de su plaza |
| **Secretaria** | Muchas citas | Calendario con arrastrar y soltar, **traslapes marcados en rojo al instante**, vista día/semana |
| **Área Legal** | Revisa documentos | Visor de documento junto al formulario aprobar/rechazar; el rechazo exige observaciones con motivos predefinidos |

### 7.3 Patrones concretos

**Claridad**
- **Línea de tiempo del caso** para el Dueño y el Cliente: *Registrada → Asesor asignado → Valoración → Publicada → En negociación → Cierre*. Los nombres técnicos de estatus se traducen (por ejemplo `EN_PAUSA` → «En pausa», con el motivo visible).
- Botones con verbos claros: «Enviar mi oferta», «Agendar visita». Nunca «Aceptar» o «OK» sueltos.
- Un solo botón principal por pantalla; los secundarios con menos peso visual.

**Formularios**
- Etiquetas siempre visibles (no solo *placeholder*), mensajes de error **junto al campo** y en lenguaje claro: «Escribe un teléfono de 10 dígitos», no «Valor inválido».
- Validación al salir del campo, no mientras se teclea.
- Teclado adecuado en móvil (numérico para teléfono y monto) y autocompletado.
- Montos con formato `$1,250,000 MXN`; fechas en español (`24 nov 2026`).
- Subida de fotos y documentos con vista previa, arrastrar y soltar, y cámara directa en móvil.

**Bloqueos que explican**
- Un botón deshabilitado siempre muestra el motivo: *«Publicar: faltan 2 documentos por aprobar»*, *«Horario ocupado: el asesor ya tiene una visita a las 10:00»*.
- Esto aplica a las reglas de RF-15 (traslape), RNF-03 (documentos incompletos) y a la publicación sin documentos aprobados.

**Estados del sistema**
- **Cargando:** esqueletos (*skeletons*) en lugar de pantallas en blanco.
- **Vacío:** mensaje útil con acción («Aún no tienes propiedades. Registra la primera»).
- **Éxito:** confirmación clara con el siguiente paso.
- **Error:** qué pasó, qué hacer y cómo pedir ayuda; nunca códigos técnicos.

**Notificaciones**
- Mensajes cortos y en lenguaje cotidiano: «Tu propiedad ya tiene asesor: Laura Pérez te contactará hoy».
- Notificaciones por correo y dentro de la app con indicador de no leídas. La elección de canal preferido queda para después del MVP.

### 7.4 Accesibilidad (meta: WCAG 2.2 nivel AA)

- Contraste mínimo 4.5:1 en textos; no usar solo el color para comunicar (semáforo con icono y texto).
- Texto base de **16 px o más**; botón táctil mínimo de **44×44 px**.
- Navegación completa con teclado, foco visible, etiquetas ARIA correctas (shadcn/ui ya las incluye).
- Respeto de «reducir movimiento» y zoom hasta 200 % sin romper el diseño.
- Textos alternativos en fotos de propiedades.
- Idioma `es-MX` en toda la interfaz.

### 7.5 Sistema de diseño

- **Tokens** (colores, tipografía, espaciado, radios) definidos una sola vez en Tailwind.
- Tipografía legible (por ejemplo Inter), una paleta sobria con un color de acento para la acción principal y colores de estado (éxito, aviso, error).
- Biblioteca de componentes compartida: botón, campo, tarjeta de propiedad, tabla, calendario, línea de tiempo, insignia de estatus, diálogo de confirmación.
- Modo claro, con modo oscuro opcional más adelante.
- Diseño **móvil primero** para Dueño y Cliente; **escritorio primero** para personal de SAGI (tablas y calendario).

### 7.6 Cómo validarlo

- **Prueba de usabilidad** con 3–5 personas reales por tipo de usuario (Dueño, Cliente, Asesor) al terminar las Fases 1, 3 y 4. Tareas ejemplo: «registra tu casa para venta», «encuentra una renta de hasta $12,000 y pide contacto».
- **Métricas objetivo:** el Dueño completa el registro en menos de 5 minutos sin ayuda; el Cliente solicita contacto en menos de 2 minutos; cero consultas de «¿qué sigue?» en las pruebas.
- Auditoría con Lighthouse y axe (accesibilidad) en cada fase.

---

## 8. Seguridad

La plataforma maneja datos personales y documentos legales (RNF-06). La seguridad se construye desde la Fase 0.

| Área | Medida |
|---|---|
| **Contraseñas** | Hash con **argon2**; política mínima de longitud; nunca se guarda ni se registra la contraseña en claro |
| **Sesión** | JWT de vida corta (~15 min) + refresh token rotativo en cookie `httpOnly`, `Secure`, `SameSite`; cierre de sesión que invalida el token (tabla `refresh_token`, migración 001) |
| **Autorización** | Control por rol (RBAC) con *guards* en el servidor **y** validación de pertenencia del dato: el Dueño solo ve sus propiedades, el Gerente solo su plaza, el Asesor solo sus casos |
| **Restricción 2.4** | El Cliente solo consulta `v_catalogo_publico`; ninguna respuesta de API expone datos del Dueño al Cliente ni al revés |
| **Validación** | Todas las entradas con Zod / class-validator; consultas parametrizadas (Prisma) contra inyección SQL |
| **Archivos** | Documentos legales en almacenamiento **privado**, con URLs firmadas temporales; validar tipo y tamaño; nombres de archivo aleatorios |
| **Transporte** | HTTPS obligatorio, `helmet` para cabeceras, CORS restringido al dominio de la app |
| **Abuso** | *Rate limiting* en login y registro; bloqueo temporal tras intentos fallidos (registrados en `bitacora_acceso`) |
| **Secretos** | Solo en `.env`, fuera de git; `.env.example` sin valores reales |
| **Auditoría** | `cambio_estatus` para propiedades y reasignaciones (RNF-01); además `bitacora_acceso` (inicios de sesión y accesos a documentos, migración 001) |
| **Datos personales** | Mínimo necesario, aviso de privacidad, cuentas internas creadas solo por SAGI |
| **Dependencias** | `npm audit` en CI, actualizaciones periódicas |
| **Respaldos** | Respaldo diario de la base de datos y prueba de restauración |
| **Base de datos** | Usuario de aplicación con permisos mínimos (no `root`) |

**Lista de verificación de seguridad (OWASP Top 10)** se revisa antes de cada entrega de fase: control de acceso, criptografía, inyección, diseño inseguro, configuración, componentes vulnerables, autenticación, integridad, registro y monitoreo, SSRF.

---

## 9. Base de datos

**Motor:** MariaDB 10.6+ / MySQL 8, InnoDB, `utf8mb4_spanish_ci`. Base de datos: `sagi`. **32 tablas (24 del diseño + 4 auxiliares + el registro de migraciones + 3 de roles y permisos), 4 vistas.** Script: `db/sagi_bd.sql`.

**Convenciones:** tablas singulares en `snake_case`; PK `id` autoincremental; `fk_`, `uq_`, `ck_` para restricciones; `ix_` para índices; `v_` para vistas.

### 9.1 Tablas

| Grupo | Tablas |
|---|---|
| Personas y acceso (5) | `usuario`, `cliente`, `gerente_plaza`, `asesor`, `secretaria` |
| Organización (1) | `plaza` |
| Propiedad (4) | `propiedad`, `fotografia`, `cambio_estatus`, `documento` |
| Agenda, contacto y avisos (4) | `visita`, `solicitud_contacto`, `busqueda_guardada`, `notificacion` |
| Negociación y operación (5) | `oferta`, `operacion`, `operacion_venta`, `operacion_arrendamiento`, `notario` |
| Comisión y renta (3) | `comision`, `configuracion_comision`, `pago_renta` |
| Crédito (2) | `solicitud_credito`, `institucion_financiera` |

### 9.2 Decisiones de modelado

- **Herencia de Operación:** tabla por clase. `operacion_venta` y `operacion_arrendamiento` usan `operacion_id` como PK y FK a `operacion(id)`.
- **Herencia de Persona:** tabla por clase concreta, cada una 1:1 con `usuario`.
- **Comisiones configurables** en `configuracion_comision` con fecha de vigencia.
- **Enumeraciones** como `ENUM` en las columnas.
- Las clases que no se guardan: controladores, catálogo y adaptadores.

### 9.3 Reglas de integridad

| Tabla | Regla |
|---|---|
| `usuario` | `correo` único; contraseña como hash; `rol_id` → `rol` (clave foránea) |
| `rol` / `permiso` / `rol_permiso` | `codigo` único en cada una; un rol con usuarios no se puede borrar; `rol_permiso` con clave compuesta (rol, permiso) |
| `plaza` | `ciudad` única |
| `asesor` | `carga_actual ≥ 0`; `carga_maxima > 0` |
| `propiedad` | Montos > 0; administración solo si `tipo_operacion = RENTA`; índices de búsqueda |
| `visita` | `UNIQUE(asesor_id, fecha, hora)` — respaldo de RF-15 |
| `oferta` | `monto > 0`; índice `(propiedad_id, monto, fecha)` |
| `operacion` | `oferta_id` único; FK a oferta, propiedad, asesor y notario |
| `documento` | CHECK: pertenece exactamente a uno de propiedad, oferta u operación |
| `comision` | `UNIQUE(operacion_id, beneficiario)`; si es ASESOR exige `asesor_id` |
| `pago_renta` | `UNIQUE(operacion_id, periodo)`; FK a `operacion_arrendamiento` |
| `solicitud_credito` | FK a `operacion_venta` (solo ventas); admite varias por operación |

### 9.4 Vistas

| Vista | Propósito |
|---|---|
| `v_catalogo_publico` | Propiedades publicadas sin datos del dueño (RF-09, RF-11, restricción 2.4) |
| `v_carga_asesor` | Carga de cada asesor para que el Gerente asigne (RF-06) |
| `v_publicadas_sin_ofertas` | Días publicada sin ofertas (RF-10) |
| `v_pagos_atrasados` | Rentas vencidas sin pago (RF-22) |

### 9.5 Observaciones sobre el script (verificado)

- Las FK de `operacion` y `comision` **ya están** en el script.
- `secretaria` no tiene `plaza_id`: la secretaria no queda ligada a una plaza. Decidir si se agrega.
- `documento.tipo` incluye `CERTIFICADO_GRAVAMEN` además de los valores del documento de diseño.
- `propiedad.ciudad` y `propiedad.plaza_id` coexisten: el sistema debe asignar la plaza al registrar según la ciudad.
- El script borra y recrea la base (`DROP DATABASE IF EXISTS sagi`): **solo para desarrollo**; en producción se usan migraciones.
- `documento.tipo` con `CERTIFICADO_GRAVAMEN` y el enum `CanalNotificacion` (`notificacion.canal`) vienen del script y **no están** en el documento de diseño; se mantienen.
- `cambio_estatus` solo guarda estatus anterior y nuevo (con `motivo`); **no cubre** el historial de ediciones de la ficha (precio, fotos, descripción). Ver 9.6.

### 9.6 Migración 001: tablas auxiliares (sin modificar `sagi_bd.sql`)

El script base queda intacto. Lo que el diseño no cubría se agrega en `db/migraciones/001_auxiliares.sql` y `002_fase1.sql` (ambas se cargan solas al crear el contenedor):

| Cambio | Para qué | Fase |
|---|---|---|
| Tabla `refresh_token` | Tokens de sesión rotativos y revocables (`usuario_id`, `hash_token`, `expira`, `revocado`) | 0 |
| Tabla `bitacora_acceso` | Inicios de sesión (éxitos y fallos, IP) y accesos a documentos; base del bloqueo por intentos | 0 |
| Tabla `historial_edicion` | RF-09: `propiedad_id`, `usuario_id`, `fecha`, `campo`, `valor_anterior`, `valor_nuevo` | 2 |
| Columnas en `solicitud_contacto` | `confirmada_por_gerente`, `fecha_confirmacion`: se conservan pero **ya no bloquean** (toda solicitud nace confirmada); `escalada_en`: cuándo se avisó al Gerente de 24 h sin visita (migración 014) | 4 |
| Columna en `oferta` | `fecha_ultimo_recordatorio`: seguimiento de ofertas sin respuesta (ext. 10a) | 4 |
| Tabla `borrador_propiedad` y columna `propiedad.escalada_en` (migración 002) | Borrador del registro en el servidor con recordatorio a las 24 h; marca de escalamiento a Gerencia Comercial | 1 |
| Tablas `rol`, `permiso`, `rol_permiso` y columna `usuario.rol_id` (migración 008, reemplaza al ENUM `usuario.rol`) | Roles y permisos como **datos**: se crean roles con un INSERT, sin programar. Ver `docs/ROLES_Y_PERMISOS.md` | 6 |
| Tablas `favorito`, `preferencia_notificacion`, `plantilla_mensaje` | Mejoras de experiencia | Después del MVP |
---

## 10. Operaciones del sistema y pantallas

### 10.1 Operaciones (diagramas de interacción)

| ID | Operación | Actor | Resultado |
|---|---|---|---|
| DI-01 | `registrarPropiedad` | Dueño | Crea Propiedad `REGISTRADA`, la liga a dueño y plaza, notifica al Gerente (o a Gerencia Comercial si no hay plaza) |
| DI-02 | `asignarAsesor` | Gerente | Liga asesor, sube `carga_actual`, registra `CambioEstatus`; sirve también para reasignar |
| DI-03 | `agendarVisita` | Secretaria | Crea Visita solo si no hay traslape y envía confirmación y recordatorio. Dos motivos: `VALORACION` (el aviso va al Dueño) y `VISITA_CLIENTE` (`agendarCliente`: el aviso va al Cliente que pidió contacto); comparten el calendario del Asesor. La pantalla (IU-07) es un **calendario mensual** (contadores por tipo, «Todos los asesores», día con detalle y acciones, lista por semana en celular; `GET /agenda/visitas-rango`) y trae «Clientes por agendar» de todos los asesores con etiqueta Compra/Renta; el aviso a la Secretaria dice comprar o rentar y el monto |
| DI-04 | `registrarValoracion` | Asesor | Fija precio/renta, crea Fotografías y Documentos `PENDIENTE`, estatus `VALORADA` |
| DI-05 | `validarDocumento` | Área Legal | Aprueba o rechaza; si rechaza, propiedad `EN_PAUSA` |
| DI-06 | `publicarPropiedad` | Asesor | Solo con documentos aprobados → `PUBLICADA` |
| DI-07 | `buscarPropiedades` | Cliente | Consulta con filtros combinados |
| DI-08 | `solicitarContacto` | Cliente | Crea la SolicitudContacto **ya confirmada** y avisa de inmediato al Asesor de la propiedad (con el nombre y el mensaje del Cliente), al Cliente (su asesor y teléfono) y a la Secretaria. El Gerente supervisa (`solicitudesGerente`) y puede `reasignar` (no con oferta activa ni con visita agendada) |
| DI-09 | `presentarOferta` | Cliente | Crea Oferta `PENDIENTE`; en renta se bloquea si faltan documentos. La oferta le llega al Asesor **de inmediato**; si el Cliente nunca pidió contacto, se crea su SolicitudContacto ya confirmada (y se avisa a la Secretaria). No se avisa al Dueño: el Asesor se la transmite (RF-18) |
| DI-10 | `registrarDecision` | Asesor (por el Dueño) | `ACEPTADA` (propiedad a `EN_NEGOCIACION`), `RECHAZADA` o `CONTRAOFERTA`; se notifica la respuesta al Cliente |
| DI-11 | `formalizarOperacion` | Asesor | Crea Operación, 2 Comisiones, PagoRenta si hay administración; propiedad `VENDIDA`/`RENTADA` |
| DI-12 | `iniciarSolicitudCredito` | Asesor | Crea SolicitudCredito vía adaptador y registra folio externo |

### 10.2 Pantallas

| ID | Pantalla | Rol | Operación | Requisitos |
|---|---|---|---|---|
| IU-01 | Inicio de sesión y registro | Todos | Autenticación | RF-01, RF-02, RNF-06 |
| IU-02 | Registrar propiedad (con borrador) | Dueño | DI-01 | RF-04, RF-05 |
| IU-03 | Mis propiedades e historial | Dueño | Consulta | RF-03, RNF-01 |
| IU-04 | Catálogo con filtros y alertas | Cliente | DI-07 | RF-11, RF-13, RNF-02 |
| IU-05 | Ficha, contacto y oferta (móvil) | Cliente | DI-08, DI-09 | RF-12, RF-16, RNF-03 |
| IU-06 | Solicitudes por asignar | Gerente | DI-02 | RF-06, RF-07 |
| IU-07 | Agenda de asesores | Secretaria | DI-03 | RF-14, RF-15 |
| IU-08 | Valoración y publicación | Asesor | DI-04, DI-06 | RF-08, RF-09 |
| IU-09 | Revisión documental | Área Legal | DI-05 | CU-01/02 paso 7 |
| IU-10 | Ofertas y negociación | Asesor | DI-10 | RF-17, RF-18 |
| IU-11 | Formalización | Asesor | DI-11, DI-12 | RF-19 a RF-22 |
| IU-12 | Seguimiento de la plaza *(nueva)* | Gerente de Plaza | Consulta | Garantía de éxito de CU-01 a CU-04 |
| IU-13 | Contratos con administración *(nueva)* | Gerencia de Admin. de Propiedades | Consulta | RF-22 |

Las pantallas no llevan lógica de negocio: capturan datos y envían la operación al controlador. **IU-12 e IU-13 no están en el documento de diseño original**: se agregan para cubrir las garantías de éxito de los casos de uso (el Gerente ve el estatus y avance de su plaza; la Gerencia de Admin. monitorea contratos y atrasos).

---

## 11. Requisitos

### 11.1 Funcionales

| RF | Requisito |
|---|---|
| RF-01 | Dueño se registra o inicia sesión |
| RF-02 | Cliente se registra o inicia sesión |
| RF-03 | Historial de propiedades por dueño |
| RF-04 | Capturar propiedad (venta/renta, con o sin administración) |
| RF-05 | Notificar al Gerente de Plaza correspondiente |
| RF-06 | Asignar y reasignar Asesor |
| RF-07 | Notificar al Asesor asignado |
| RF-08 | Registrar valoración (fotos, condiciones, precio/renta) |
| RF-09 | Publicar y editar con historial de cambios (tabla `historial_edicion`) |
| RF-10 | Aviso por propiedad sin ofertas por periodo prolongado |
| RF-11 | Buscar y filtrar (ubicación, precio, tipo, presupuesto) |
| RF-12 | Solicitar contacto sobre una propiedad |
| RF-13 | Guardar búsquedas y alertas |
| RF-14 | Agendar, reprogramar y confirmar visitas |
| RF-15 | Alertar traslapes de horario |
| RF-16 | Presentar oferta o solicitud de renta con documentos |
| RF-17 | Listar y ordenar ofertas simultáneas |
| RF-18 | Transmitir ofertas al Dueño y registrar su decisión |
| RF-19 | Expediente legal/contractual de la operación |
| RF-20 | Formalizar ante Notario con comisión y % SAGI; cerrar expediente |
| RF-21 | Solicitud de crédito hipotecario (CredixSofom) |
| RF-22 | Cobro mensual y alertas de atraso en rentas con administración |

### 11.2 No funcionales

| RNF | Tipo | Requisito |
|---|---|---|
| RNF-01 | Diseño | Trazabilidad de cada cambio de estatus y reasignación |
| RNF-02 | Rendimiento | Filtros combinados y alertas con tiempos de respuesta aceptables |
| RNF-03 | Diseño | Validar documentación y referencias completas antes de enviar al Dueño |
| RNF-04 | Confiabilidad | Recordatorios de pago mensual automáticos |
| RNF-05 | Disponibilidad | Accesible vía web y móvil |
| RNF-06 | Seguridad | Proteger datos personales y documentos legales |
| RNF-07 | Rendimiento | Escalar a varias plazas y ofertas concurrentes |
| RNF-08 | Interoperabilidad | Intercambio confiable con CredixSofom; el estatus se refleja en el sistema |

### 11.3 Interfaces externas

- **Usuario:** web y móvil diferenciadas por rol; simples para Dueños y Clientes.
- **Hardware:** dispositivos estándar con internet.
- **Software:** CredixSofom y, con la misma interfaz, instituciones externas (`AdaptadorFinanciera`).
- **Comunicación:** notificaciones por correo y/o mensajería, y dentro de la app.

---

## 12. Plan de trabajo por fases

Cada fase se entrega **funcionando de punta a punta** (base de datos, API, pantalla, pruebas y revisión de seguridad y accesibilidad). **MVP = Fases 0 a 4.** Quedan **fuera del MVP, por decisión explícita**: RF-10 (aviso por propiedad sin ofertas), RF-21 (crédito hipotecario) y RF-22 (rentas con administración), que se entregan en las Fases 5 y 6.

> Las duraciones son orientativas para un equipo de 5 personas y se ajustan tras la Fase 0.

### Fase 0 — Fundaciones · ~1–2 semanas

**Objetivo:** entorno listo, base de datos corriendo, login funcionando y sistema de diseño base.

- [x] Repositorio con estructura `backend/`, `frontend/`, `db/`, `docs/`
- [x] `docker-compose.yml` con MariaDB 10.11 que carga `db/sagi_bd.sql`; `.env.example`
- [x] Verificar 24 tablas y 4 vistas (+3 de la migración 001 = 27); datos semilla en `backend/prisma/seed.ts` (plazas, gerentes, asesores, notarios, financieras, comisión provisional, usuario de cada rol)
- [x] Proyecto NestJS + Prisma (`db pull`) conectado a MariaDB
- [x] Proyecto React + Vite + Tailwind + PWA (componentes propios accesibles; shadcn/ui se agrega cuando haga falta)
- [x] Autenticación: registro público (Dueño/Cliente), login, refresh, logout, argon2
- [x] Guards por rol y pertenencia del dato
- [x] Servicio de bitácora `CambioEstatus` (`BitacoraEstatus`)
- [x] Migración 001: `refresh_token` y `bitacora_acceso` (sección 9.6)
- [x] Servicio de notificaciones (`ServicioNotificaciones`: tabla `notificacion`; el correo real queda simulado en el log)
- [x] Sistema de diseño base: tokens, botón, campo, alerta, tarjeta; panel por rol (faltan tabla, calendario, línea de tiempo)
- [x] CI básico en `.github/workflows/ci.yml`: lint, tipos, pruebas, compilación y `npm audit` (backend con MariaDB real)

**Entrega:** IU-01 completa (✅ hecha: inicio de sesión, registro y panel por rol). **Criterio de aceptación:** cualquier rol inicia sesión y ve su panel vacío; un rol no puede abrir rutas de otro.

### Fase 1 — Captación (CU-01/02) · ✅ completada

**Operaciones:** DI-01, DI-02 · **Pantallas:** IU-02, IU-03, IU-06, IU-12 · **RF:** 03, 04, 05, 06, 07

- [x] Registro de propiedad en asistente paso a paso, con **borrador automático**
- [x] Asignación automática de plaza por ciudad; sin plaza → notificar a Gerencia Comercial
- [x] Notificación al Gerente de Plaza
- [x] Mis propiedades con **línea de tiempo** y historial de cambios
- [x] Panel del Gerente: solicitudes por asignar, semáforo de antigüedad, carga de asesores (`v_carga_asesor`)
- [x] Asignar y reasignar asesor (actualiza carga y registra `CambioEstatus`)
- [x] Notificación al Asesor asignado
- [x] Escalamiento a Gerencia Comercial tras 24 h sin asignar
- [x] Seguimiento de la plaza para el Gerente: estatus y avance de sus propiedades (IU-12)
- [x] Recordatorio a las 24 h por borrador abandonado

**Criterio de aceptación:** un Dueño registra una propiedad, el Gerente la asigna y el Asesor la recibe, con todo registrado en el historial.

### Fase 2 — Valoración y publicación · ~2 semanas

**Operaciones:** DI-03, 04, 05, 06 · **Pantallas:** IU-07, IU-08, IU-09 · **RF:** 08, 09, 14, 15

- [x] Agenda de visitas con calendario, reprogramación y **alerta de traslape** (con respaldo `UNIQUE` en BD)
- [x] Confirmación y recordatorio de cita al Dueño o Cliente
- [x] Valoración: precio/renta, condiciones, subida de fotografías y documentos
- [x] **Contacto directo Cliente → Asesor** (2026-11-30, migración 014): el Gerente deja de ser un paso obligatorio. La solicitud de contacto (y la oferta) le llega al asesor al instante; el cliente ve desde el inicio quién es su asesor; la **Secretaria** recibe «Cliente por agendar» y agenda la visita del cliente (`VISITA_CLIENTE`, sin traslapes, con confirmar/reprogramar/cancelar y recordatorio al cliente); el **Gerente** supervisa todas las solicitudes de su plaza con semáforo, puede reasignar al asesor (no con oferta activa ni visita agendada) y recibe un aviso a las 24 h sin visita. Pruebas: `npm run e2e:contacto` (77), ajustes en fase3, fase4, fase5, estrés y aislamiento
- [x] **Documento corregido: Legal lo revisa de nuevo** (2026-11-30): cuando el asesor sube la versión corregida de un documento que Legal rechazó, Legal recibe el aviso «Documento corregido por revisar» (con enlace a esa propiedad) y ve solo la versión nueva. Las versiones anteriores no cuentan; la pantalla del gerente muestra una fila por documento (la vigente) con una nota si la anterior se rechazó. Prueba `npm run e2e:documento`
- [x] **Avisos que se abren y revisión legal por propiedad** (2026-11-30): todo aviso lleva su enlace (`notificacion.enlace`, migración 013) y al tocarlo la persona va a la pantalla que le corresponde por su rol (su caso, la propiedad de su plaza, Mi actividad, la operación, etc.); el enlace lo calcula el servidor para cada destinatario. La revisión del Área Legal llega **agrupada por propiedad** (documentos de la propiedad y de su expediente en una sola tarjeta) y el aviso resalta la propiedad. Pruebas: `npm run e2e:avisos` (215 avisos de 42 tipos revisados en una base nueva)
- [x] **Propiedades de ciudades sin plaza** (2026-11-30): Gerencia Comercial tiene la pantalla **Sin plaza** (permiso `plazas.resolver`, migración 012). Puede **rechazar** la propiedad —queda en el nuevo estatus `RECHAZADA` y el dueño recibe un aviso con dónde sí tenemos plaza y el rango de venta y renta publicado en cada una. Desde 2026-12-01 (migración 015) **solo puede rechazar**: se eliminó la ruta de asignar a una plaza, y si el dueño escribió mal la ciudad el aviso lo invita a registrar la propiedad de nuevo con la ciudad correcta. Lo rechazado deja de escalarse. Prueba `npm run e2e:sinplaza`
- [x] **El asesor pertenece a la plaza, no al gerente** (2026-11-30): se elimina `asesor.gerente_id` (migración 011); el gerente de un asesor es siempre el de su plaza (`plaza.gerente_id`). Cambiar de gerente una plaza es un solo `UPDATE` sobre `plaza` y los asesores no se mueven; avisos y acceso a archivos siguen al gerente actual. Prueba `npm run e2e:plaza`. Un asesor también puede mudarse de plaza (solo `asesor.plaza_id`): `npm run e2e:asesor`
- [x] **Motivo al cambiar de asesor** (2026-11-27): el Gerente elige por qué cambia de asesor (vacaciones, incapacidad, permiso, carga, baja u otro con explicación); es obligatorio al reasignar y no al asignar por primera vez. Queda en el historial visible solo para el personal (migración 009). Prueba `npm run e2e:reasignacion`
- [x] ~~**Ofertas por el Gerente de Plaza** (2026-11-27)~~ — *reemplazado el 2026-11-30 por el contacto directo:* al ofertar sin un asesor confirmado, se crea la solicitud de contacto y se avisa al Gerente; el asesor ve la oferta tras la confirmación y se la presenta al dueño (ya no hay aviso directo al dueño, RF-18). Con una oferta activa el Gerente no cambia de asesor: negocia el de la propiedad. La migración 010 confirma las ofertas anteriores. Prueba `npm run e2e:fase4`
- [x] **Panel del Gerente de Plaza ampliado** (2026-11-27): ve la solicitud completa como el asesor (dueño con contacto, datos, fotos, documentos e historial de movimientos), un **historial de solicitudes** con filtros por estatus y asesor, y al tocar un asesor ve su carga y sus casos activos y concluidos. Todo limitado a su plaza. Prueba `npm run e2e:gerente`
- [x] **Fotos del dueño** (2026-11-27): el dueño las sube al registrar (paso opcional) y después desde «Mis propiedades»; el asesor las actualiza desde su ficha. Mientras no esté publicada el dueño puede agregar y quitar; ya publicada, solo el asesor. Prueba `npm run e2e:fotos`
- [x] Revisión documental del Área Legal (visor + aprobar/rechazar con observaciones)
- [x] Rechazo → propiedad `EN_PAUSA` y aviso al Asesor; también pausa por propiedad no habitable (renta), con motivo visible
- [x] Publicar solo con documentos aprobados, con mensaje que explica el bloqueo
- [x] Edición de la ficha publicada con historial de cambios en `historial_edicion` (migración 001): precio, fotos y descripción

**Criterio de aceptación:** una propiedad pasa de `ASIGNADA` a `PUBLICADA` solo con documentos aprobados y aparece en `v_catalogo_publico`.

### Fase 3 — Búsqueda y contacto (CU-03/04) · ~2 semanas

**Operaciones:** DI-07, DI-08 · **Pantallas:** IU-04, IU-05 · **RF:** 11, 12, 13

- [x] Catálogo público con filtros combinados (operación, ciudad, tipo, precio/presupuesto, administración)
- [x] Ficha de propiedad con galería, **sin datos del Dueño**
- [x] Búsquedas guardadas y alertas de nuevas propiedades
- [x] Solicitud de contacto: una por propiedad; **desde el 2026-11-30 va directo al Asesor** (el Gerente supervisa y reasigna; ver decisión 36)
- [x] Sugerencias cuando no hay resultados (ampliar filtros o crear alerta)
- [ ] Diseño móvil primero (hecho) y pruebas de usabilidad con 3–5 clientes (pendiente: requiere personas reales)

**Criterio de aceptación:** un Cliente busca, filtra y solicita contacto desde el celular en menos de 2 minutos, y el Asesor lo recibe.

### Fase 4 — Negociación y cierre · ~3 semanas

**Operaciones:** DI-09, DI-10, DI-11 · **Pantallas:** IU-05 (oferta), IU-10, IU-11 · **RF:** 16–20

- [x] Presentar oferta de compra o solicitud de renta con documentos; **bloqueo si faltan** (RNF-03)
- [x] Listado de ofertas simultáneas ordenadas por monto
- [x] Decisión del Dueño vía Asesor: aceptar (propiedad a `EN_NEGOCIACION`), rechazar, contraoferta (ciclo repetible); se notifica la respuesta al Cliente
- [x] Recordatorio al Asesor si el Dueño no responde a una oferta en el plazo definido (ext. 10a)
- [x] Desistimiento del Cliente: propiedad vuelve a `PUBLICADA`
- [x] Expediente legal de la operación con revisión del Área Legal
- [x] Formalización: Notario, fecha de firma, creación de Operación, **2 comisiones** (Asesor y SAGI) con porcentajes configurables
- [x] Manejo de posposición y cancelación con motivo
- [x] Cierre del expediente y aviso al Gerente

**Criterio de aceptación:** una oferta recorre todo el flujo hasta una operación formalizada con comisiones, y la propiedad queda `VENDIDA` o `RENTADA`.

### Fase 5 — Crédito y rentas con administración · ~2 semanas

**Operaciones:** DI-12 · **Pantallas:** IU-11, IU-13 · **RF:** 21, 22

- [x] `AdaptadorFinanciera` con implementación **simulada** de CredixSofom (misma interfaz para externas)
- [x] Solicitud de crédito asociada a una venta; folio externo y seguimiento de estatus
- [x] Manejo de crédito rechazado (cancelar, contado o nueva solicitud)
- [x] Generación de `pago_renta` mensual para rentas con administración
- [x] Marcado de atrasos y alerta a Asesor y Gerencia de Admin. de Propiedades (`v_pagos_atrasados`)
- [x] Pantalla de contratos con administración para la Gerencia de Admin. de Propiedades (IU-13)

**Criterio de aceptación:** una venta con crédito refleja el estatus de la financiera; una renta con administración genera sus cobros y alerta los atrasos.

### Fase 6 — Automatización, endurecimiento y entrega · ~2 semanas

- [x] Tareas programadas: aviso por propiedad sin ofertas (RF-10), recordatorios de pago (RNF-04), escalamientos (estos últimos ya existían desde la Fase 1)
- [x] Vistas de consulta para Gerencia Comercial y Dirección General (reportes básicos)
- [x] Revisión de seguridad completa (OWASP Top 10), pruebas de permisos entre roles
- [x] Rendimiento: pruebas de carga del buscador y ofertas concurrentes (RNF-02, RNF-07)
- [x] Auditoría de accesibilidad (Lighthouse, axe) y correcciones
- [x] Migraciones de base de datos (sustituyen el `DROP DATABASE` del script)
- [x] Respaldos y prueba de restauración
- [x] Despliegue (probado en local con Docker; **falta publicarlo en un servidor real con HTTPS**), manual de usuario por rol y guía técnica

**Criterio de aceptación:** los 4 casos de uso funcionan completos con datos reales de prueba y sin hallazgos críticos de seguridad.

### Resumen de fases

| Fase | Contenido | Operaciones | Pantallas |
|---|---|---|---|
| 0 | Fundaciones | — | IU-01 |
| 1 | Captación | DI-01, 02 | IU-02, 03, 06, 12 |
| 2 | Valoración y publicación | DI-03, 04, 05, 06 | IU-07, 08, 09 |
| 3 | Búsqueda y contacto | DI-07, 08 | IU-04, 05 |
| 4 | Negociación y cierre | DI-09, 10, 11 | IU-05, 10, 11 |
| 5 | Crédito y rentas | DI-12 | IU-11, 13 |
| 6 | Automatización y entrega | — | — |

---

## 13. Calidad, pruebas y entrega

**Definición de «terminado» para cada tarea**

- Cumple el criterio de aceptación y los requisitos que le corresponden.
- Tiene pruebas automáticas (unitarias en reglas de dominio; integración en la API; flujo completo en las rutas críticas).
- Respeta permisos: probado con el rol correcto **y** con un rol no autorizado.
- Pasa lint, tipos y `npm audit` sin hallazgos críticos.
- Es accesible (teclado, contraste, etiquetas) y se ve bien en móvil y escritorio.
- Textos en español claro, sin términos internos en pantallas de Dueño y Cliente.
- Cambios de estatus registrados en `cambio_estatus`.

**Pruebas prioritarias**

- `Asesor.tieneTraslape()` y la restricción única de `visita`.
- Publicación bloqueada con documentos pendientes o rechazados.
- Aislamiento de datos: el Cliente nunca recibe datos del Dueño.
- Cálculo de comisiones y generación de `pago_renta`.
- Ofertas concurrentes sobre la misma propiedad.
- Flujos completos CU-01 a CU-04 de extremo a extremo (Playwright).

**Flujo de trabajo del equipo**

- Rama `main` protegida; ramas por funcionalidad (`feat/fase1-registro-propiedad`).
- Revisión de código por al menos una persona antes de unir.
- Commits pequeños y descriptivos; CI obligatorio.

---

## 14. Estructura del repositorio y entorno

```
SAGI/
├── PROYECTO.md
├── docs/                    # GUIA_TECNICA, MANUAL_USUARIO, SEGURIDAD (y PDFs fuente)
├── docker-compose.prod.yml  # despliegue: db + preparar (migraciones) + backend + web (nginx)
├── db/
│   ├── sagi_bd.sql          # script de la base original (hace DROP DATABASE: no se corre a mano)
│   ├── migraciones/         # 001…007: todo cambio posterior, aplicado por migrar.sh
│   ├── migrar.sh            # ejecutor de migraciones (idempotente, con suma de control)
│   ├── respaldo.sh · restaurar.sh · verificar-respaldo.sh · crear-usuario-app.sh
│   └── docker-compose.yml   # MariaDB 10.11 (desarrollo)
├── backend/                 # NestJS + Prisma
│   ├── prisma/
│   └── src/
│       ├── controladores/   # ControladorPropiedad, ControladorOperacion
│       ├── dominio/         # entidades con lógica experta
│       ├── servicios/       # CatalogoPropiedades, ServicioNotificaciones
│       ├── adaptadores/     # AdaptadorFinanciera (CredixSofom, externa)
│       ├── autenticacion/   # JWT, guards por rol
│       ├── tareas/          # trabajos programados
│       ├── creditos/ · rentas/ · reportes/ · salud/ · scripts/   # Fases 5 y 6
└── frontend/                # React + Vite + Tailwind
    └── src/
        ├── pantallas/       # IU-01 … IU-11, por rol
        ├── componentes/     # sistema de diseño
        └── servicios/       # llamadas a la API
```

**Variables de entorno** (`.env`, nunca en git): `DATABASE_URL`, `JWT_SECRET`, `APP_URL`, `TRUST_PROXY`, `SMTP_*` (correo), `FINANCIERA_URL` / `FINANCIERA_API_KEY` (cuando exista integración real).

**Arranque local previsto**

```bash
docker compose -f db/docker-compose.yml up -d     # MariaDB con el script cargado
cd backend  && npm install && npm run start:dev    # API
cd frontend && npm install && npm run dev          # interfaz
```

---

## 15. Riesgos y temas abiertos

### 15.1 Temas abiertos de negocio (se dejan configurables)

| Tema | Tratamiento |
|---|---|
| Porcentajes de comisión (Asesor / SAGI) | `configuracion_comision` con vigencia |
| Carga máxima por asesor y criterio de reasignación | Columna `carga_maxima` y regla de la Gerencia Comercial |
| Días sin ofertas para avisar | Parámetro configurable (ejemplo: 60) |
| Perfil mínimo de ingresos en renta | Definir si lo fija el Dueño o SAGI |
| Manejo de ofertas simultáneas | Se listan ordenadas; criterio final con SAGI |
| Política de cobranza por impago recurrente | Definir con Gerencia de Admin. de Propiedades |
| Valores de `TipoInmueble` | Confirmar con SAGI |

### 15.2 Riesgos técnicos

| Riesgo | Mitigación |
|---|---|
| Integración con CredixSofom sin API disponible | Adaptador simulado desde el inicio; contrato definido |
| Prisma no modela vistas ni algunos CHECK | Consultas SQL directas para vistas; las reglas siguen en MariaDB |
| Curva de aprendizaje de NestJS | Fase 0 como práctica; plantillas de módulo compartidas |
| Datos personales y documentos sensibles | Almacenamiento privado, URLs firmadas, control estricto de acceso |
| Interfaz difícil para usuarios no técnicos | Pruebas de usabilidad en Fases 1, 3 y 4 |
| `secretaria` sin plaza en el script | Decidir y agregar columna si SAGI lo requiere |
| El diseño no cubre historial de ediciones ni sesiones | Migración 001 con tablas auxiliares, sin tocar el script base |
| Pantallas IU-12 e IU-13 fuera del documento de diseño | Documentarlas como adición y validarlas con SAGI |

---

## 16. Decisiones

| # | Decisión | Estado |
|---|---|---|
| 1 | Base de datos **MariaDB** con `sagi_bd.sql` | ✅ Definida por el equipo |
| 2 | Backend **NestJS + TypeScript + Prisma** | Recomendada, por confirmar. Alternativa: Spring Boot si la materia lo exige o el equipo domina Java |
| 3 | Frontend **React + Vite + Tailwind + shadcn/ui** | Recomendada, por confirmar |
| 4 | Móvil como **PWA** | Recomendada, por confirmar |
| 5 | Entorno local con **Docker Compose** | Pendiente: abrir Docker Desktop |
| 6 | CredixSofom y correo **simulados** hasta tener credenciales | Propuesta |
| 7 | Alcance inicial **MVP (Fases 0–4)** | Propuesta |
| 8 | Idioma de la interfaz: **español (es-MX)** | Propuesta |
| 9 | Tablas auxiliares en la **migración 001**, sin modificar `sagi_bd.sql` | Propuesta |
| 10 | RF-10, RF-21 y RF-22 fuera del MVP | Propuesta |
| 11 | El catálogo requiere sesión de Cliente (no es anónimo); no muestra dirección exacta ni datos del Dueño | Propuesta: confirmar con SAGI |
| 12 | La reasignación del Gerente cambia al asesor de la **solicitud**, no el de la propiedad (el asesor de la propiedad no cambia). Ya no hay confirmación previa (ver decisión 36) | Propuesta |
| 13 | En **renta** la oferta exige identificación, comprobante de ingresos y referencia (RNF-03); en **compra** los documentos son opcionales | Propuesta: confirmar con SAGI |
| 14 | Los documentos de una oferta los ven solo quien la presentó, el Asesor y su Gerente (no el Dueño ni el Área Legal); los del expediente de la operación, además el Área Legal y las dos partes | Propuesta |
| 15 | Una oferta activa por Cliente y propiedad, y una sola aceptada por propiedad (con respaldo en la BD); las demás ofertas se cierran al formalizar | Propuesta |
| 16 | Base de la comisión: precio pactado en venta; **una mensualidad** en renta. Porcentajes configurables por Gerencia Comercial (máx. 25 % cada uno); las operaciones cerradas conservan los suyos | Pendiente: SAGI debe confirmar la base en renta |
| 17 | Recordatorio de oferta sin respuesta del Dueño cada 48 h | Propuesta: SAGI define el plazo |
| 18 | Una venta con crédito no se formaliza hasta que la financiera lo apruebe o se decida pagar de contado; una venta sin solicitud de crédito no espera nada | Propuesta |
| 19 | Las financieras son **simuladas** (decisión 6): CredixSofom aprueba hasta $3,000,000 y rechaza por encima; la externa hasta $2,000,000 y pide coacreditado desde $1,200,000. Se cambian en `adaptadores/` sin tocar el dominio | Propuesta: reemplazar al tener la API real |
| 20 | El calendario de cobros de una renta con administración se genera **completo al formalizar** (un cobro por mes del plazo, vence el mismo día del inicio). Un cron horario marca los atrasos y avisa una sola vez por pago | Propuesta |
| 21 | **Gerencia de Admin. de Propiedades** registra los pagos recibidos (IU-13 era solo consulta en el diseño); el Asesor solo los ve | Propuesta: confirmar con SAGI quién cobra |
| 22 | Recordatorio de pago de renta al inquilino cuando faltan **3 días o menos** (una vez por cobro); aviso por propiedad sin ofertas a los **60 días** (se repite cada 60) | Propuesta: SAGI define los plazos |
| 23 | El sistema **no arranca** con configuración insegura (sin `APP_URL`, secreto corto o de ejemplo en producción, `APP_URL` sin https) | Implementada |
| 24 | La aplicación corre con un usuario de base de datos de **permisos mínimos** (`SELECT/INSERT/UPDATE/DELETE`); las migraciones, con otro | Implementada y probada con el sistema completo |
| 25 | Las cuentas internas se crean con `crear-usuario.js` (contraseña aleatoria mostrada una vez); cualquiera cambia la suya en «Mi cuenta». **No hay aún recuperación de contraseña olvidada, segundo factor ni desactivar cuentas** | Pendiente: decidir con SAGI |
| 26 | Los archivos subidos se validan por su contenido real y tamaño, pero **no se escanean en busca de malware** | Riesgo aceptado: definir antivirus con SAGI |
| 27 | **SAGI es la inmobiliaria; Credix es una financiera dentro de SAGI** que solo interviene cuando el comprador no tiene el capital suficiente (crédito hipotecario, adaptador `CredixSofom`). Asesores, administración de rentas y comisiones son de SAGI. La interfaz ya no mezcla ambos nombres. Los nombres internos de datos (`beneficiario = CREDIX`, `porcentaje_credix`, notario `CREDIX`) se conservan por compatibilidad y significan «la inmobiliaria» | Corrección del cliente |
| 28 | **Una ficha no se publica sin al menos una fotografía** (el catálogo es lo que ve el cliente). Regla en `bloqueosPublicacion`, con mensaje «Sube al menos una fotografía de la propiedad» | Propuesta: confirmar con SAGI |
| 29 | **Los roles y sus permisos viven en la base de datos** (opción B): `rol`, `permiso`, `rol_permiso`. Cada ruta del backend pide un **permiso** (`@Permiso`), no un rol; el guardia lee los permisos del rol de la base (caché de 5 s) y el frontend arma menú, rutas e inicio con los permisos que devuelve `/auth/yo`. Un rol nuevo = un INSERT. Los 8 roles originales quedan como `de_sistema` y conservan exactamente su acceso (verificado en las 78 rutas). Los **permisos** siguen siendo un catálogo cerrado (20): una capacidad nueva sí requiere programar | Solicitud del equipo |
| 30 | **El dueño sube las fotos de su propiedad; el asesor las actualiza.** El dueño puede agregar y quitar fotos mientras la propiedad esté `REGISTRADA`, `ASIGNADA`, `VALORADA` o `EN_PAUSA`; una vez `PUBLICADA` solo las cambia el asesor, porque son lo que ve el catálogo y el asesor responde por la ficha. Máximo 20 por propiedad (JPG/PNG/WEBP, 5 MB). El asesor recibe un aviso con la primera foto del dueño | Solicitud del equipo (2026-11-27); el bloqueo al publicar es **propuesta: confirmar con SAGI** |
| 31 | **Cambiar de asesor exige un motivo** de una lista cerrada (vacaciones, incapacidad, permiso o ausencia, exceso de carga, baja, otro con explicación obligatoria) más un detalle opcional de hasta 150 caracteres. Se guarda en `cambio_estatus.motivo_interno`, **separado de `motivo`**, porque `motivo` lo ve también el dueño y una incapacidad es un dato personal del asesor | Solicitud del equipo (2026-11-27); mostrar el motivo al propio asesor saliente queda **pendiente de confirmar con SAGI** |
| 32 | **Los asesores pertenecen a la plaza, no al gerente.** Se elimina `asesor.gerente_id`: tenerlo duplicaba el dato de `plaza.gerente_id` y se desincronizaba al cambiar a un gerente de plaza. El gerente de un asesor se calcula siempre desde su plaza. Un gerente puede cambiar de plaza sin llevarse a los asesores, y un asesor puede mudarse de plaza cambiando solo `asesor.plaza_id` (con sus casos abiertos reasignados antes) | Solicitud del equipo (2026-11-30) |
| 33 | **Una propiedad en una ciudad sin plaza se responde, no se queda esperando.** Gerencia Comercial la **rechaza** (estatus `RECHAZADA`; el dueño recibe el aviso con las ciudades donde SAGI tiene plaza y, si hay propiedades publicadas, el rango de precios de venta y de renta de cada una) y **no puede asignarla** a una plaza (decisión del equipo 2026-12-01, migración 015): si el dueño se equivocó al escribir la ciudad, el aviso de rechazo lo invita a registrar la propiedad de nuevo con la ciudad correcta. Una solicitud se responde una sola vez | Solicitud del equipo (2026-11-30); el «rango» que se informa es el de lo **publicado** en cada plaza (**propuesta: confirmar con SAGI** si se refería a otro dato) |
| 34 | **Los avisos se abren y llevan a su pantalla.** Cada aviso guarda su enlace, calculado por el servidor **para cada destinatario** (el mismo aviso lleva al asesor a su caso y al gerente a la propiedad de su plaza), y solo se aceptan rutas internas. Los avisos anteriores a la migración 013 no tienen enlace y se ven como texto. La revisión del Área Legal se agrupa **por propiedad** | Solicitud del equipo (2026-11-30) |
| 35 | **El documento vigente es el último que se subió; uno corregido se revisa de nuevo.** Al rechazar, la propiedad queda En pausa; la versión nueva reemplaza a la rechazada (esa deja de contar en todas las pantallas), Legal recibe un aviso —solo cuando reemplaza un rechazo, no por cada archivo— y la revisa; con todo aprobado el asesor puede publicar | Corrección de un defecto (2026-11-30) |
| 36 | **El cliente contacta directo al asesor; el Gerente supervisa.** La propiedad ya tiene asesor, así que la solicitud de contacto y la oferta le llegan de inmediato (la columna `confirmada_por_gerente` se conserva pero ya no bloquea; las solicitudes pendientes se marcaron confirmadas en la migración 014). La **Secretaria** agenda las visitas de los clientes (motivo `VISITA_CLIENTE`). El Gerente ve todas las solicitudes de su plaza, **reasigna** al asesor y se le avisa una vez a las 24 h sin visita. **No se reasigna con una oferta activa** (negocia siempre el asesor de la propiedad) **ni con una visita agendada** (la visita está en el calendario del asesor actual: primero se cancela o reprograma) | Propuesta del equipo (2026-11-30); el bloqueo por visita agendada es **propuesta: confirmar** |

---

## 17. Matriz de trazabilidad

| RF | Interacción | Clase(s) | Interfaz | Tabla(s) |
|---|---|---|---|---|
| RF-01 | — | Usuario, Cliente | IU-01 | usuario, cliente |
| RF-02 | — | Usuario, Cliente | IU-01 | usuario, cliente |
| RF-03 | DI-01 | Cliente, Propiedad, CambioEstatus | IU-03 | propiedad, cambio_estatus |
| RF-04 | DI-01 | Propiedad | IU-02 | propiedad |
| RF-05 | DI-01 | Plaza, ServicioNotificaciones | IU-02 | plaza, notificacion |
| RF-06 | DI-02 | Propiedad, AsesorInmobiliario | IU-06 | propiedad, asesor |
| RF-07 | DI-02 | ServicioNotificaciones | IU-06 | notificacion |
| RF-08 | DI-04 | Propiedad, Fotografia, Documento | IU-08 | propiedad, fotografia, documento |
| RF-09 | DI-06 | Propiedad, CambioEstatus, historial de ediciones | IU-08 | propiedad, historial_edicion, v_catalogo_publico |
| RF-10 | DI-06 (nota) | Propiedad | IU-06 | v_publicadas_sin_ofertas |
| RF-11 | DI-07 | CatalogoPropiedades, CriteriosBusqueda | IU-04 | propiedad (índices) |
| RF-12 | DI-08 | SolicitudContacto | IU-05 | solicitud_contacto |
| RF-13 | DI-07 | BusquedaGuardada | IU-04 | busqueda_guardada |
| RF-14 | DI-03 | Visita, AsesorInmobiliario | IU-07 | visita |
| RF-15 | DI-03 | `AsesorInmobiliario.tieneTraslape()` | IU-07 | visita (único asesor+fecha+hora) |
| RF-16 | DI-09 | Oferta, Documento | IU-05 | oferta, documento |
| RF-17 | DI-09 | `Propiedad.getOfertasOrdenadas()` | IU-10 | oferta (índice) |
| RF-18 | DI-10 | Oferta | IU-10 | oferta |
| RF-19 | DI-11 | Operacion, Documento | IU-11 | documento |
| RF-20 | DI-11 | Operacion, Comision, Notario | IU-11 | operacion, comision, configuracion_comision |
| RF-21 | DI-12 | SolicitudCredito, AdaptadorFinanciera | IU-11 | solicitud_credito, institucion_financiera |
| RF-22 | DI-11 | OperacionArrendamiento, PagoRenta | IU-11 | pago_renta, v_pagos_atrasados |

---

## 18. Apéndice: enumeraciones

| Enumeración | Valores |
|---|---|
| Rol (filas iniciales de la tabla `rol`; se pueden agregar más) | DUENO_CLIENTE, ASESOR, GERENTE_PLAZA, SECRETARIA, AREA_LEGAL, GERENCIA_COMERCIAL, GERENCIA_ADMIN_PROPIEDADES, DIRECCION_GENERAL |
| TipoOperacion (propiedad) | VENTA, RENTA |
| TipoOperacion (operación) | VENTA, ARRENDAMIENTO |
| TipoInmueble | CASA, DEPARTAMENTO, TERRENO, LOCAL, OFICINA, BODEGA |
| EstatusPropiedad | REGISTRADA, ASIGNADA, VALORADA, EN_PAUSA, PUBLICADA, EN_NEGOCIACION, VENDIDA, RENTADA, CANCELADA |
| MotivoVisita | VALORACION, VISITA_CLIENTE |
| EstatusVisita | PROGRAMADA, CONFIRMADA, REPROGRAMADA, REALIZADA, CANCELADA |
| EstatusSolicitud | NUEVA, ATENDIDA, CERRADA |
| TipoDocumento | ESCRITURA, PREDIAL, CERTIFICADO_GRAVAMEN, IDENTIFICACION, COMPROBANTE_INGRESOS, REFERENCIA, AVAL, CONTRATO, OTRO |
| EstatusDocumento | PENDIENTE, APROBADO, RECHAZADO |
| EstatusOferta | PENDIENTE, ACEPTADA, RECHAZADA, CONTRAOFERTA, DESISTIDA |
| EstatusOperacion | EN_PROCESO, FORMALIZADA, CANCELADA, POSPUESTA |
| TipoBeneficiario | ASESOR, CREDIX |
| EstatusPago | PENDIENTE, PAGADO, ATRASADO |
| EstatusCredito | ENVIADA, EN_EVALUACION, APROBADA, RECHAZADA |
| TipoNotario | CREDIX, APORTADO |
| TipoInstitucion | PROPIA, EXTERNA |
| CanalNotificacion *(del script; no está en el PDF)* | CORREO, MENSAJERIA, SISTEMA |

### Traducción de estatus para el usuario final (propuesta)

| Estatus interno | Lo que ve el Dueño / Cliente |
|---|---|
| REGISTRADA | Recibimos tu propiedad |
| ASIGNADA | Ya tienes asesor |
| VALORADA | Valoración lista |
| EN_PAUSA | En pausa (con el motivo: documentos por corregir o propiedad por acondicionar) |
| PUBLICADA | Publicada |
| EN_NEGOCIACION | En negociación |
| VENDIDA / RENTADA | Operación concluida |
| CANCELADA | Cancelada |
