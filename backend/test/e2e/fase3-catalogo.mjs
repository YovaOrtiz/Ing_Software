import { fileURLToPath } from 'node:url';
// Prueba de humo de la Fase 3 contra la API real (localhost:3000). Solo cuentas de desarrollo.
import { execFileSync } from 'node:child_process';
const B = process.env.BASE ?? 'http://localhost:3000/api';
const PASS = 'Sagi#Demo2026';
import { readFileSync as _lee } from "node:fs";
const CLAVES = JSON.parse(_lee(new URL("../../prisma/cuentas-desarrollo.json", import.meta.url), "utf8"));
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fallos++; };

async function api(token, method, ruta, cuerpo) {
  const h = {};
  if (token) h.Authorization = `Bearer ${token}`;
  let body;
  if (cuerpo instanceof FormData) body = cuerpo;
  else if (cuerpo) { h['Content-Type'] = 'application/json'; body = JSON.stringify(cuerpo); }
  const r = await fetch(B + ruta, { method, headers: h, body });
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { j = t; }
  return { s: r.status, j, r };
}
async function login(c) {
  const r = await fetch(`${B}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ correo: `${c}@sagi.test`, contrasena: (CLAVES[c] ?? PASS) }) });
  const j = await r.json();
  if (!j.accessToken) throw new Error(`login ${c}: ${JSON.stringify(j)}`);
  return j.accessToken;
}
async function registrar(nombre) {
  const correo = `${nombre.toLowerCase()}${Date.now()}${Math.floor(Math.random() * 1e4)}@sagi.test`;
  const r = await fetch(`${B}/auth/registro`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre: `${nombre} Prueba`, correo, telefono: '6671234567', contrasena: PASS }) });
  const j = await r.json();
  if (!j.accessToken) throw new Error(`registro: ${JSON.stringify(j)}`);
  return j.accessToken;
}
const JPG = () => new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9])], { type: 'image/jpeg' });
const avisos = async (t) => (await api(t, 'GET', '/notificaciones')).j.items ?? [];

const dueno = await login('cliente');
const gerente = await login('gerente.culiacan');
const asesor = await login('asesor1');

// Compradores: uno con alerta que coincide, uno con alerta desactivada, uno con alerta de otra ciudad
const comprador = await registrar('Compradora');
const apagado = await registrar('Apagado');
const lejano = await registrar('Lejano');

let r = await api(comprador, 'POST', '/busquedas', {});
ok(r.s === 400, `Guardar búsqueda sin filtros se rechaza (${r.s})`);
r = await api(comprador, 'POST', '/busquedas', { ciudad: 'Culiacán', tipo_inmueble: 'CASA', precio_max: 2000000 });
ok(r.s === 201, `Guarda búsqueda con alerta (${r.s})`);
const busquedaId = r.j.id;
r = await api(apagado, 'POST', '/busquedas', { ciudad: 'culiacan' });
const bApagada = r.j.id;
r = await api(apagado, 'PATCH', `/busquedas/${bApagada}`, { alerta_activa: false });
ok(r.s === 200, 'Desactiva la alerta');
await api(lejano, 'POST', '/busquedas', { ciudad: 'Mazatlán' });
r = await api(comprador, 'DELETE', `/busquedas/${bApagada}`);
ok(r.s === 404, `No puede borrar la búsqueda de otra persona (${r.s})`);

// Publicar una propiedad nueva (reusa el flujo de la Fase 2) → dispara alertas
const salida = execFileSync('node', [fileURLToPath(new URL('./fase2-valoracion.mjs', import.meta.url))], { encoding: 'utf8' });
const propiedadId = Number(/propiedad de prueba: (\d+)/.exec(salida)?.[1]);
ok(propiedadId > 0 && !salida.includes('✘'), `Flujo de la Fase 2 publica la propiedad ${propiedadId}`);

let a1 = (await avisos(comprador)).filter((n) => n.asunto === 'Nueva propiedad que te puede interesar');
ok(a1.length === 1, `Alerta coincidente: 1 aviso recibido (${a1.length})`);
ok((await avisos(apagado)).every((n) => n.asunto !== 'Nueva propiedad que te puede interesar'), 'Alerta desactivada: no recibe aviso');
ok((await avisos(lejano)).every((n) => n.asunto !== 'Nueva propiedad que te puede interesar'), 'Alerta de otra ciudad: no recibe aviso');
ok((await avisos(dueno)).every((n) => n.asunto !== 'Nueva propiedad que te puede interesar'), 'El dueño no recibe alerta de su propia propiedad');

// Foto para la ficha (la prueba de Fase 2 quita la suya)
r = await api(asesor, 'POST', `/asesor/propiedades/${propiedadId}/fotos`, (() => { const f = new FormData(); f.append('archivo', JPG(), 'f.jpg'); return f; })());
ok(r.s === 201, `Asesor agrega foto a la publicada (${r.s})`);
const fotoId = r.j.id;

// ---- Catálogo ----
r = await api(null, 'GET', '/catalogo');
ok(r.s === 401, `Catálogo exige sesión (${r.s})`);
r = await api(asesor, 'GET', '/catalogo');
ok(r.s === 403, `El Asesor no usa el catálogo del cliente (${r.s})`);
r = await api(comprador, 'GET', '/catalogo');
ok(r.s === 200 && r.j.total >= 1, `Catálogo lista propiedades publicadas (${r.j.total})`);
const crudo = JSON.stringify(r.j);
ok(!/direccion|dueno|dueño|cliente@|Calle Prueba|telefono|correo/i.test(crudo), 'El catálogo no expone datos del dueño ni la dirección exacta');
ok(r.j.items.every((p) => p.colonia !== undefined && p.precio !== undefined), 'Cada tarjeta trae ubicación general y precio');
r = await api(comprador, 'GET', '/catalogo?ciudad=culiacan&tipo=CASA&operacion=VENTA&precioMax=2000000');
ok(r.s === 200 && r.j.total >= 1, `Filtros combinados (ciudad sin acento) (${r.j.total})`);
r = await api(comprador, 'GET', '/catalogo?precioMin=2000000&precioMax=1000000');
ok(r.s === 400, `Mínimo mayor al máximo se rechaza (${r.s})`);
// Una ciudad sin propiedades da cero resultados sin depender de los datos de otras pruebas
r = await api(comprador, 'GET', '/catalogo?operacion=VENTA&ciudad=Atlantida');
ok(r.s === 200 && r.j.total === 0 && r.j.sugerencias.some((s) => s.quitar === 'ciudad' && s.cantidad > 0), `Sin resultados: sugiere quitar la ciudad`);
r = await api(comprador, 'GET', '/catalogo?precioMax=100&ciudad=Culiacán');
ok(r.j.total === 0 && r.j.sugerencias[0]?.quitar === 'precio', `Sin resultados: sugiere ampliar el precio (${r.j.sugerencias[0]?.quitar})`);
r = await api(comprador, 'GET', '/catalogo?operacion=RENTA;DROP');
ok(r.s === 400, `Valor inválido en filtro se rechaza (${r.s})`);
r = await api(comprador, 'GET', '/catalogo?pagina=1&inyeccion=1');
ok(r.s === 400, `Parámetros desconocidos se rechazan (${r.s})`);
r = await api(comprador, 'GET', '/catalogo/ciudades');
ok(r.s === 200 && r.j.includes('Culiacán'), 'Lista de ciudades con propiedades');

// ---- Ficha ----
r = await api(comprador, 'GET', `/catalogo/${propiedadId}`);
ok(r.s === 200 && r.j.fotos.some((f) => f.id === fotoId) && r.j.esMia === false && r.j.solicitud === null, 'Ficha con galería y sin solicitud previa');
ok(!/dueno|cliente@|telefono|correo|direccion/i.test(JSON.stringify(r.j)), 'La ficha no expone datos del dueño');
r = await api(dueno, 'GET', `/catalogo/${propiedadId}`);
ok(r.j.esMia === true, 'El dueño ve su propia ficha marcada como suya');
r = await api(comprador, 'GET', '/catalogo/999999');
ok(r.s === 404, `Propiedad inexistente (${r.s})`);
r = await api(comprador, 'GET', `/fotos/${fotoId}/archivo`);
ok(r.s === 200, `El cliente ve la foto de una propiedad publicada (${r.s})`);
r = await api(comprador, 'GET', '/documentos/1/archivo');
ok(r.s === 404 || r.s === 403, `El cliente NO ve documentos legales (${r.s})`);

// ---- Solicitud de contacto ----
const avisosAsesorAntes = (await avisos(asesor)).filter((n) => n.asunto === 'Un cliente quiere contactarte').length;
r = await api(dueno, 'POST', '/solicitudes', { propiedadId });
ok(r.s === 409, `No puedes pedir contacto por tu propia propiedad (${r.s})`);
r = await api(comprador, 'POST', '/solicitudes', { propiedadId, mensaje: 'Me interesa, ¿puedo verla el sábado?' });
ok(r.s === 201, `Cliente solicita contacto (${r.s})`);
r = await api(comprador, 'POST', '/solicitudes', { propiedadId });
ok(r.s === 409, `Segunda solicitud por la misma propiedad se rechaza (${r.s})`);
// Dos clics simultáneos de otro cliente: solo uno se guarda
const [x, y] = await Promise.all([1, 2].map(() => api(apagado, 'POST', '/solicitudes', { propiedadId })));
ok([x.s, y.s].sort().join() === '201,409', `Dos solicitudes simultáneas: una se guarda y otra se rechaza (${x.s},${y.s})`);

r = await api(comprador, 'GET', '/solicitudes/mias');
const mia = r.j.find((s) => s.propiedad.id === propiedadId);
ok(mia?.estado === 'EN_REVISION' && mia.asesor === null, 'El cliente ve «en revisión» sin datos del asesor todavía');
r = await api(asesor, 'GET', '/asesor/interesados');
ok(r.s === 200 && !r.j.some((s) => s.propiedad.id === propiedadId), 'El asesor aún NO ve la solicitud de esta propiedad (falta confirmar el Gerente)');
ok((await avisos(asesor)).filter((n) => n.asunto === 'Un cliente quiere contactarte').length === avisosAsesorAntes, 'El asesor no recibió aviso antes de la confirmación');

r = await api(gerente, 'GET', '/gerente/solicitudes');
const pend = r.j.solicitudes?.find((s) => s.cliente.nombre.startsWith('Compradora'));
ok(r.s === 200 && !!pend && pend.semaforo === 'VERDE', 'El Gerente ve la solicitud pendiente con semáforo');
r = await api(asesor, 'GET', '/gerente/solicitudes');
ok(r.s === 403, `El Asesor no entra a las solicitudes del Gerente (${r.s})`);
r = await api(gerente, 'POST', `/gerente/solicitudes/${pend.id}/confirmar`, { asesorId: 99999 });
ok(r.s === 400, `Reasignar a un asesor inexistente se rechaza (${r.s})`);
r = await api(gerente, 'POST', `/gerente/solicitudes/${pend.id}/confirmar`, {});
ok(r.s === 200, `Gerente confirma al asesor (${r.s})`);
r = await api(gerente, 'POST', `/gerente/solicitudes/${pend.id}/confirmar`, {});
ok(r.s === 409, `Confirmar dos veces se rechaza (${r.s})`);

r = await api(asesor, 'GET', '/asesor/interesados');
const inter = r.j.find((s) => s.propiedad.id === propiedadId);
ok(!!inter && inter.cliente.telefono === '6671234567' && inter.mensaje?.includes('sábado'), 'Tras confirmar, el asesor ve al cliente, su teléfono y su mensaje');
ok((await avisos(asesor)).filter((n) => n.asunto === 'Un cliente quiere contactarte').length === avisosAsesorAntes + 1, 'El asesor recibió su aviso (uno solo)');
r = await api(comprador, 'GET', '/solicitudes/mias');
const mia2 = r.j.find((s) => s.propiedad.id === propiedadId);
ok(mia2?.estado === 'ASESOR_ASIGNADO' && !!mia2.asesor?.telefono, 'El cliente ya ve a su asesor y su teléfono');
r = await api(asesor, 'PATCH', `/asesor/interesados/${inter.id}/atender`);
ok(r.s === 200, `Asesor marca la solicitud como atendida (${r.s})`);
r = await api(asesor, 'PATCH', `/asesor/interesados/${inter.id}/atender`);
ok(r.s === 404, `Atender dos veces se rechaza (${r.s})`);
r = await api(comprador, 'GET', `/catalogo/${propiedadId}`);
ok(r.j.solicitud?.estado === 'ATENDIDA', 'La ficha muestra que ya solicitó contacto');

// Aislamiento: otro cliente no ve solicitudes ajenas
r = await api(lejano, 'GET', '/solicitudes/mias');
ok(r.s === 200 && r.j.length === 0, 'Otro cliente no ve solicitudes ajenas');

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo en orden');
process.exit(fallos ? 1 : 0);
