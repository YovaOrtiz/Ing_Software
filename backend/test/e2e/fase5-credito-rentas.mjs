import { fileURLToPath } from 'node:url';
// Prueba de humo de la Fase 5 contra la API real (localhost:3000). Solo cuentas de desarrollo.
import { execFileSync } from 'node:child_process';
const B = process.env.BASE ?? 'http://localhost:3000/api';
const PASS = 'Sagi#Demo2026';
import { readFileSync as _lee } from "node:fs";
const CLAVES = JSON.parse(_lee(new URL("../../prisma/cuentas-desarrollo.json", import.meta.url), "utf8"));
const DIR = fileURLToPath(new URL('.', import.meta.url));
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
  return { s: r.status, j };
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
const PDF = () => new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')], { type: 'application/pdf' });
const form = (campos, archivos = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.append(k, String(v));
  for (const [tipo, blob] of Object.entries(archivos)) f.append(tipo, blob, `${tipo}.pdf`);
  return f;
};
const avisos = async (t, asunto, contiene = '') => ((await api(t, 'GET', '/notificaciones')).j.items ?? []).filter((n) => n.asunto === asunto && (n.mensaje ?? '').includes(contiene));
const cron = (modo) => JSON.parse(execFileSync('node', [`${DIR}tareas.cjs`, modo], { cwd: fileURLToPath(new URL('../..', import.meta.url)), encoding: 'utf8' }).trim().split('\n').pop());
const hoy = new Date().toISOString().slice(0, 10);
function sumarMeses(f, k) {
  const [y, m, d] = f.split('-').map(Number);
  const t = m - 1 + k, ny = y + Math.floor(t / 12), nm = ((t % 12) + 12) % 12 + 1;
  const ult = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, ult)).padStart(2, '0')}`;
}

const dueno = await login('cliente');
const gerente = await login('gerente.culiacan');
// CU-03/04: el Gerente de Plaza confirma al asesor antes de que este vea la oferta.
async function confirmarGerente(propiedadId) {
  const pend = ((await api(gerente, 'GET', '/gerente/solicitudes')).j.solicitudes ?? []).filter((s) => s.propiedad.id === propiedadId);
  for (const s of pend) await api(gerente, 'POST', `/gerente/solicitudes/${s.id}/confirmar`, {});
}
const asesor = await login('asesor1');
const legal = await login('legal');
const admin = await login('admin.propiedades');

async function crearPublicada(tipo, { precio = 1500000, conAdmin = false } = {}) {
  const venta = tipo === 'VENTA';
  let r = await api(dueno, 'POST', '/propiedades', { tipo_operacion: tipo, tipo_inmueble: venta ? 'CASA' : 'DEPARTAMENTO', direccion: `Calle Credito ${Date.now()}${Math.floor(Math.random() * 99)}`, colonia: 'Centro', ciudad: 'Culiacán', monto_esperado: venta ? precio : 9000, ...(conAdmin ? { con_administracion: true } : {}) });
  const id = r.j.id ?? r.j.propiedad?.id;
  await api(gerente, 'POST', `/propiedades/${id}/asignar`, { asesorId: 1, forzar: true });
  await api(asesor, 'PUT', `/asesor/propiedades/${id}/valoracion`, venta ? { precio, descripcion: 'Casa' } : { monto_renta: 9000, descripcion: 'Depa' });
  for (const t of ['ESCRITURA', 'PREDIAL', 'CERTIFICADO_GRAVAMEN']) {
    const f = new FormData(); f.append('tipo', t); f.append('archivo', PDF(), `${t}.pdf`);
    await api(asesor, 'POST', `/asesor/propiedades/${id}/documentos`, f);
  }
  const cola = (await api(legal, 'GET', '/legal/documentos')).j.filter((d) => d.propiedad.id === id);
  for (const d of cola) await api(legal, 'PATCH', `/legal/documentos/${d.id}`, { decision: 'APROBADO' });
  { const fd = new FormData(); fd.append('archivo', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9])], { type: 'image/jpeg' }), 'f.jpg'); await api(asesor, 'POST', `/asesor/propiedades/${id}/fotos`, fd); }
  r = await api(asesor, 'POST', `/asesor/propiedades/${id}/publicar`);
  if (r.s !== 200) throw new Error(`no se pudo publicar: ${JSON.stringify(r.j)}`);
  return id;
}
// Oferta aceptada + operación iniciada
async function operacion(tipo, comprador, monto, opciones = {}, cuerpoOp = { notarioId: 1 }) {
  const P = await crearPublicada(tipo, opciones);
  const docs = tipo === 'RENTA' ? { IDENTIFICACION: PDF(), COMPROBANTE_INGRESOS: PDF(), REFERENCIA: PDF() } : {};
  const o = (await api(comprador, 'POST', '/ofertas', form({ propiedadId: P, monto }, docs))).j.id;
  await confirmarGerente(P);
  await api(asesor, 'POST', `/asesor/ofertas/${o}/decision`, { decision: 'ACEPTAR' });
  const r = await api(asesor, 'POST', `/asesor/ofertas/${o}/operacion`, cuerpoOp);
  if (r.s !== 201) throw new Error(`no se pudo iniciar la operación: ${JSON.stringify(r.j)}`);
  return { P, o, OP: r.j.id };
}
async function aprobarExpediente(OP) {
  const ids = [];
  for (const t of ['CONTRATO', 'IDENTIFICACION']) {
    const fd = new FormData(); fd.append('tipo', t); fd.append('archivo', PDF(), `${t}.pdf`);
    ids.push((await api(asesor, 'POST', `/asesor/operaciones/${OP}/documentos`, fd)).j.id);
  }
  for (const d of ids) await api(legal, 'PATCH', `/legal/documentos/${d}`, { decision: 'APROBADO' });
}
const ficha = async (OP) => (await api(asesor, 'GET', `/asesor/operaciones/${OP}`)).j;

const b1 = await registrar('Comprador');
const b2 = b1, b3 = b1, inq = b1, inq2 = b1, b4 = b1; // una persona puede ofertar por varias propiedades

// =================== CRÉDITO: aprobado ===================
console.log('— Crédito aprobado (CredixSofom simulada) —');
const A = await operacion('VENTA', b1, 1400000);
await aprobarExpediente(A.OP);
let r = await api(asesor, 'GET', '/instituciones');
ok(r.s === 200 && r.j.length === 2 && r.j.some((i) => i.tipo === 'PROPIA') && r.j.some((i) => i.tipo === 'EXTERNA'), 'Lista las instituciones (CredixSofom y externa)');
const SOF = r.j.find((i) => i.tipo === 'PROPIA').id, EXT = r.j.find((i) => i.tipo === 'EXTERNA').id;
r = await api(dueno, 'GET', '/instituciones');
ok(r.s === 403, `El dueño no consulta instituciones (${r.s})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${A.OP}/creditos`, { institucionId: SOF, monto: 9000000 });
ok(r.s === 400, `Crédito mayor al precio pactado se rechaza (${r.s})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${A.OP}/creditos`, { institucionId: 9999, monto: 1000000 });
ok(r.s === 400, `Institución inexistente se rechaza (${r.s})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${A.OP}/creditos`, { institucionId: SOF, monto: -1 });
ok(r.s === 400, `Monto negativo se rechaza (${r.s})`);
r = await api(b1, 'POST', `/asesor/operaciones/${A.OP}/creditos`, { institucionId: SOF, monto: 1000000 });
ok(r.s === 403, `El cliente no solicita crédito por su cuenta (${r.s})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${A.OP}/creditos`, { institucionId: SOF, monto: 1000000 });
ok(r.s === 201 && /^SOF-\d{4}-[0-9A-F]{6}$/.test(r.j.folio) && r.j.requiereCoacreditado === false, `Solicita crédito y recibe folio externo (${r.j.folio})`);
const c1 = r.j.id; const folio1 = r.j.folio;
r = await api(asesor, 'POST', `/asesor/operaciones/${A.OP}/creditos`, { institucionId: SOF, monto: 900000 });
ok(r.s === 409, `Una segunda solicitud en trámite se rechaza (${r.s})`);
let f = await ficha(A.OP);
ok(f.creditos[0].estatus === 'ENVIADA' && f.bloqueos.some((b) => /en trámite/.test(b)), 'La ficha muestra ENVIADA y bloquea la formalización con el motivo');
r = await api(asesor, 'POST', `/asesor/operaciones/${A.OP}/formalizar`, { fecha_firma: hoy });
ok(r.s === 409 && /en trámite/.test(JSON.stringify(r.j)), `No se formaliza con el crédito en trámite (${r.s})`);
r = await api(b1, 'POST', `/asesor/operaciones/${A.OP}/creditos/${c1}/actualizar`);
ok(r.s === 403, `El cliente no actualiza el estatus (${r.s})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${A.OP}/creditos/${c1}/actualizar`);
ok(r.s === 200 && r.j.estatus === 'EN_EVALUACION', `Seguimiento: pasa a EN_EVALUACION (${r.j.estatus})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${A.OP}/creditos/${c1}/actualizar`);
ok(r.s === 200 && r.j.estatus === 'APROBADA', `Seguimiento: la financiera aprueba (${r.j.estatus})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${A.OP}/creditos/${c1}/actualizar`);
ok(r.s === 200 && r.j.estatus === 'APROBADA' && r.j.cambio === false, 'Consultar de nuevo no cambia nada');
ok((await avisos(asesor, 'Crédito hipotecario aprobado', folio1)).length === 1 && (await avisos(b1, 'Crédito hipotecario aprobado', folio1)).length === 1, 'Asesor y cliente reciben un solo aviso de aprobación');
r = await api(asesor, 'POST', `/asesor/operaciones/${A.OP}/creditos`, { institucionId: SOF, monto: 500000 });
ok(r.s === 409, `Con crédito aprobado no se pide otro (${r.s})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${A.OP}/pago-contado`);
ok(r.s === 409, `Pagar de contado solo aplica si el crédito fue rechazado (${r.s})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${A.OP}/creditos/99999/actualizar`);
ok(r.s === 404, `Solicitud inexistente (${r.s})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${A.OP}/formalizar`, { fecha_firma: hoy });
ok(r.s === 200, `Con el crédito aprobado se formaliza la venta (${r.s})`);

// =================== CRÉDITO: rechazado y sus 3 salidas ===================
console.log('— Crédito rechazado —');
const Rz = await operacion('VENTA', b2, 3500000, { precio: 4000000 });
await aprobarExpediente(Rz.OP);
r = await api(asesor, 'POST', `/asesor/operaciones/${Rz.OP}/creditos`, { institucionId: SOF, monto: 3200000 });
ok(r.s === 201, `Solicita un crédito alto (${r.s})`);
const c2 = r.j.id; const folio2 = r.j.folio;
const [d1, d2] = await Promise.all([1, 2].map(() => api(asesor, 'POST', `/asesor/operaciones/${Rz.OP}/creditos`, { institucionId: EXT, monto: 1000000 })));
ok([d1.s, d2.s].sort().join() === '409,409', `Con una solicitud en trámite, ni dos clics simultáneos crean otra (${d1.s},${d2.s})`);
const tareas1 = cron('creditos');
ok(tareas1[0] >= 1 && tareas1[1] >= 1 && tareas1[2] === 0, `Tarea programada refleja el estatus de la financiera (${tareas1.join(',')})`);
f = await ficha(Rz.OP);
ok(f.creditos[0].estatus === 'RECHAZADA', 'La financiera rechazó el crédito (monto sobre su tope)');
ok((await avisos(asesor, 'Crédito hipotecario rechazado', folio2)).length === 1 && (await avisos(b2, 'Crédito hipotecario rechazado', folio2)).length === 1, 'Asesor y cliente reciben un solo aviso de rechazo');
ok(f.bloqueos.some((b) => /rechazado/.test(b) && /de contado/.test(b)), 'La ficha explica las tres salidas');
r = await api(asesor, 'POST', `/asesor/operaciones/${Rz.OP}/formalizar`, { fecha_firma: hoy });
ok(r.s === 409, `Con el crédito rechazado no se formaliza (${r.s})`);
// Salida 1: nueva solicitud con la institución externa (pide coacreditado)
r = await api(asesor, 'POST', `/asesor/operaciones/${Rz.OP}/creditos`, { institucionId: EXT, monto: 1800000 });
ok(r.s === 201 && /^EXT-/.test(r.j.folio) && r.j.requiereCoacreditado === true, `Nueva solicitud con institución externa; pide coacreditado (${r.j.folio})`);
cron('creditos');
f = await ficha(Rz.OP);
ok(f.creditos[0].estatus === 'APROBADA' && f.creditos[0].institucion.includes('externa') && f.creditos[1].estatus === 'RECHAZADA', 'La externa aprueba el monto menor; queda el historial de las dos solicitudes');
// Salida 2: pagar de contado (operación nueva para no mezclar)
const Ct = await operacion('VENTA', b3, 3500000, { precio: 4000000 });
await aprobarExpediente(Ct.OP);
r = await api(asesor, 'POST', `/asesor/operaciones/${Ct.OP}/pago-contado`);
ok(r.s === 409, `Sin solicitud de crédito no hay nada que cambiar a contado (${r.s})`);
await api(asesor, 'POST', `/asesor/operaciones/${Ct.OP}/creditos`, { institucionId: SOF, monto: 3300000 });
cron('creditos');
r = await api(asesor, 'POST', `/asesor/operaciones/${Ct.OP}/pago-contado`);
ok(r.s === 200, `Tras el rechazo se elige pagar de contado (${r.s})`);
f = await ficha(Ct.OP);
ok(f.pago_contado === true && !f.bloqueos.some((b) => /crédito/i.test(b)), 'La ficha ya no bloquea por crédito');
r = await api(asesor, 'POST', `/asesor/operaciones/${Ct.OP}/formalizar`, { fecha_firma: hoy });
ok(r.s === 200, `La venta de contado se formaliza (${r.s})`);
// Salida 3: cancelar
const Cn = await operacion('VENTA', b1, 3500000, { precio: 4000000 });
await aprobarExpediente(Cn.OP);
await api(asesor, 'POST', `/asesor/operaciones/${Cn.OP}/creditos`, { institucionId: SOF, monto: 3400000 });
cron('creditos');
r = await api(asesor, 'POST', `/asesor/operaciones/${Cn.OP}/cancelar`, { motivo: 'Crédito rechazado por la financiera' });
ok(r.s === 200, `Tras el rechazo se cancela la operación (${r.s})`);
f = await ficha(Cn.OP);
ok(f.estatus === 'CANCELADA' && /Crédito rechazado/.test(f.motivo_cancelacion), 'Operación cancelada con el motivo registrado');
// Solo ventas
const Rn0 = await operacion('RENTA', inq2, 9000, {}, { notarioId: 1, fecha_inicio: hoy, plazo_meses: 12 });
r = await api(asesor, 'POST', `/asesor/operaciones/${Rn0.OP}/creditos`, { institucionId: SOF, monto: 1000 });
ok(r.s === 409, `El crédito hipotecario solo aplica a ventas (${r.s})`);

// =================== RENTA CON ADMINISTRACIÓN ===================
console.log('— Renta con administración —');
const inicio = sumarMeses(hoy, -4); // 4 cobros vencidos, 1 vence hoy y 1 futuro
const Ra = await operacion('RENTA', inq, 9000, { conAdmin: true }, { notarioId: 2, fecha_inicio: inicio, plazo_meses: 6, deposito: 9000 });
await aprobarExpediente(Ra.OP);
f = await ficha(Ra.OP);
ok(f.arrendamiento.con_administracion === true && f.pagos.length === 0, 'Antes de formalizar aún no hay cobros');
r = await api(asesor, 'POST', `/asesor/operaciones/${Ra.OP}/formalizar`, { fecha_firma: hoy });
ok(r.s === 200, `Se formaliza la renta con administración (${r.s})`);
f = await ficha(Ra.OP);
ok(f.pagos.length === 6, `Se generan 6 cobros, uno por mes del plazo (${f.pagos.length})`);
ok(f.pagos[0].periodo === inicio.slice(0, 7) && f.pagos.every((p) => p.monto === 9000), 'El calendario arranca en el mes de inicio con la renta pactada');
const atras = f.pagos.filter((p) => p.estatus === 'ATRASADO').length;
ok(atras === 4 && f.pagos.filter((p) => p.estatus === 'PENDIENTE').length === 2, `El día de vencimiento aún es a tiempo: 4 atrasados y 2 pendientes (${atras})`);
// Renta SIN administración
const Rs = await operacion('RENTA', b1, 9000, {}, { notarioId: 2, fecha_inicio: inicio, plazo_meses: 6 });
await aprobarExpediente(Rs.OP);
await api(asesor, 'POST', `/asesor/operaciones/${Rs.OP}/formalizar`, { fecha_firma: hoy });
f = await ficha(Rs.OP);
ok(f.estatus === 'FORMALIZADA' && f.pagos.length === 0, 'Una renta SIN administración no genera cobros');

// IU-13
r = await api(asesor, 'GET', '/admin/contratos');
ok(r.s === 403, `El asesor no entra a los contratos con administración (${r.s})`);
r = await api(dueno, 'GET', '/admin/contratos');
ok(r.s === 403, `El dueño tampoco (${r.s})`);
r = await api(admin, 'GET', '/admin/contratos');
const mio = r.j.contratos?.find((c) => c.id === Ra.OP);
ok(r.s === 200 && !!mio && mio.atrasados === 4 && mio.adeudo === 36000 && mio.plazo_meses === 6, 'Gerencia de Admin. ve el contrato con 4 atrasos y 36,000 de adeudo (aun antes de la tarea programada)');
ok(!r.j.contratos.some((c) => c.id === Rs.OP), 'El contrato sin administración no aparece');
ok(r.j.contratos[0].atrasados >= r.j.contratos[r.j.contratos.length - 1].atrasados, 'Los contratos con más atrasos aparecen primero');
r = await api(admin, 'GET', `/admin/contratos/${Ra.OP}`);
ok(r.s === 200 && r.j.pagos.length === 6, 'Detalle con el calendario completo');
r = await api(admin, 'GET', `/admin/contratos/${Rs.OP}`);
ok(r.s === 404, `El detalle de un contrato sin administración no existe (${r.s})`);

// Tarea programada: marcar atrasos y alertar una sola vez
const dirRa = (await ficha(Ra.OP)).propiedad.direccion;
const t = cron('atrasos');
ok(t[0] >= 4 && t[1] === 0 && t[2] === 0, `La tarea marca los atrasos y no repite (${t.join(',')})`);
ok((await avisos(asesor, 'Renta atrasada', dirRa)).length === 1 && (await avisos(admin, 'Renta atrasada', dirRa)).length === 1, 'Asesor y Gerencia de Admin. reciben un solo aviso por contrato');
f = await ficha(Ra.OP);
ok(f.pagos.filter((p) => p.estatus === 'ATRASADO').length === 4, 'Los 4 pagos quedaron ATRASADO en la base');

// Registro de pagos
const vencido = f.pagos.find((p) => p.estatus === 'ATRASADO').id;
r = await api(asesor, 'POST', `/admin/pagos/${vencido}/pagar`, {});
ok(r.s === 403, `El asesor no registra pagos (${r.s})`);
r = await api(admin, 'POST', `/admin/pagos/${vencido}/pagar`, { fecha_pago: '2999-01-01' });
ok(r.s === 400, `Fecha de pago futura se rechaza (${r.s})`);
r = await api(admin, 'POST', `/admin/pagos/${vencido}/pagar`, { fecha_pago: '2026-02-31' });
ok(r.s === 400, `Fecha imposible se rechaza (${r.s})`);
r = await api(admin, 'POST', `/admin/pagos/99999999/pagar`, {});
ok(r.s === 404, `Pago inexistente (${r.s})`);
const [p1, p2] = await Promise.all([1, 2].map(() => api(admin, 'POST', `/admin/pagos/${vencido}/pagar`, {})));
ok([p1.s, p2.s].sort().join() === '200,409', `Doble clic: el pago se registra una sola vez (${p1.s},${p2.s})`);
r = await api(admin, 'GET', `/admin/contratos/${Ra.OP}`);
ok(r.j.pagados === 1 && r.j.atrasados === 3 && r.j.adeudo === 27000, 'El contrato refleja 1 pagado, 3 atrasos y 27,000 de adeudo');
const sinMarcar = cron('atrasos');
ok(sinMarcar.every((n) => n === 0), 'Un pago ya cobrado no vuelve a marcarse como atrasado');

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo en orden');
process.exit(fallos ? 1 : 0);
