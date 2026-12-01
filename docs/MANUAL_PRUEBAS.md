# SAGI · Manual de pruebas

Guía para **probar a mano toda la aplicación, con todos sus flujos**, perfil por perfil. Está pensada para quien prueba (tú, tu equipo): cada paso dice **quién** lo hace, **dónde** y **qué debe pasar**. Si algo no pasa como dice, es un hallazgo: anótalo en la [hoja de resultados](#5-hoja-de-resultados).

| | |
|---|---|
| **Tiempo estimado** | Los escenarios 1 a 4 (lo esencial): ~2 h. Todos los escenarios: ~4 h. |
| **Qué necesitas** | Docker Desktop abierto, 3 terminales, Chrome y un rato sin interrupciones. |
| **Qué no cubre** | Pruebas de carga y de seguridad avanzada: están automatizadas ([sección 4](#4-pruebas-automáticas-complemento)). Publicar en un servidor real. |

Cómo leer las tablas: **☐** = por probar. Cámbialo a **✅** si pasó o **❌** si falló. «Esperado» es lo que debes ver.

---

## 1. Preparación

### 1.1 Levantar todo

Desde la carpeta del proyecto, en tres terminales:

```bash
# Terminal 1 · base de datos (Docker Desktop debe estar abierto)
cd db && docker compose up -d
./migrar.sh --estado          # deben salir TODAS «aplicada» (hasta la 011)

# Terminal 2 · backend  →  http://localhost:3000/api
cd backend && npx prisma db seed          # solo la primera vez (crea las cuentas de prueba)
npm run build && node dist/src/main.js    # o: npm run start:dev

# Terminal 3 · frontend  →  http://localhost:5173
cd frontend && npm run dev
```

**Comprueba que vive:** abre <http://localhost:3000/api/salud> (debe responder algo, no error) y luego <http://localhost:5173> (debe verse la pantalla «Bienvenido»).

> Si cambias código del backend hay que repetir `npm run build` y reiniciar. El frontend se recarga solo.

### 1.2 Las cuentas

Todas terminan en `@sagi.test`. **Cada una tiene su propia contraseña** en `backend/prisma/cuentas-desarrollo.json` (para verlas: `cat backend/prisma/cuentas-desarrollo.json`).

| Cuenta | Perfil | Menú que debe ver |
|---|---|---|
| `cliente@` | Dueño / Cliente | Inicio · Mis propiedades · Buscar · Mi actividad · Avisos |
| `gerente.culiacan@` | Gerente de Plaza (Culiacán) | Inicio · Mi plaza · Solicitudes · Avisos |
| `gerente.mazatlan@` | Gerente de Plaza (Mazatlán) | Inicio · Mi plaza · Solicitudes · Avisos |
| `asesor1@` (Laura Pérez) | Asesor, Culiacán | Inicio · Mis casos · Interesados · Ofertas · Avisos |
| `asesor2@` (Miguel Ángel Soto) | Asesor, Culiacán | ídem |
| `asesor3@` (Daniela Ruiz) | Asesor, Mazatlán | ídem |
| `secretaria@` | Secretaria | Inicio · Agenda · Avisos |
| `legal@` | Área Legal | Inicio · Revisión · Avisos |
| `comercial@` | Gerencia Comercial | Inicio · Sin plaza · Reportes · Comisiones · Avisos |
| `admin.propiedades@` | Gerencia Admin. de Propiedades | Inicio · Contratos · Avisos |
| `direccion@` | Dirección General | Inicio · Reportes · Comisiones · Avisos |

Además necesitas **un segundo cliente comprador**: en la pantalla de entrada toca **Crear cuenta** y regístrate como `comprador1@sagi.test` (nombre «Comprador Uno», teléfono de 10 dígitos, contraseña de 10+ caracteres). Para el escenario de ofertas conviene un **tercero** (`comprador2@`). Un dueño no oferta por su propia propiedad: usa compradores aparte.

### 1.3 Varios perfiles a la vez

La sesión vive en una cookie del navegador: si entras con otra cuenta en la misma ventana, **reemplaza** a la anterior. Para pasar de un perfil a otro sin salir cada vez, usa **una ventana por perfil**:

- Chrome normal (perfil 1) + ventana de incógnito (perfil 2) + otro perfil de Chrome (perfil 3), o
- Un navegador distinto para cada rol (Chrome, Safari, Firefox).

Rotula cada ventana («Dueño», «Gerente», «Asesor»…). Los escenarios cambian de rol muchas veces.

### 1.4 Archivos de prueba

Crea los documentos y fotos que vas a subir (PDF y PNG válidos, y varios **inválidos** para comprobar que se rechazan):

```bash
bash backend/test/generar-archivos-prueba.sh        # crea ~/Desktop/archivos-prueba
```

| Archivo | Para qué |
|---|---|
| `escritura.pdf`, `predial.pdf`, `libertad-de-gravamen.pdf` | Los 3 documentos legales de una propiedad |
| `contrato.pdf`, `identificacion.pdf` | Expediente de la operación (formalización) |
| `identificacion-cliente.pdf`, `comprobante-ingresos.pdf`, `referencia.pdf`, `aval.pdf` | Documentos del cliente que renta u oferta |
| `foto1.png` … `foto4.png` | Fotos válidas, de colores distintos para distinguirlas |
| `falso.pdf` | Un texto que se hace pasar por PDF → **debe rechazarse** |
| `ejecutable-disfrazado.pdf` | Firma de programa con extensión .pdf → **debe rechazarse** |
| `foto-demasiado-grande.png` (6 MB) | Pasa el 5 MB de las fotos → **debe rechazarse** |
| `documento-demasiado-grande.pdf` (11 MB) | Pasa el 10 MB de los documentos → **debe rechazarse** |

### 1.5 Ayudante para la base de datos

Algunas pruebas necesitan «mover el reloj» o ver un dato. Define esta función **una vez por terminal**, parado en la carpeta del proyecto:

```bash
bd() { docker exec -i sagi_mariadb mariadb -uroot -p"$(grep '^DB_ROOT_PASSWORD=' db/.env | cut -d= -f2-)" sagi "$@"; }
bd -e "select id, direccion, estatus from propiedad"      # prueba: debe listar propiedades
```

### 1.6 Límites que pueden estorbarte

- **Entrar:** máximo 10 intentos por minuto por equipo. **Registrarse:** 5 por minuto. Si ves *«Too Many Requests»* (429), espera un minuto.
- Reiniciar el backend reinicia esos contadores.

### 1.7 Qué es simulado (y está bien que lo sea)

- **Financieras:** CredixSofom y la institución externa son simuladores (reglas en el [escenario 2](#escenario-2--venta-con-crédito-hipotecario)).
- **Correo:** no se envían correos. Todo aviso llega **dentro de la aplicación** (campana *Avisos*).

### 1.8 Reglas de datos que usarás todo el tiempo

- **Plazas:** solo existen **Culiacán** y **Mazatlán**. La ciudad que escribe el dueño decide qué gerente recibe la solicitud (no importan mayúsculas ni acentos: `mazatlan` sirve; `CLN` no).
- **Carga máxima:** cada asesor atiende hasta 10 casos.
- **Fotos:** JPG/PNG/WEBP, 5 MB, hasta 20 por propiedad. **Documentos:** PDF/JPG/PNG, 10 MB.
- **Comisiones por defecto:** 2 % el asesor y 3 % SAGI, sobre el precio pactado.
- **Los escenarios dejan datos.** Se acumulan en tu base. Usa direcciones reconocibles (`Calle Prueba 101`, `Calle Prueba 102`…) para no confundirte.

---

## 2. El ciclo de vida completo

```
 DUEÑO registra            GERENTE asigna          SECRETARIA agenda        ASESOR valora
 (ciudad → plaza)   ─►     asesor            ─►    visita                ─► precio, fotos, documentos
   Recibida                 Asignada                                          Valorada
                                                                                 │  LEGAL revisa documentos
                                                                                 ▼  (rechazo ⇒ En pausa)
 CLIENTE busca ◄── catálogo ◄──────────────────────────────── ASESOR publica ── Publicada
   │ contacta u oferta
   ▼
 GERENTE confirma al asesor ─► ASESOR presenta la oferta al dueño ─► dueño: acepta / rechaza / contraoferta
                                                                         │ acepta
                                                                         ▼
                                                                    En negociación
                                                                         │ ASESOR inicia formalización
                                                                         ▼  notario · expediente (LEGAL) · crédito (si hay)
                                                                  Vendida  /  Rentada ──► comisiones
                                                                                          └► renta administrada: cobros mensuales
```

Estatus de una propiedad: **Recibida → Asignada → Valorada → Publicada → En negociación → Vendida / Rentada**, y **En pausa** o **Cancelada** como desvíos.

---

## 3. Escenarios de prueba

### Escenario 1 · Venta al contado, camino feliz

**La columna vertebral:** recorre todos los perfiles. Hazlo primero y completo. Al terminar tendrás una propiedad **Vendida** con sus comisiones.

Datos: *Casa, Calle Prueba 101, colonia Centro, **Culiacán**, precio esperado 2,000,000.*

#### A · El dueño registra su propiedad

| # | Perfil | Dónde | Acción | Esperado | |
|---|---|---|---|---|---|
| 1 | Dueño `cliente@` | Entrar | Inicia sesión | Pantalla *Inicio* con «Hola, …» y tarjetas *Vender o rentar mi propiedad*, *Ver cómo van mis propiedades*, *Buscar una propiedad* | ☐ |
| 2 | Dueño | Inicio → **Vender o rentar mi propiedad** | Paso 1: elige **Venderla** → Continuar | Avanza al paso 2. Barra «Paso 2 de 5» | ☐ |
| 3 | Dueño | Paso 2 | Tipo **Casa**, calle `Calle Prueba 101`, colonia `Centro`, ciudad `Culiacán` → Continuar | Avanza. Sale «Avance guardado» | ☐ |
| 4 | Dueño | Paso 3 | Precio esperado `2000000`, descripción libre → Continuar | Avanza | ☐ |
| 5 | Dueño | Paso 4 (Fotos) | **Agregar fotos**: `foto1.png` y `foto2.png` | Se ven 2 miniaturas con botón de quitar | ☐ |
| 6 | Dueño | Paso 5 (Revisa) | Revisa los datos («Fotos: 2 foto(s)») → **Enviar mi propiedad** | Pantalla «¡Listo! Recibimos tu propiedad» | ☐ |
| 7 | Dueño | Avisos (campana) | Abre | Aviso **«Recibimos tu propiedad»** | ☐ |
| 8 | Dueño | Mis propiedades | Mira la tarjeta | Estatus *Recibida*, línea de tiempo, sección *Fotografías* con las 2 fotos | ☐ |

#### B · El gerente asigna asesor

| # | Perfil | Dónde | Acción | Esperado | |
|---|---|---|---|---|---|
| 9 | Gerente `gerente.culiacan@` | Avisos | Abre | Aviso «Hay una propiedad en venta en Culiacán esperando asesor» | ☐ |
| 10 | Gerente | **Mi plaza** → pestaña *Por asignar (1)* | Mira la tarjeta | Dirección, dueño, **semáforo verde «En tiempo»** | ☐ |
| 11 | Gerente | **Ver solicitud completa** | Revisa la ficha | Dueño con **teléfono y correo**, datos de la propiedad, **las 2 fotos**, documentos (vacío), historial con «Solicitud registrada» | ☐ |
| 12 | Gerente | Mi plaza → *Por asignar* | Elige **Laura Pérez** → **Asignar** | La solicitud sale de *Por asignar*. En **Historial de solicitudes** aparece como *Asignada*. La tarjeta de Laura sube a «1 de 10 casos» (o +1) | ☐ |
| 13 | Dueño | Avisos y Mis propiedades | Revisa | Aviso **«Ya tienes asesor»**; la tarjeta muestra a Laura y su teléfono | ☐ |
| 14 | Asesor `asesor1@` | Avisos | Revisa | Aviso **«Tienes un caso nuevo»** | ☐ |

#### C · La secretaria agenda la visita de valoración

| # | Perfil | Dónde | Acción | Esperado | |
|---|---|---|---|---|---|
| 15 | Secretaria | **Agenda** (con *Todos los asesores* o *Laura Pérez*) | Mira «Esperan una cita de valoración (1)» | Aparece `Calle Prueba 101`, con su asesor | ☐ |
| 16 | Secretaria | Esperan una cita | Elige fecha (hoy o futura) y hora (8:00 a 19:00, cada 30 min) → **Agendar visita de valoración** | La visita aparece en la agenda de Laura ese día | ☐ |
| 17 | Secretaria | La visita | **Confirmar con el dueño** | Estado *Confirmada* | ☐ |
| 18 | Dueño / Asesor | Avisos | Revisa | Ambos recibieron aviso de la cita | ☐ |

#### D · El asesor valora

| # | Perfil | Dónde | Acción | Esperado | |
|---|---|---|---|---|---|
| 19 | Asesor | **Mis casos** | Mira el caso | Datos del dueño (teléfono y correo); arriba, **Próximas visitas** con la visita agendada | ☐ |
| 20 | Asesor | Caso → **Valorar y publicar** → *Valoración* | Precio `2100000`, descripción y condiciones → **Guardar valoración** | Estatus *Valorada*. La sección *Publicación* dice «Todavía no se puede publicar» y explica qué falta | ☐ |
| 21 | Asesor | *Fotografías* | Observa | Ve las **2 fotos del dueño**. Agrega `foto3.png` y quita una | ☐ |
| 22 | Asesor | *Documentos legales* | Sube `escritura.pdf`, `predial.pdf` y `libertad-de-gravamen.pdf` | Los 3 quedan «En revisión». Publicación sigue bloqueada («falta aprobación») | ☐ |

#### E · El Área Legal revisa

| # | Perfil | Dónde | Acción | Esperado | |
|---|---|---|---|---|---|
| 23 | Legal `legal@` | **Revisión** | Mira la lista | **Una sola tarjeta** para `Calle Prueba 101`, con «3 documentos por revisar» y los tres adentro, en la sección «Documentos de la propiedad» | ☐ |
| 24 | Legal | Cada documento | **Ver documento** | Se abre en pantalla | ☐ |
| 25 | Legal | Cada documento | **Aprobar** (los tres) | La tarjeta desaparece y la lista queda «Todo al día» | ☐ |

#### F · El asesor publica

| # | Perfil | Dónde | Acción | Esperado | |
|---|---|---|---|---|---|
| 26 | Asesor | Caso → *Publicación* | Lee el mensaje | «Todo en orden: puedes publicarla.» | ☐ |
| 27 | Asesor | *Publicación* | **Publicar propiedad** → confirma | Estatus **Publicada** | ☐ |
| 28 | Dueño | Mis propiedades | Revisa | Estatus *Publicada*. Las fotos ya **no se pueden quitar ni agregar** (dice que lo hace el asesor) | ☐ |

#### G · Un cliente busca y pide contacto

| # | Perfil | Dónde | Acción | Esperado | |
|---|---|---|---|---|---|
| 29 | Comprador `comprador1@` | **Buscar** | **Quiero** *Comprar*, **Ciudad** *Culiacán*, **Tipo** *Casa* | Aparece la tarjeta con su foto y precio. En *Ciudad* se ven Culiacán y Mazatlán | ☐ |
| 30 | Comprador | Tarjeta → ficha | Revisa | Fotos, precio, descripción, condiciones. **No** muestra dirección exacta ni datos del dueño | ☐ |
| 31 | Comprador | Ficha | **Contactar al asesor**, escribe un mensaje → **Enviar solicitud** | Confirmación. En *Mi actividad* ve **desde el primer momento** «Tu asesor te va a contactar» con **Laura Pérez y su teléfono** (ya no hay «En revisión»). En Avisos: «Tu asesor es Laura Pérez» | ☐ |
| 32 | Asesor | **Interesados** y Avisos | Mira | **De inmediato** ve al cliente con su mensaje; aviso «Un cliente quiere contactarte» (trae el nombre y lo que escribió). **No** hubo que esperar al gerente | ☐ |
| 33 | Secretaria `secretaria@` | Avisos y **Agenda** (sin elegir asesor) | Mira; toca el aviso | Aviso **«Cliente por agendar»** que dice **comprar** o **rentar**; al tocarlo abre la Agenda con el asesor ya elegido; en **Clientes por agendar (1)** aparece el comprador con su etiqueta *Compra*, su mensaje y teléfono | ☐ |
| 34 | Secretaria | Clientes por agendar | Fecha de mañana y hora `10:30` → **Agendar visita con el cliente** | La visita aparece en el día como **«Visita de cliente»**, con «Cliente: …», y el cliente sale de la lista | ☐ |
| 35 | Comprador | Avisos y Mi actividad | Revisa | Aviso «Visita agendada» (no el dueño); en su solicitud: «Tu visita: … a las 10:30». La Secretaria la **confirma con el cliente** y le llega «Visita confirmada» | ☐ |
| 36 | Asesor | Interesados y *Mis casos* | Revisa | Ve la visita agendada (en *Próximas visitas*, con los datos del cliente). Toca **Ya lo contacté** | ☐ |
| 37 | Gerente | **Solicitudes** | Abre | **Supervisa**: ve la solicitud, quién la atiende y la visita; **no hay botón de confirmar** | ☐ |

#### H · Oferta, aceptación y formalización

| # | Perfil | Dónde | Acción | Esperado | |
|---|---|---|---|---|---|
| 38 | Comprador | Ficha → **Hacer una oferta** | Monto `2000000` → **Enviar mi oferta** (documentos opcionales) | Confirmación. Va **directo al asesor**, sin pasar por el gerente | ☐ |
| 39 | Dueño | Avisos | Revisa | **No** recibe aviso de la oferta (SAGI es intermediario: la presenta el asesor) | ☐ |
| 40 | Asesor | **Ofertas** | Mira | La propiedad con la oferta de 2,000,000 y los datos del comprador | ☐ |
| 41 | Asesor | La oferta | **El dueño acepta** | La propiedad pasa a **En negociación**. El comprador recibe aviso de aceptación | ☐ |
| 42 | Asesor | La oferta aceptada | **Iniciar formalización**: elige notario → confirmar | Abre la pantalla de la operación | ☐ |
| 43 | Asesor | Operación | Intenta **Formalizar ante notario** sin expediente | **Bloqueado** y explica qué falta («Falta subir: Contrato, Identificación») | ☐ |
| 44 | Asesor | Expediente | Sube `contrato.pdf` e `identificacion.pdf` | Quedan «En revisión»; sigue bloqueado | ☐ |
| 45 | Legal | Revisión | Aprueba los 2 documentos del expediente | Lista «Todo al día» | ☐ |
| 46 | Asesor | Operación | Pon **Fecha de firma ante el notario** → **Formalizar ante notario** | Propiedad **Vendida**. Se calculan **2 comisiones: 40,000 (2 %) y 60,000 (3 %)** sobre 2,000,000. La carga de Laura baja 1 | ☐ |
| 47 | Dueño / Gerente | Avisos | Revisa | Ambos reciben aviso del cierre | ☐ |

#### I · Cómo se ve al final

| # | Perfil | Dónde | Esperado | |
|---|---|---|---|---|
| 48 | Gerente | Mi plaza → *Historial de solicitudes* | La propiedad figura *Vendida*. En su **ficha**, el historial lista los movimientos desde «Solicitud registrada» hasta la venta, en orden | ☐ |
| 49 | Gerente | Mi plaza → tarjeta de **Laura Pérez** | Su ficha muestra el caso en la pestaña **Concluidos (1)** | ☐ |
| 50 | Comprador | Buscar | `Calle Prueba 101` **ya no aparece** | ☐ |
| 51 | Comercial `comercial@` | **Reportes** | Reflejan 1 operación y las comisiones del mes | ☐ |
| 52 | Comercial | **Comisiones** | Vigentes 2 % y 3 % | ☐ |

---

### Escenario 2 · Venta con crédito hipotecario

Reglas de las financieras simuladas (para poder recorrer todos los caminos):

| Institución | Aprueba | Rechaza | Otro |
|---|---|---|---|
| **CredixSofom** | hasta **3,000,000** | más de 3,000,000 | — |
| **Institución externa** | hasta **2,000,000** | más de 2,000,000 | pide **coacreditado** desde 1,200,000 |

El crédito **no puede ser mayor al precio pactado**. Cada **Consultar estatus con la financiera** avanza un paso: *Enviada → En evaluación → Aprobada o Rechazada*.

**Punto de partida de cada caso:** una operación **en proceso** con precio pactado de **4,000,000**. Para llegar ahí repite el Escenario 1 hasta el paso 42, valorando la propiedad en `4000000` y con una oferta del comprador de `4000000` (`Calle Prueba 201`, `202`, … una por caso). El caso 2e deja la propiedad otra vez *Publicada*, así que ese puedes repetirlo con una oferta nueva.

| Caso | Pasos | Esperado | |
|---|---|---|---|
| **2a. Crédito aprobado** | Operación → **Solicitar crédito hipotecario** · Institución *CredixSofom* · Monto `2500000` · **Enviar solicitud**. Luego **Consultar estatus con la financiera** dos veces | Sale un **folio** (SOF-…). 1.ª consulta: *En evaluación*; 2.ª: *Aprobada*. Mientras está en trámite, **no se puede formalizar** (el sistema lo explica). Aprobada, con expediente aprobado sí se formaliza | ☐ |
| **2b. Crédito mayor al precio** | Monto `5000000` | Error: «El crédito no puede ser mayor al precio pactado (4,000,000)» | ☐ |
| **2c. Rechazo → nueva solicitud** | CredixSofom · `3500000` · consulta dos veces | *Rechazada*. Aparece «El crédito fue rechazado. ¿Qué hacen?» con tres salidas. Elige **Hacer una nueva solicitud** → *Institución externa* · `1500000` | ☐ |
| | | La externa dice «pide un coacreditado para este monto». Dos consultas → *Aprobada*. Queda el **historial de las dos solicitudes** | ☐ |
| **2d. Rechazo → pagar de contado** | CredixSofom · `3500000` · consulta dos veces → **Pagar de contado** | Operación «Se pagará de contado»; la ficha **ya no bloquea por crédito**; se puede formalizar | ☐ |
| **2e. Rechazo → cancelar** | CredixSofom · `3500000` · consulta dos veces → **Cancelar la operación** (más abajo) → escribe motivo | Operación cancelada con el motivo guardado. **La propiedad vuelve a *Publicada*** y reaparece en Buscar | ☐ |
| **2f. Una a la vez** | Con una solicitud en trámite (*Enviada* o *En evaluación*) | **No** se puede hacer otra solicitud hasta que la financiera responda | ☐ |

---

### Escenario 3 · Renta administrada por SAGI

Datos: *Departamento, Calle Prueba 301, **Culiacán**, renta esperada 15,000.*

| # | Perfil | Acción | Esperado | |
|---|---|---|---|---|
| 1 | Dueño | Registrar propiedad: paso 1 **Rentarla** | Aparece la pregunta «¿Quieres que SAGI administre tu renta?» y **no deja continuar sin elegir** | ☐ |
| 2 | Dueño | Elige **Sí, que SAGI la administre** y completa el registro | «¡Listo!» | ☐ |
| 3 | Gerente → Secretaria → Asesor → Legal | Repite los pasos del Escenario 1 (asignar, agendar, valorar con **renta mensual 15000**, subir y aprobar los 3 documentos, **Publicar propiedad**) | Propiedad *Publicada* | ☐ |
| 4 | Comprador | Buscar → **Quiero** *Rentar* → **Más filtros** → marca administradas por SAGI | La propiedad aparece | ☐ |
| 5 | Comprador | Ficha → **Solicitar la renta**, monto `15000` | El botón de enviar **dice qué documentos faltan** (identificación, comprobante de ingresos, referencia) | ☐ |
| 6 | Comprador | Sube `falso.pdf` como identificación | **Rechazado** («debe ser PDF, JPG o PNG») | ☐ |
| 7 | Comprador | Sube `identificacion-cliente.pdf`, `comprobante-ingresos.pdf`, `referencia.pdf` (el aval es opcional) → **Enviar mi solicitud** | Se envía | ☐ |
| 8 | Asesor | Ofertas → **El dueño acepta** → **Iniciar formalización** | Pide **Nombre del notario**, **Inicio del contrato**, **Plazo (meses)** y **Depósito (MXN)**; sin fecha de inicio **no deja** | ☐ |
| 9 | Asesor | Inicio del contrato: **hace 3 meses**, plazo `12`, depósito `15000` (`date -v-3m +%Y-%m-%d` te da la fecha) | Operación de arrendamiento iniciada | ☐ |
| 10 | Asesor + Legal | Sube `contrato.pdf` e `identificacion.pdf`; Legal los aprueba; **Formalizar ante notario** | Propiedad **Rentada** | ☐ |
| 11 | Admin. Propiedades `admin.propiedades@` | **Contratos** | Aparece el contrato con **pagos atrasados y adeudo** (con inicio hace 3 meses, 3 atrasos: el pago del mismo día todavía es a tiempo) | ☐ |
| 12 | Admin. Propiedades | **Ver cobros** | Calendario de 12 cobros mensuales, vencimiento el mismo día del mes del inicio | ☐ |
| 13 | Admin. Propiedades | **Registrar un pago recibido**: elige un mes atrasado y confirma | Ese mes queda *Pagado*; baja el adeudo | ☐ |
| 14 | Asesor | Operación | Ve el calendario de cobros **solo lectura** (no puede registrar pagos) | ☐ |
| 15 | Terminal | `cd backend && node test/e2e/tareas.cjs atrasos` | Imprime algo como `[3,0,0]` (3 pagos marcados como atrasados): la primera pasada actúa, las demás dan **0** (no repiten) | ☐ |
| 16 | Admin. Propiedades y Asesor | Avisos | Un aviso por contrato con atrasos | ☐ |
| 17 | Cancelar | Otra renta: en la operación, **Cancelar la operación** con motivo | La propiedad vuelve a *Publicada*; se puede solicitar de nuevo | ☐ |
| 18 | Asesor | Una renta *Publicada*: **Pausar: no es habitable** con motivo | Propiedad *En pausa* con el motivo visible; **Ya lo resolví: reanudar** la regresa | ☐ |

---

### Escenario 4 · Ofertas y contraofertas (sin espera del gerente)

Parte de una propiedad **publicada** (repite el Escenario 1, pasos 1 a 27, con `Calle Prueba 401`).

| # | Perfil | Acción | Esperado | |
|---|---|---|---|---|
| 1 | Comprador 1 | **Sin haber pedido contacto**, hace una oferta de `1800000` | Se envía. En Avisos: «Recibimos tu oferta», con el nombre y teléfono de su asesor (ya no dice «esperando confirmación») | ☐ |
| 2 | Comprador 2 | También oferta `1900000` | Se envía | ☐ |
| 3 | Asesor | **Ofertas** y Avisos | **Las ve de inmediato** y recibe un aviso **«Nueva oferta»** por cada una, sin esperar a nadie | ☐ |
| 4 | Secretaria | Avisos | Dos avisos **«Cliente por agendar»** (se creó la solicitud de cada comprador) | ☐ |
| 5 | Gerente | **Solicitudes** | **Ya no** recibe «Nueva oferta por asignar». Ve las dos solicitudes marcadas con **oferta activa** y **sin opción de reasignar** («la lleva el asesor de la propiedad») | ☐ |
| 6 | Gerente | Intenta reasignar una de ellas (por la API o por otra pantalla) | **Bloqueado**: «ya presentó una oferta: la atiende el asesor de la propiedad» | ☐ |
| 7 | Asesor | Ofertas | Las ofertas aparecen **de mayor a menor**: 1,900,000 y 1,800,000, con datos del cliente | ☐ |
| 8 | Dueño | Avisos | Sigue **sin recibir** aviso directo | ☐ |
| 9 | Asesor | En la de 1,800,000: **Contraoferta** · `Monto que propone el dueño` = `1850000` → **Enviar contraoferta** | Estado de esa oferta: contraoferta | ☐ |
| 10 | Comprador 1 | Mi actividad → Mis ofertas | «El dueño te hizo una contraoferta» con botones **Aceptar contraoferta**, **Mejorar mi oferta** y **Desistir** | ☐ |
| 11 | Comprador 1 | **Mejorar mi oferta** · `Tu nuevo monto` = `1840000` → **Enviar nueva oferta** | Vuelve a «Esperando respuesta del dueño» (esto se puede repetir) | ☐ |
| 12 | Asesor | **El dueño acepta** en la de 1,900,000 (Comprador 2) | Propiedad **En negociación** | ☐ |
| 13 | Asesor | Mira la oferta de Comprador 1 | **No se puede aceptar**: solo una oferta se acepta por propiedad (el motivo se muestra en pantalla) | ☐ |
| 14 | Comprador 2 | Mi actividad → **Desistir** en su oferta aceptada (antes de firmar) | La propiedad **vuelve al catálogo** (*Publicada*) | ☐ |
| 15 | Asesor | En la oferta de Comprador 1 (la mejorada, 1,840,000): **El dueño rechaza** | La oferta se cierra | ☐ |
| 16 | Comprador 1 | Mi actividad | Ve su oferta como **No fue aceptada**; la propiedad sigue disponible | ☐ |
| 17 | Comprador 1 | Vuelve a ofertar `1950000` | Ahora sí se puede | ☐ |
| 18 | Comprador 1 | Intenta hacer **una segunda oferta** mientras la anterior sigue activa | Se rechaza: ya tiene una oferta en esa propiedad | ☐ |
| 19 | Comprador 2 | Vuelve a ofertar `1700000` (queda pendiente) | Se envía; el asesor la ve de inmediato | ☐ |
| 20 | Asesor | Acepta la oferta de Comprador 1 y llévala hasta **Formalizar ante notario** (Escenario 1, pasos 41 a 46) | Al formalizar, **la oferta que no ganó (la de Comprador 2) se cierra sola** y él recibe aviso de que la propiedad ya no está disponible | ☐ |

---

### Escenario 5 · Cambios de asesor

Con la propiedad `Calle Prueba 101` (o cualquiera *Asignada* con un asesor):

| # | Perfil | Acción | Esperado | |
|---|---|---|---|---|
| 1 | Gerente Culiacán | Mi plaza → *Historial de solicitudes* → en una propiedad con asesor, elige **otro asesor** | Aparece **«¿Por qué cambias de asesor?»** y el botón *Reasignar* **sigue deshabilitado** | ☐ |
| 2 | Gerente | Elige **Otro motivo** sin escribir detalle | Sigue deshabilitado (el detalle es obligatorio) | ☐ |
| 3 | Gerente | Elige **Vacaciones**, detalle «del 1 al 15 de diciembre» → **Reasignar** | Se reasigna. El asesor anterior baja 1 de carga y el nuevo sube 1 | ☐ |
| 4 | Asesor nuevo | Avisos | Aviso «Tienes un caso nuevo» | ☐ |
| 5 | Gerente | **Ver solicitud completa** → *Historial* | Se ve «Reasignación de X a Y» y un recuadro **«Motivo del cambio: Vacaciones: del 1 al 15 de diciembre»** | ☐ |
| 6 | **Dueño** | Mis propiedades → *Historial de cambios* | Ve que cambió su asesor, pero **no ve el motivo** (es interno) | ☐ |
| 7 | Gerente | Asignar por **primera vez** una propiedad *Por asignar* | **No** pide motivo | ☐ |
| 8 | Asesor | En un caso recién asignado (*Asignada*): **No puedo atender este caso** | El caso regresa a *Por asignar*. El gerente recibe «Un asesor devolvió un caso» | ☐ |
| 9 | Asesor | En un caso ya *Valorada*/*Publicada* | **No** aparece ese botón | ☐ |
| 10 | Gerente | Simula un asesor **al máximo de carga**. Primero anota su carga: `bd -e "select nombre, carga_actual, carga_maxima from asesor"`. Luego: `bd -e "update asesor set carga_actual = carga_maxima where correo='asesor2@sagi.test'"`. Intenta asignarle una propiedad a Miguel Ángel | En la lista dice «(carga máxima)» y aparece «ya tiene su carga máxima», con una **casilla** para asignarle de todos modos. Sin marcarla no deja | ☐ |
| 11 | — | **Restaura** su carga al valor que anotaste: `bd -e "update asesor set carga_actual = <valor anotado> where correo='asesor2@sagi.test'"` | | ☐ |
| 12 | Gerente Mazatlán | Mi plaza | **No ve** las propiedades de Culiacán ni a sus asesores | ☐ |
| 13 | Gerente | Tarjeta de un asesor | Abre su ficha con contacto, carga y casos en pestañas **Casos activos** y **Concluidos** | ☐ |
| 14 | Gerente | *Historial de solicitudes* | Los filtros por **Estatus** y **Asesor** y la **búsqueda** (por dirección o dueño) reducen la lista; el contador «N de M solicitudes» se actualiza | ☐ |

---

### Escenario 6 · Documentos rechazados, pausas y edición

| # | Perfil | Acción | Esperado | |
|---|---|---|---|---|
| 1 | Asesor | En una propiedad *Valorada*, sube los 3 documentos | *En revisión* | ☐ |
| 2 | Legal | **Rechazar…** la escritura **sin escribir** qué corregir | El botón **Confirmar rechazo** está deshabilitado | ☐ |
| 3 | Legal | Rechaza con la observación «Falta firma» | Documento *Rechazado* | ☐ |
| 4 | Dueño y Asesor | Revisa | La propiedad queda **En pausa** con el motivo visible; el asesor recibió el mensaje de Legal | ☐ |
| 5 | Asesor | Sube una versión nueva de la escritura → **Ya lo resolví: reanudar** | Sale de pausa | ☐ |
| 5a | Legal | Avisos | Aviso **«Documento corregido por revisar»** (uno solo). Al tocarlo abre la Revisión con **esa propiedad resaltada** | ☐ |
| 5b | Legal | Revisión | Aparece **solo la versión nueva** de la escritura; la rechazada ya no está | ☐ |
| 5c | Gerente | Ver solicitud completa → *Documentos legales* | **Una fila por documento**: la escritura figura *En revisión* con la nota «Versión corregida (en revisión): la anterior fue rechazada («Falta firma»)». **No** aparece el «Rechazado» viejo como otra fila | ☐ |
| 6 | Legal | Aprueba todos | Se puede **Publicar propiedad**. El gerente ve las filas *Aprobadas* (la escritura con la nota de que la versión anterior se rechazó) | ☐ |
| 7 | Asesor | En la propiedad *Publicada*: **Editar la ficha publicada** → cambia precio y descripción → **Guardar cambios** | Se guarda; **cada cambio queda en el historial** | ☐ |
| 8 | Legal | Rechaza un documento **del expediente de una operación** | La propiedad **no** se pausa (solo los documentos de la propiedad pausan) | ☐ |
| 9 | Legal | Revisa la lista | **No ve** los documentos financieros que los clientes adjuntan a sus ofertas | ☐ |

#### Archivos inválidos (en cualquier pantalla que suba archivos)

| Archivo | Dónde probar | Esperado | |
|---|---|---|---|
| `falso.pdf` | Documento legal, expediente, documentos de oferta | Rechazado (el contenido real no es PDF) | ☐ |
| `ejecutable-disfrazado.pdf` | Ídem | Rechazado | ☐ |
| `documento-demasiado-grande.pdf` | Ídem | Rechazado: «pesa demasiado… máximo 10 MB» | ☐ |
| `foto-demasiado-grande.png` | Fotos (dueño, asesor, registro) | Rechazado: máximo 5 MB | ☐ |
| `escritura.pdf` como **foto** | Fotos | Rechazado: «La foto debe ser JPG, PNG o WEBP» | ☐ |
| `foto1.png` como **documento legal** | Documentos legales | **Aceptado** (los documentos admiten PDF, JPG y PNG) | ☐ |

---

### Escenario 7 · Fotos del dueño y del asesor

| # | Perfil | Acción | Esperado | |
|---|---|---|---|---|
| 1 | Dueño | Mis propiedades → una propiedad *Recibida* → **Agregar fotos** | Se suben y se ven | ☐ |
| 2 | Dueño | Quitar una foto (confirma) | Desaparece | ☐ |
| 3 | Asesor | Con la propiedad ya *Asignada*, el dueño sube su **primera** foto | El asesor recibe **«El dueño agregó fotos»** (una vez, no por cada foto) | ☐ |
| 4 | Asesor | En su ficha | Ve las del dueño, agrega y quita | ☐ |
| 5 | Dueño | Con la propiedad **Publicada** | La sección *Fotografías* **no tiene** botones de agregar ni quitar; avisa que lo hace el asesor | ☐ |
| 6 | Asesor | Con la propiedad *Publicada* | **Sí** puede cambiar fotos (queda en el historial de ediciones) | ☐ |
| 7 | Dueño | Registro nuevo: sube fotos y **abandona** el registro a medias, vuelve | Retoma los datos, pero **las fotos hay que elegirlas otra vez** (así está documentado) | ☐ |

---

### Escenario 8 · Agenda de la secretaria

| # | Acción | Esperado | |
|---|---|---|---|
| 1 | Agenda dos visitas distintas **al mismo asesor a la misma hora** (necesitas 2 propiedades *Asignada*) | La segunda **se rechaza** y explica el traslape | ☐ |
| 2 | Misma hora, pero con **otro asesor** | Sí se permite | ☐ |
| 3 | **Reprogramar** una visita → nuevo horario → **Guardar nuevo horario** | Se mueve; dueño y asesor reciben aviso | ☐ |
| 4 | Reprograma a una hora que ya ocupa el mismo asesor | Se rechaza por traslape | ☐ |
| 5 | **Cancelar** una visita | Desaparece de la agenda; dueño y asesor reciben aviso | ☐ |
| 6 | Revisa que las horas disponibles sean de **8:00 a 19:00, cada 30 min** | ☐ |
| 7 | Agenda una visita para **mañana a primera hora o dentro de las próximas 24 h** y corre `cd backend && node test/e2e/tareas.cjs visitas` | Primera pasada avisa («Recordatorio de visita»); las siguientes no repiten | ☐ |

#### Visitas con clientes
| # | Acción | Esperado | |
|---|---|---|---|
| 8 | Un cliente pide contacto con un asesor (en una propiedad **en renta** y en otra **en venta**). Entra la Secretaria → **Agenda**, **sin elegir asesor** | Hay dos avisos **«Cliente por agendar»**: uno dice «quiere **rentar**… (renta publicada de $…)» y el otro «quiere **comprar**…». En **Clientes por agendar** aparecen **los de todos los asesores**, con etiqueta *Renta*/*Compra*, el monto y el nombre del asesor | ☐ |
| 9 | **Agendar visita con el cliente** (fecha y hora) | Aparece en el día como **«Visita de cliente»**; se confirma **con el cliente** (no con el dueño) y el cliente sale de la lista | ☐ |
| 10 | Agenda a otro cliente **a la misma hora del mismo asesor** (o a la hora de una valoración suya) | **Se rechaza** y explica el traslape: el calendario del asesor es uno solo | ☐ |
| 11 | Intenta agendar **una segunda visita** al mismo cliente por la misma propiedad | Se rechaza: ya tiene una visita agendada («Usa Reprogramar») | ☐ |
| 12 | **Confirmar**, **Reprogramar** y **Cancelar** esa visita | Los avisos («Visita confirmada», «Cambió tu visita», «Visita cancelada») le llegan **al cliente y al asesor**, no al dueño de la propiedad | ☐ |
| 13 | Cancela la visita | El cliente **vuelve** a «Clientes por agendar» | ☐ |
| 14 | Agenda una visita de cliente para dentro de las próximas 24 h y corre `node test/e2e/tareas.cjs visitas` | El recordatorio le llega **al cliente** (y al asesor), no al dueño; no se repite | ☐ |
| 15 | Entra como asesor o gerente a `/agenda`, o consulta la API de clientes por agendar | Lo regresa al inicio / 403 (solo la Secretaria tiene ese permiso) | ☐ |

#### Calendario mensual
| # | Acción | Esperado | |
|---|---|---|---|
| 16 | Abre **Agenda** con *Todos los asesores* | Calendario del mes de lunes a domingo; hoy resaltado; cada día con visitas muestra marcas con **ícono y número** (*Valoración* y *Visita de cliente* distintas, con leyenda arriba) | ☐ |
| 17 | Usa las flechas de **mes anterior / siguiente** y el botón **Hoy** | Cambia el mes; **Hoy** vuelve al mes actual y selecciona hoy | ☐ |
| 18 | Toca un día con visitas | Abajo salen sus visitas, cada una con el **nombre de su asesor**; ahí se puede **Confirmar**, **Reprogramar** y **Cancelar** | ☐ |
| 19 | Elige un asesor concreto | El calendario solo muestra las visitas de ese asesor | ☐ |
| 20 | Toca un **día pasado** | Se ve, con el aviso «Es un día pasado…»; los formularios de agendar proponen hoy y no dejan fechas pasadas | ☐ |
| 21 | Abre desde un aviso **«Cliente por agendar»** (o escribe `/agenda?asesor=N`) | La Agenda abre con ese asesor ya elegido | ☐ |
| 22 | Reduce la ventana a ancho de celular (menos de 640 px) | El calendario pasa a **lista de la semana**, con flechas de semana; no hay barra horizontal | ☐ |

---

### Escenario 9 · Contacto directo y supervisión del gerente

| # | Perfil | Acción | Esperado | |
|---|---|---|---|---|
| 1 | Comprador | Pide contacto por una propiedad | El asesor la recibe **de inmediato**; el comprador ve a su asesor y su teléfono desde el primer momento | ☐ |
| 2 | Comprador | Intenta pedir contacto **otra vez** por la misma propiedad | Se rechaza (solo una solicitud por propiedad) | ☐ |
| 3 | Gerente | **Solicitudes** → filtros *Todas*, *Sin visita agendada*, *Con visita*, *Atendidas o cerradas* | Cada filtro reduce la lista; el contador «N de M solicitudes» se actualiza. Arriba avisa cuántos clientes esperan visita | ☐ |
| 4 | Gerente | En una solicitud **sin visita y sin oferta**: elige **otro asesor** de su plaza → **Reasignar a …** | Se reasigna. Llegan avisos al asesor nuevo («Te asignaron un cliente»), al anterior («Reasignaron a un cliente») y al cliente («Cambió tu asesor», con el teléfono del nuevo) | ☐ |
| 5 | Asesor nuevo / anterior | Interesados | El nuevo ya ve al cliente; el anterior ya no | ☐ |
| 6 | Gerente | Intenta reasignar a un asesor **de otra plaza** (por la API) | Se rechaza: «Elige un asesor de tu plaza» | ☐ |
| 7 | Secretaria | Agenda la visita de ese cliente. Después el gerente intenta **reasignarlo** | **Bloqueado**: «ya tiene una visita agendada… cancélala o reprográmala en la Agenda antes de reasignar». La tarjeta explica el motivo | ☐ |
| 8 | Gerente de **otra** plaza | Solicitudes | No ve esta solicitud | ☐ |
| 9 | Asesor | Intenta reasignar (por la API) | 403: no es una acción suya | ☐ |
| 10 | Cualquiera | Busca el paso de **«confirmar asesor»** | **Ya no existe**: ni botón en pantalla ni ruta | ☐ |

#### Escalamiento a las 24 h
| # | Acción | Esperado | |
|---|---|---|---|
| 11 | Deja una solicitud sin visita y envejécela 30 h: `bd -e "update solicitud_contacto set fecha = now() - interval 30 hour where id=ID"` | En **Solicitudes** del gerente sale con semáforo **rojo** («Sin visita: más de 24 h») | ☐ |
| 12 | `cd backend && node test/e2e/tareas.cjs solicitudes` | Imprime algo como `[1,0,0]`. El **gerente de esa plaza** recibe «Cliente sin visita agendada por más de 24 horas» (una sola vez), con enlace a Solicitudes | ☐ |
| 13 | **Reportes** (Comercial) | «Clientes sin visita agendada (24+ h)» cuenta esa solicitud; al agendarle visita, deja de contarla | ☐ |
| 14 | Una solicitud **con visita agendada**, o **atendida**, o de **menos de 24 h**, y la tarea otra vez | **No** se escalan | ☐ |

Automático: `cd backend && npm run e2e:contacto` (86 comprobaciones: contacto directo, agenda con clientes, reasignación, ofertas sin espera, escalamiento y el escáner de avisos).

---

### Escenario 10 · Búsqueda y alertas

| # | Perfil | Acción | Esperado | |
|---|---|---|---|---|
| 1 | Comprador | Buscar con filtros que no coinciden con nada | «Nada con esos filtros» y una **sugerencia** de qué filtro quitar con el número de resultados | ☐ |
| 2 | Comprador | **Más filtros**: rango de precio; marca *administradas por SAGI* | Los resultados respetan el rango y la marca | ☐ |
| 3 | Comprador | **Limpiar filtros** | Vuelven los valores iniciales | ☐ |
| 4 | Comprador | **Avisarme de nuevas** con unos filtros | Búsqueda guardada. Aparece en **Mi actividad** | ☐ |
| 5 | Asesor | Publica una propiedad que **coincide** con esa búsqueda | El comprador recibe un aviso «Se publicó una propiedad…» | ☐ |
| 6 | Comprador | Mi actividad → borrar la búsqueda (confirma) | Desaparece | ☐ |
| 7 | Comprador | Filtro **Ciudad** | Siempre muestra **Culiacán y Mazatlán**, aunque no haya publicadas allí | ☐ |
| 8 | Comprador | Intenta abrir `http://localhost:5173/buscar/<id>` de una propiedad **no publicada** | No la muestra (aparece como no encontrada) | ☐ |

---

### Escenario 11 · Ciudad correcta, ciudad sin plaza y Mazatlán

| # | Perfil | Acción | Esperado | |
|---|---|---|---|---|
| 1 | Dueño | Registra una propiedad con ciudad `mazatlan` (sin acento, minúsculas) | Se registra | ☐ |
| 2 | Gerente **Mazatlán** | Mi plaza | La ve en *Por asignar*; puede asignarla a **Daniela Ruiz** (la única de su plaza) | ☐ |
| 3 | Gerente **Culiacán** | Mi plaza | **No** la ve | ☐ |
| 4 | Dueño | Registra una propiedad en **venta** con ciudad `Tijuana` y otra en **renta** con ciudad `CLN` | En la pantalla final: «Aún no tenemos oficina en esa ciudad…». En *Mis propiedades* dicen que Gerencia Comercial las revisará | ☐ |
| 5 | Comercial | Avisos | Dos avisos **«Propiedad en una ciudad sin plaza»** | ☐ |
| 6 | Ambos gerentes | Mi plaza | **Ninguno** las ve | ☐ |
| 7 | Comercial | Menú **Sin plaza** | Arriba: «Hoy tenemos plaza en: Culiacán … y Mazatlán» (con los rangos de venta y renta si hay publicadas). Aparecen las dos solicitudes, con el contacto del dueño | ☐ |
| 8 | Comercial | En la de `Tijuana`: **Rechazar: no tenemos plaza** | Muestra «Esto es lo que recibirá el dueño» con el mensaje completo | ☐ |
| 9 | Comercial | Escribe una nota («Pronto abriremos en tu ciudad») → **Enviar rechazo** | La solicitud sale de la lista | ☐ |
| 10 | Dueño | Avisos y **Mis propiedades** | Aviso **«Tu propiedad no está disponible»** (no hay plaza en Tijuana, dónde sí hay, rangos, la nota). La propiedad figura **Rechazada**, sin línea de tiempo, con las ciudades donde sí hay plaza y el botón *Registrar otra propiedad* | ☐ |
| 11 | Gerente, asesor o dueño | Escribe `http://localhost:5173/sin-plaza` | Lo regresa al inicio (solo Comercial tiene ese permiso) | ☐ |
| 12 | Terminal | Adelanta la fecha de la rechazada (30 h) y corre `node test/e2e/tareas.cjs escalar` | **No** la escala: lo rechazado deja de avisarse | ☐ |

Automático: `cd backend && npm run e2e:sinplaza`.

> Si de verdad se abre una plaza nueva (por ejemplo Tijuana), se crea con su gerente desde la línea de comandos (`crear-usuario`, ver [GUIA_TECNICA](GUIA_TECNICA.md)) y después se asignan las propiedades pendientes desde **Sin plaza**.

---

### Escenario 12 · Reportes y comisiones

| # | Perfil | Acción | Esperado | |
|---|---|---|---|---|
| 1 | Comercial | **Reportes** | Propiedades por estatus y por plaza, ofertas, operaciones, comisiones por mes y **«requiere atención»** (sin asesor, solicitudes sin confirmar, sin ofertas 60 días, rentas atrasadas). Solo cifras generales | ☐ |
| 2 | Comercial | **Comisiones** → `Asesor (%)` = `2.5`, `SAGI (%)` = `3.5` → **Guardar nuevos porcentajes** | Quedan vigentes **desde hoy** y el historial lo muestra | ☐ |
| 3 | Comercial | Pon `30` en un porcentaje | **Se rechaza** (máximo 25 %) | ☐ |
| 4 | Asesor | Cierra una venta nueva | Las comisiones usan **2.5 % y 3.5 %**. Las operaciones **ya cerradas conservan** 2 % y 3 % | ☐ |
| 5 | Asesor | Intenta entrar a **Comisiones** (`/comisiones`) | Lo regresa al inicio: no tiene permiso | ☐ |
| 6 | Dirección | **Reportes** y **Comisiones** | Solo **consulta**: se ven los porcentajes y su historial, **sin** formulario para cambiarlos | ☐ |
| 7 | Comercial | **Restaura** los porcentajes a `2` y `3` | | ☐ |

---

### Escenario 13 · Cuenta, sesión y avisos

| # | Perfil | Acción | Esperado | |
|---|---|---|---|---|
| 1 | Nuevo | **Crear cuenta** con teléfono de 9 dígitos | «Escribe un teléfono de 10 dígitos.» | ☐ |
| 2 | Nuevo | Contraseña de 6 caracteres | Se rechaza (mínimo 10) | ☐ |
| 3 | Nuevo | Correo **ya registrado** | Se rechaza sin romper la pantalla | ☐ |
| 4 | Cualquiera | Entrar con contraseña incorrecta | «Correo o contraseña incorrectos.» (no dice cuál falló) | ☐ |
| 5 | Cualquiera | **Mi cuenta** → cambiar contraseña con la **actual incorrecta** | «La contraseña actual no es correcta.» | ☐ |
| 6 | Cualquiera | Cambiar contraseña bien hecha, con la misma cuenta abierta en **otra ventana** | Esta ventana **conserva** su sesión. La otra **ya no puede renovarla**: al recargar o pasados unos minutos pide entrar de nuevo | ☐ |
| 7 | Cualquiera | **Salir** y usar el botón *Atrás* del navegador | No muestra datos privados; pide entrar | ☐ |
| 8 | Cualquiera | **Avisos**: abrir y marcar leídos | El número rojo de la campana baja | ☐ |
| 9 | Cualquiera | En **Avisos**, **toca un aviso nuevo** (no el botón «Marcar leído») | Te lleva a su pantalla y se marca como leído. Los avisos nuevos muestran «Abrir ›» | ☐ |
| 10 | Cualquiera | Refrescar la página (F5) con sesión activa | La sesión **se conserva** | ☐ |
| 11 | Dueño | Avisos «Recibimos tu propiedad», «Ya tienes asesor», «Tu propiedad ya está publicada» | Llevan a **Mis propiedades** | ☐ |
| 12 | Dueño / Cliente | Avisos «Recibimos tu oferta», «¡Tu oferta fue aceptada!», «El dueño te hizo una contraoferta» | Llevan a **Mi actividad** | ☐ |
| 13 | Gerente | Aviso «Nueva propiedad por asignar» | Abre **la solicitud completa de esa propiedad** (`/gerente/propiedades/…`) | ☐ |
| 14 | Gerente | Avisos «Nueva solicitud de contacto» y «Nueva oferta por asignar» | Llevan a **Solicitudes** | ☐ |
| 15 | Asesor | Aviso «Tienes un caso nuevo» | Abre **ese caso** (`/casos/…`), no la lista | ☐ |
| 16 | Asesor | Avisos «Nueva oferta» y «Contraoferta aceptada» | Llevan a **Ofertas**; los de crédito, expediente o renta atrasada, a **la operación** | ☐ |
| 17 | Legal | Aviso «Propiedad lista para revisión» | Abre **Revisión** con **la tarjeta de esa propiedad resaltada** | ☐ |
| 18 | Legal | Abre ese aviso cuando la propiedad ya no tiene documentos por revisar | Muestra «Esa propiedad ya no tiene documentos por revisar» | ☐ |
| 19 | Comercial | Avisos «Propiedad en una ciudad sin plaza» y «sin asesor por más de 24 horas» | Llevan a **Sin plaza** (o a **Reportes** si la propiedad sí tiene plaza) | ☐ |
| 20 | Admin. Propiedades | Aviso «Renta atrasada» | Lleva a **Contratos** | ☐ |
| 21 | Cualquiera | Un aviso **viejo, sin enlace** | Se ve solo como texto (sin «Abrir ›»); se puede marcar leído | ☐ |
| 22 | Secretaria | Aviso «Cliente por agendar» | Lleva a la **Agenda** | ☐ |
| 23 | Asesor | Aviso «Un cliente quiere contactarte» | Lleva a **Interesados** | ☐ |
| 24 | Cliente | Avisos «Tu asesor es …», «Visita agendada», «Cambió tu asesor» | Llevan a **Mi actividad** | ☐ |
| 25 | Gerente | Aviso «Cliente sin visita agendada por más de 24 horas» | Lleva a **Solicitudes** | ☐ |

Automático: después de correr las fases, `cd backend && MINUTOS=240 npm run e2e:avisos` revisa que **todos** los avisos tengan enlace y que cada uno lleve a una pantalla que su destinatario pueda abrir.

> **Cuidado:** si cambias la contraseña de una cuenta de prueba, deja de coincidir con `cuentas-desarrollo.json`. Cámbiala de vuelta o vuelve a correr el seed.

---

### Escenario 14 · Cosas que dependen del tiempo

Esperar días no es práctico: aquí **adelantas el reloj** de una propiedad de prueba y corres la tarea que la revisa. Las tareas reales corren solas cada hora; este comando las **fuerza**:

```bash
cd backend
node test/e2e/tareas.cjs <modo>        # imprime p. ej. [1,0,0]: 1.ª pasada hizo algo, las demás NO repiten
```

Modos: `escalar` · `borradores` · `ofertas` · `sinofertas` · `creditos` · `atrasos` · `pagos` · `visitas` · `todas` (la pasada completa de cada hora). **Resultado correcto: la primera cifra ≥ 1 y las otras dos en 0** (no repiten avisos).

| Qué | Prepara | Fuerza | Esperado | |
|---|---|---|---|---|
| **Semáforo** (se calcula al abrir, no hace falta tarea) | `bd -e "update propiedad set fecha_registro = now() - interval 13 hour where id=ID and estatus='REGISTRADA'"` | Abre *Mi plaza → Por asignar* | Semáforo **amarillo** «Atender pronto». Con `interval 30 hour`: **rojo** «Urgente: más de 24 h» | ☐ |
| **Escalamiento a 24 h** | Igual, con `interval 30 hour` | `node test/e2e/tareas.cjs escalar` | **Comercial** recibe «Propiedad sin asesor por más de 24 horas» (una sola vez) | ☐ |
| **Registro abandonado** | Como dueño, avanza hasta el paso 3 y **sal** (se guarda el borrador). Luego `bd -e "update borrador_propiedad set actualizado = now() - interval 30 hour"` | `… tareas.cjs borradores` | El dueño recibe «Tu registro quedó a medias» (una vez) | ☐ |
| **Oferta sin respuesta (48 h)** | Con una oferta **pendiente y confirmada**: `bd -e "update oferta set fecha = now() - interval 3 day where id=ID"` | `… tareas.cjs ofertas` | El asesor recibe un recordatorio (una vez) | ☐ |
| **Publicada sin ofertas (60 días)** | `bd -e "update propiedad set fecha_publicacion = curdate() - interval 61 day where id=ID"` (propiedad *Publicada* sin ofertas) | `… tareas.cjs sinofertas` | Aviso al **asesor y al gerente** (se repite cada 60 días) | ☐ |
| **Recordatorio de pago (≤ 3 días)** | Al iniciar una renta, pon inicio = `date -v-2m -v+2d +%Y-%m-%d` (el próximo cobro vence en 2 días) | `… tareas.cjs pagos` | El inquilino recibe recordatorio, una sola vez | ☐ |
| **Pagos atrasados** | Inicio de renta hace 3 meses (`date -v-3m +%Y-%m-%d`) | `… tareas.cjs atrasos` | Aviso al asesor y a Admin. de Propiedades, **una vez por contrato** | ☐ |
| **Crédito en trámite** | Una solicitud de crédito *Enviada* | `… tareas.cjs creditos` | Avanza sola un paso (igual que el botón de consultar) | ☐ |
| **Recordatorio de visita** | Visita para hoy/mañana dentro de 24 h | `… tareas.cjs visitas` | Dueño y asesor reciben «Recordatorio de visita» | ☐ |

`ID` es el número de la propiedad u oferta: míralo con `bd -e "select id, direccion, estatus from propiedad"` y `bd -e "select id, propiedad_id, estatus from oferta"`.

---

### Escenario 15 · Permisos: cada perfil solo ve lo suyo

**Desde el menú:** entra con cada cuenta y comprueba que el menú es exactamente el de la tabla de la [sección 1.2](#12-las-cuentas) (ni de más ni de menos).

**Escribiendo la dirección a mano** (`http://localhost:5173/…`): el sistema debe **regresarte al inicio** cuando no tienes permiso.

| Con la cuenta… | Intenta abrir… | Esperado | |
|---|---|---|---|
| Dueño `cliente@` | `/gerente`, `/casos`, `/legal`, `/agenda`, `/reportes`, `/contratos`, `/comisiones`, `/solicitudes`, `/ofertas`, `/interesados` | Regresa al inicio | ☐ |
| Asesor `asesor1@` | `/gerente`, `/legal`, `/agenda`, `/reportes`, `/contratos`, `/comisiones`, `/propiedades/nueva`, `/buscar` | Regresa al inicio | ☐ |
| Gerente | `/casos`, `/legal`, `/agenda`, `/reportes`, `/contratos`, `/comisiones` | Regresa al inicio | ☐ |
| Secretaria | `/gerente`, `/casos`, `/legal`, `/reportes`, `/contratos`, `/comisiones` | Regresa al inicio | ☐ |
| Legal | `/gerente`, `/casos`, `/agenda`, `/reportes`, `/comisiones` | Regresa al inicio | ☐ |
| Comercial / Dirección | `/gerente`, `/casos`, `/legal`, `/agenda`, `/contratos` | Regresa al inicio | ☐ |
| Admin. Propiedades | `/gerente`, `/casos`, `/legal`, `/reportes`, `/comisiones` | Regresa al inicio | ☐ |

**Aislamiento entre personas del mismo perfil:**

| Prueba | Esperado | |
|---|---|---|
| Comprador 1 abre la ficha o documentos de la oferta de Comprador 2 | No los ve | ☐ |
| Dueño A no ve las propiedades, ofertas ni **fotos de propiedades aún no publicadas** del Dueño B | No las ve | ☐ |
| Asesor 2 no ve los casos, ofertas ni documentos de Asesor 1 | No los ve | ☐ |
| Gerente Mazatlán no abre propiedades, asesores ni solicitudes de Culiacán | «No encontramos…» | ☐ |
| Los **documentos de la oferta** de un cliente: solo los ven su asesor y el gerente; **ni el dueño ni Legal** | Confirmado | ☐ |
| Cerrar sesión y abrir `http://localhost:3000/api/gerente/plaza` en el navegador | Responde 401 (no hay sesión): no devuelve datos | ☐ |

---

### Escenario 16 · Celular, teclado y accesibilidad

| # | Prueba | Esperado | |
|---|---|---|---|
| 1 | Chrome → F12 → icono de celular. Prueba **iPhone SE** (pantalla chica) y **iPad** en *Inicio*, *Buscar*, el registro de propiedad, *Mi plaza*, *Ofertas* | Nada se corta ni se desborda; el menú se vuelve una barra horizontal arriba (se desplaza de lado); los botones se pueden tocar | ☐ |
| 2 | Recorre un formulario **solo con el teclado** (Tab, Enter, flechas) | Todo se alcanza; el foco se ve | ☐ |
| 3 | Zoom del navegador al **200 %** | Sigue usable | ☐ |
| 4 | Cada pantalla de error, vacío y carga | Muestra un mensaje claro, nunca pantalla en blanco | ☐ |
| 5 | Apaga el backend (`Ctrl+C`) y navega | Mensaje de error entendible, no se rompe la página | ☐ |
| 6 | Instalar como app (icono de instalar en la barra de Chrome) | Se instala y abre | ☐ |

### Escenario 17 · Cambiar de gerente una plaza y de ciudad una propiedad

Lo que se hace **en la base de datos** (entrando desde la carpeta `db`, ver [GUIA_TECNICA](GUIA_TECNICA.md)). **Regla del sistema:** el asesor pertenece a la **plaza**; el gerente de un asesor es siempre el de su plaza. Tabla `plaza`, campo `gerente_id`.

| # | Acción | Esperado | |
|---|---|---|---|
| 1 | Anota quién lleva cada plaza: `bd -e "select p.ciudad, g.nombre from plaza p join gerente_plaza g on g.id=p.gerente_id"` | Culiacán: Roberto · Mazatlán: Lucía | ☐ |
| 2 | **Intercambia** a los gerentes (los tres comandos `UPDATE` de la GUIA_TECNICA, «Cambiar de gerente una plaza») | Sin errores | ☐ |
| 3 | Entra con `gerente.culiacan@` (Roberto) → **Mi plaza** | Ahora ve **Plaza Mazatlán** y solo a **Daniela Ruiz** | ☐ |
| 4 | Entra con `gerente.mazatlan@` (Lucía) → **Mi plaza** | Ahora ve **Plaza Culiacán** con **Laura y Miguel** | ☐ |
| 5 | Comprueba en la base que los asesores **no se movieron**: `bd -e "select nombre, plaza_id from asesor"` | Laura y Miguel siguen en la plaza 1; Daniela en la 2 | ☐ |
| 6 | Con una propiedad de Culiacán, abre su solicitud completa con cada gerente | La abre **Lucía** (gerente actual de Culiacán); a Roberto le da «no encontramos» | ☐ |
| 7 | **Regresa** a los gerentes a su plaza original (los mismos `UPDATE` con los correos al revés) | Todo como al inicio | ☐ |
| 8 | **Cambiar una propiedad de ciudad** (por equivocación), con el bloque de abajo | La ve el gerente de la ciudad nueva en *Por asignar* y el de la anterior ya no | ☐ |

**Mover a un asesor a otra plaza** (ejemplo: Daniela, de Mazatlán a Culiacán). Es solo `asesor.plaza_id`:

| # | Acción | Esperado | |
|---|---|---|---|
| A | Revisa que **no tenga casos abiertos** (consulta de [GUIA_TECNICA](GUIA_TECNICA.md), «Mover un asesor a otra plaza»). Si tiene, el gerente los reasigna antes desde *Mi plaza → Cambiar de asesor* | `casos_abiertos` = 0 | ☐ |
| B | `bd -e "update asesor set plaza_id=(select id from plaza where ciudad='Culiacán') where correo='asesor3@sagi.test'"` | Sin errores | ☐ |
| C | Gerente de Culiacán → **Mi plaza** | Ve a Daniela entre sus asesores; el gerente de Mazatlán ya no | ☐ |
| D | Gerente de Culiacán asigna una casa de Culiacán a Daniela | Se asigna; Daniela la ve en *Mis casos* | ☐ |
| E | Gerente de Mazatlán intenta asignarle una casa de Mazatlán | **No deja**: «Elige un asesor de tu plaza» | ☐ |
| F | **Regrésala** a Mazatlán con el mismo `UPDATE` (ciudad `Mazatlán`) | Todo como al inicio | ☐ |

Automático: `cd backend && npm run e2e:asesor`.

**Mover una propiedad de ciudad** (ejemplo: de Culiacán a Mazatlán). Cambia **`ciudad`** y **`plaza_id`** de la tabla `propiedad`, siempre juntas. Primero busca la casa y mira su `asesor_id`:

```sql
SELECT id, direccion, ciudad, plaza_id, asesor_id, estatus FROM propiedad WHERE direccion LIKE '%parte de la dirección%';
```

*Sin asesor (`asesor_id` vacío):*
```sql
UPDATE propiedad
SET ciudad = 'Mazatlán', plaza_id = (SELECT id FROM plaza WHERE ciudad = 'Mazatlán')
WHERE id = 123;                       -- el id real
```

*Con asesor:* hay que soltarlo, porque un asesor de Culiacán no puede atender una casa de Mazatlán, y devolverle el lugar en su carga:
```sql
START TRANSACTION;
UPDATE asesor SET carga_actual = GREATEST(carga_actual - 1, 0)
WHERE id = (SELECT asesor_id FROM propiedad WHERE id = 123);
UPDATE propiedad
SET ciudad = 'Mazatlán', plaza_id = (SELECT id FROM plaza WHERE ciudad = 'Mazatlán'),
    asesor_id = NULL, estatus = 'REGISTRADA', escalada_en = NULL
WHERE id = 123;
INSERT INTO cambio_estatus (propiedad_id, usuario_id, estatus_anterior, estatus_nuevo, motivo)
VALUES (123, (SELECT id FROM usuario WHERE correo = 'comercial@sagi.test'),
        'ASIGNADA', 'REGISTRADA', 'Cambio de plaza de Culiacán a Mazatlán');
COMMIT;
```
Haz siempre primero el `SELECT` con el mismo `WHERE` (debe salir **una sola fila**) y un respaldo con `db/respaldo.sh`. Si algo sale mal antes del `COMMIT`, escribe `ROLLBACK;`.

Automático (gerentes): `cd backend && npm run e2e:plaza` (hace el intercambio, comprueba todo y **siempre** regresa a cada gerente a su plaza).

---

---

## 4. Pruebas automáticas (complemento)

Las pruebas manuales validan **lo que ve una persona**. Estas validan lo mismo por la API, miles de veces más rápido. Úsalas antes y después de las pruebas manuales:

```bash
cd backend
npx jest                                              # 106 pruebas unitarias (reglas de negocio) · ~5 s · no toca la base
```

| Comando | Qué cubre | Resultado correcto | ¿Deja datos? |
|---|---|---|---|
| `npm run e2e:fotos` | Fotos del dueño y del asesor | 27 comprobaciones | No (se limpia) |
| `npm run e2e:gerente` | Panel del gerente, aislamiento entre plazas | 21 comprobaciones | No |
| `npm run e2e:reasignacion` | Cambio de asesor con motivo | 16 comprobaciones | No |
| `npm run e2e:plaza` | Cambio de gerente de una plaza: los asesores no se mueven | 15 comprobaciones | No (regresa a los gerentes) |
| `npm run e2e:asesor` | Un asesor se muda de plaza | 14 comprobaciones | No (la regresa a su plaza) |
| `npm run e2e:sinplaza` | Gerencia Comercial rechaza o asigna las propiedades de ciudades sin plaza | 33 comprobaciones | No |
| `npm run e2e:contacto` | Contacto directo al asesor, agenda con clientes, reasignación del gerente, ofertas sin espera y escalamiento a las 24 h (incluye el escáner de avisos) | 86 comprobaciones | No |
| `npm run e2e:documento` | Legal rechaza un documento, el asesor sube la corregida, Legal la ve de nuevo y la aprueba; el gerente ve la versión vigente | 20 comprobaciones | No |
| `MINUTOS=240 npm run e2e:avisos` | **Todos** los avisos creados tienen enlace y llevan a una pantalla que su destinatario puede abrir. Córrelo **después** de las fases 2 a 5 | 2 comprobaciones sobre cientos de avisos | No (solo lee) |
| `npm run e2e:roles` | Crear un rol solo en la base | todo ✔ | No |
| `BASE=http://localhost:3000/api node test/e2e/seguridad-permisos.cjs` | Todas las rutas × todos los perfiles × tokens falsos | **87 rutas, 1066 comprobaciones, `"fallos": []`** | No |
| `npm run e2e:fase2` … `e2e:fase5` | Los flujos completos (valoración, catálogo, ofertas y formalización, crédito y rentas) | fase3: 47 · fase4: 100 · fase5: 58, todo ✔ | **Sí** (propiedades, ofertas, operaciones de ejemplo) |
| `node test/e2e/estres-carrera.mjs` | Aceptaciones simultáneas: solo una gana | «Todo en orden» | Sí |
| `PORT=3001 node dist/src/main.js` en una terminal y `node test/e2e/seguridad-aislamiento.cjs` en otra | Un usuario no toca datos ajenos. **Necesita un backend en el puerto 3001** y **datos de las fases 4 y 5** | `"fallos": []` | No |

**Trampas conocidas de las pruebas:**
- Algunas hacen login: el límite es de 10 por minuto. **Corre una fase por minuto** o reinicia el backend entre una y otra.
- La matriz de permisos se corre **una vez por vez** (si la repites seguido, el límite de intentos da falsos 429).
- Las fases 2 a 5 **llenan tu base de ejemplos**. Si no los quieres, córrelas contra una base aparte.
- El *puerto* por defecto de `seguridad-permisos.cjs` es 3001: pásale `BASE=http://localhost:3000/api`.

---

## 5. Hoja de resultados

Copia esta tabla a una hoja de cálculo o al final de este archivo. **Una fila por hallazgo.**

| # | Escenario y paso | Perfil | Qué hice | Qué esperaba | Qué pasó | Gravedad | Captura |
|---|---|---|---|---|---|---|---|
| 1 | | | | | | Alta / Media / Baja | |

**Gravedad:** **Alta** = impide un flujo o expone datos de otra persona · **Media** = el flujo se completa pero con un error visible · **Baja** = texto, formato o detalle estético.

**Criterio para dar la versión por buena:**
- ☐ Escenarios 1 a 4 sin hallazgos de gravedad **Alta**.
- ☐ Escenario 15 (permisos y aislamiento) **completo**, sin un solo fallo.
- ☐ Todas las pruebas automáticas de la sección 4 en verde.
- ☐ Ningún hallazgo **Alto** abierto en los demás escenarios.

---

## 6. Si algo no funciona

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| La página no carga | El frontend no corre | `cd frontend && npm run dev` |
| «No pudimos…» en todas las pantallas, o error de red | El backend no corre | `cd backend && node dist/src/main.js` y revisa <http://localhost:3000/api/salud> |
| El backend dice que falta `APP_URL`, `JWT_SECRET` o `DATABASE_URL` | No existe `backend/.env` | Cópialo desde `backend/.env.example` y llénalo |
| `Cannot connect to the Docker daemon` | Docker Desktop apagado | Ábrelo y espera a que diga *running*; luego `cd db && docker compose up -d` |
| *Too Many Requests* (429) | Pasaste el límite de entrar/registrarse | Espera 1 minuto o reinicia el backend |
| No entra una cuenta de prueba | Contraseña cambiada o seed sin correr | `cat backend/prisma/cuentas-desarrollo.json`; o `cd backend && npx prisma db seed` |
| «Tu cuenta no tiene perfil de …» | Cuenta sin su fila de perfil (asesor, gerente…) | Usa las cuentas del seed, o créala con `crear-usuario` |
| Buscar dice «No encontramos propiedades» | **No hay ninguna publicada** | Publica una (Escenario 1, pasos 1 a 27) |
| Una propiedad no le llega a ningún gerente | La ciudad no coincide con una plaza | Escribe `Culiacán` o `Mazatlán` (Escenario 11) |
| Error 500 después de bajar código nuevo | Falta una migración o recompilar | `cd db && ./migrar.sh` y `cd backend && npm run build`, reinicia |
| Un aviso no aparece | Las tareas por hora no han corrido | Fuérzalas: `node test/e2e/tareas.cjs todas` |
| Se ve información vieja tras cambiar de cuenta | Ventana compartida entre perfiles | Usa una ventana (o perfil de Chrome) por rol |

Cuando encuentres un hallazgo real, anota: **qué cuenta usabas, qué pantalla, qué hiciste y qué dijo el sistema** (captura de pantalla incluida). Con eso se reproduce y se corrige.
