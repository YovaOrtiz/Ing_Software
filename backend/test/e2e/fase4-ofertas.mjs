// Prueba de humo de la Fase 4 contra la API real (localhost:3000). Solo cuentas de desarrollo.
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
const PDF = () => new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')], { type: 'application/pdf' });
const EXE = () => new Blob([Buffer.from('MZ ejecutable disfrazado')], { type: 'application/pdf' });
const form = (campos, archivos = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.append(k, String(v));
  for (const [tipo, blob] of Object.entries(archivos)) f.append(tipo, blob, `${tipo}.pdf`);
  return f;
};
const avisos = async (t, asunto) => ((await api(t, 'GET', '/notificaciones')).j.items ?? []).filter((n) => !asunto || n.asunto === asunto);
const hoy = new Date().toISOString().slice(0, 10);

const dueno = await login('cliente');
const gerente = await login('gerente.culiacan');
const asesor = await login('asesor1');
const legal = await login('legal');
const comercial = await login('comercial');

// Publica una propiedad nueva reutilizando el flujo de las fases 1 y 2
async function crearPublicada(tipo) {
  const venta = tipo === 'VENTA';
  let r = await api(dueno, 'POST', '/propiedades', { tipo_operacion: tipo, tipo_inmueble: venta ? 'CASA' : 'DEPARTAMENTO', direccion: `Calle Oferta ${Date.now()}`, colonia: 'Centro', ciudad: 'Culiacán', monto_esperado: venta ? 1500000 : 9000 });
  const id = r.j.id ?? r.j.propiedad?.id;
  await api(gerente, 'POST', `/propiedades/${id}/asignar`, { asesorId: 1, forzar: true });
  await api(asesor, 'PUT', `/asesor/propiedades/${id}/valoracion`, venta ? { precio: 1500000, descripcion: 'Casa de prueba' } : { monto_renta: 9000, descripcion: 'Depa de prueba' });
  for (const t of ['ESCRITURA', 'PREDIAL', 'CERTIFICADO_GRAVAMEN']) {
    const f = new FormData(); f.append('tipo', t); f.append('archivo', PDF(), `${t}.pdf`);
    await api(asesor, 'POST', `/asesor/propiedades/${id}/documentos`, f);
  }
  const cola = (await api(legal, 'GET', '/legal/documentos')).j.filter((d) => d.propiedad.id === id);
  for (const d of cola) await api(legal, 'PATCH', `/legal/documentos/${d.id}`, { decision: 'APROBADO' });
  { const fd = new FormData(); fd.append('archivo', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9])], { type: 'image/jpeg' }), 'f.jpg'); await api(asesor, 'POST', `/asesor/propiedades/${id}/fotos`, fd); }
  r = await api(asesor, 'POST', `/asesor/propiedades/${id}/publicar`);
  if (r.s !== 200) throw new Error(`no se pudo publicar ${tipo}: ${JSON.stringify(r.j)}`);
  return id;
}
// CU-03/04: el Gerente de Plaza confirma al asesor antes de que este vea la oferta.
async function confirmarGerente(propiedadId) {
  const pend = ((await api(gerente, 'GET', '/gerente/solicitudes')).j.solicitudes ?? []).filter((s) => s.propiedad.id === propiedadId);
  for (const s of pend) await api(gerente, 'POST', `/gerente/solicitudes/${s.id}/confirmar`, {});
  return pend.length;
}
const ofertasAsesor = async () => (await api(asesor, 'GET', '/asesor/ofertas')).j;
const buscarOferta = (lista, id) => lista.flatMap((g) => g.ofertas.map((o) => ({ ...o, prop: g.propiedad }))).find((o) => o.id === id);

const b1 = await registrar('Compradora');
const b2 = await registrar('Comprador');
const b3 = await registrar('Tercero');
const b4 = await registrar('Inquilina');

// =========================== VENTA ===========================
console.log('— Venta —');
const V = await crearPublicada('VENTA');
ok(V > 0, `Propiedad en venta publicada (${V})`);
// Los avisos se guardan con precisión de segundos y la lista trae solo los 50 últimos: se filtra por fecha.
const t0 = new Date(Date.now() - 1000);
const desde = (lista, t) => lista.filter((n) => new Date(n.fecha) >= t);

let r = await api(b1, 'POST', '/ofertas', form({ propiedadId: V, monto: 1300000 }));
ok(r.s === 201, `Cliente presenta oferta de compra sin documentos (${r.s})`);
const o1 = r.j.id;
r = await api(b1, 'POST', '/ofertas', form({ propiedadId: V, monto: 1310000 }));
ok(r.s === 409, `Segunda oferta activa del mismo cliente se rechaza (${r.s})`);
r = await api(b2, 'POST', '/ofertas', form({ propiedadId: V, monto: 1400000 }, { IDENTIFICACION: EXE() }));
ok(r.s === 400, `Documento falso (ejecutable) se rechaza y no crea la oferta (${r.s})`);
r = await api(b2, 'POST', '/ofertas', form({ propiedadId: V, monto: 1400000 }, { IDENTIFICACION: PDF() }));
ok(r.s === 201, `Segundo cliente ofrece más, con identificación (${r.s})`);
const o2 = r.j.id;
r = await api(dueno, 'POST', '/ofertas', form({ propiedadId: V, monto: 1 }));
ok(r.s === 409, `El dueño no puede ofertar por su propia propiedad (${r.s})`);
r = await api(b1, 'POST', '/ofertas', form({ propiedadId: V, monto: -5 }));
ok(r.s === 400, `Monto negativo se rechaza (${r.s})`);
r = await api(b1, 'POST', '/ofertas', form({ propiedadId: V, monto: 100, extra: 'x' }));
ok(r.s === 400 || r.s === 409, `Campos desconocidos no se aceptan (${r.s})`);

// Intermediación (CU-03/04): la oferta pasa primero por el Gerente de Plaza
ok(!(await ofertasAsesor()).some((g) => g.propiedad.id === V), 'Antes de que el Gerente confirme, el asesor no ve las ofertas');
r = await api(asesor, 'POST', `/asesor/ofertas/${o1}/decision`, { decision: 'RECHAZAR' });
ok(r.s === 404, `El asesor no decide sobre una oferta sin confirmar (${r.s})`);
ok(desde(await avisos(dueno, 'Recibiste una oferta'), t0).length === 0, 'Al dueño no se le avisa directo: se la presenta su asesor (RF-18)');
ok(desde(await avisos(gerente, 'Nueva oferta por asignar'), t0).length === 2, 'El Gerente recibe un aviso por cada oferta');
{
  const sol = ((await api(gerente, 'GET', '/gerente/solicitudes')).j.solicitudes ?? []).find((s) => s.propiedad.id === V);
  const otro = ((await api(gerente, 'GET', '/gerente/solicitudes')).j.asesores ?? []).find((a) => a.id !== 1);
  if (otro) {
    r = await api(gerente, 'POST', `/gerente/solicitudes/${sol.id}/confirmar`, { asesorId: otro.id });
    ok(r.s === 400, `Con una oferta, el Gerente no cambia al asesor de la propiedad (${r.s})`);
  }
}
ok(desde(await avisos(asesor, 'Nueva oferta'), t0).length === 0, 'El asesor no recibe aviso de la oferta antes de la confirmación');
ok((await confirmarGerente(V)) === 2, 'El Gerente confirma las 2 solicitudes que generaron las ofertas');
ok(desde(await avisos(asesor, 'Nueva oferta'), t0).length === 2, 'Tras confirmar, el asesor recibe un aviso por oferta');

let lista = await ofertasAsesor();
const grupo = lista.find((g) => g.propiedad.id === V);
ok(grupo?.ofertas.map((o) => o.id).join() === `${o2},${o1}`, 'Ofertas simultáneas ordenadas por monto (mayor primero)');
ok(grupo.ofertas[0].cliente.telefono === '6671234567', 'El asesor ve los datos del cliente que ofertó');

// Privacidad de los documentos de la oferta
const docOferta = grupo.ofertas[0].documentos[0]?.id;
ok(!!docOferta, 'La oferta trae su documento adjunto');
r = await api(asesor, 'GET', `/documentos/${docOferta}/archivo`);
ok(r.s === 200, `El asesor abre el documento de la oferta (${r.s})`);
r = await api(b2, 'GET', `/documentos/${docOferta}/archivo`);
ok(r.s === 200, `Quien ofertó abre su documento (${r.s})`);
r = await api(dueno, 'GET', `/documentos/${docOferta}/archivo`);
ok(r.s === 404, `El dueño NO ve los documentos financieros del cliente (${r.s})`);
r = await api(b1, 'GET', `/documentos/${docOferta}/archivo`);
ok(r.s === 404, `Otro cliente no ve documentos ajenos (${r.s})`);
r = await api(legal, 'GET', `/documentos/${docOferta}/archivo`);
ok(r.s === 404, `El Área Legal no ve documentos de ofertas (${r.s})`);
r = await api(legal, 'PATCH', `/legal/documentos/${docOferta}`, { decision: 'APROBADO' });
ok(r.s === 404, `El Área Legal no puede revisar documentos de ofertas (${r.s})`);

r = await api(dueno, 'POST', `/asesor/ofertas/${o1}/decision`, { decision: 'ACEPTAR' });
ok(r.s === 403, `El dueño no registra decisiones directamente (${r.s})`);
r = await api(b1, 'POST', `/asesor/ofertas/${o1}/decision`, { decision: 'ACEPTAR' });
ok(r.s === 403, `El cliente no se acepta su propia oferta (${r.s})`);

// Ciclo de contraoferta
r = await api(asesor, 'POST', `/asesor/ofertas/${o1}/decision`, { decision: 'CONTRAOFERTA' });
ok(r.s === 400, `Contraoferta sin monto se rechaza (${r.s})`);
r = await api(asesor, 'POST', `/asesor/ofertas/${o1}/decision`, { decision: 'CONTRAOFERTA', monto_contraoferta: 1350000 });
ok(r.s === 200, `Dueño (vía asesor) hace contraoferta (${r.s})`);
let mias = (await api(b1, 'GET', '/ofertas/mias')).j.find((o) => o.id === o1);
ok(mias.estatus === 'CONTRAOFERTA' && mias.monto_contraoferta === 1350000 && mias.acciones.join() === 'ACEPTAR,MEJORAR,DESISTIR', 'El cliente ve la contraoferta y sus 3 opciones');
r = await api(b1, 'POST', `/ofertas/${o1}/responder`, { accion: 'MEJORAR' });
ok(r.s === 400, `Mejorar sin monto se rechaza (${r.s})`);
r = await api(b1, 'POST', `/ofertas/${o1}/responder`, { accion: 'MEJORAR', monto: 1380000 });
ok(r.s === 200, `Cliente mejora su oferta (${r.s})`);
mias = (await api(b1, 'GET', '/ofertas/mias')).j.find((o) => o.id === o1);
ok(mias.estatus === 'PENDIENTE' && mias.monto === 1380000 && mias.monto_contraoferta === null, 'El ciclo se reinicia: pendiente con el nuevo monto');
r = await api(b2, 'POST', `/ofertas/${o1}/responder`, { accion: 'DESISTIR' });
ok(r.s === 404, `Un cliente no responde por la oferta de otro (${r.s})`);
r = await api(asesor, 'POST', `/asesor/ofertas/${o1}/decision`, { decision: 'CONTRAOFERTA', monto_contraoferta: 1400000 });
ok(r.s === 200, `La contraoferta se puede repetir (${r.s})`);

// Carrera: el asesor acepta la oferta 2 mientras el cliente 1 acepta la contraoferta
const [x, y] = await Promise.all([
  api(asesor, 'POST', `/asesor/ofertas/${o2}/decision`, { decision: 'ACEPTAR' }),
  api(b1, 'POST', `/ofertas/${o1}/responder`, { accion: 'ACEPTAR' }),
]);
ok([x.s, y.s].sort().join() === '200,409', `Dos aceptaciones simultáneas: solo una gana (${x.s},${y.s})`);
const gana = x.s === 200 ? o2 : o1;
const pierde = x.s === 200 ? o1 : o2;
const tokGana = x.s === 200 ? b2 : b1;
const tokPierde = x.s === 200 ? b1 : b2;
lista = await ofertasAsesor();
ok(lista.find((g) => g.propiedad.id === V).propiedad.estatus === 'EN_NEGOCIACION', 'La propiedad pasa a EN_NEGOCIACION');
r = await api(b3, 'POST', '/ofertas', form({ propiedadId: V, monto: 2000000 }));
ok(r.s === 404, `Ya no se reciben ofertas en negociación (${r.s})`);
// Si ganó el asesor, el cliente recibe «aceptada»; si ganó el cliente (contraoferta), se avisa al asesor.
ok(x.s === 200 ? (await avisos(tokGana, '¡Tu oferta fue aceptada!')).length === 1 : (await avisos(asesor, 'Contraoferta aceptada')).length >= 1, 'Se avisa de la aceptación a quien corresponde');

// Formalización
console.log('— Formalización —');
const montoPactado = buscarOferta(lista, gana).monto;
r = await api(asesor, 'POST', `/asesor/ofertas/${pierde}/operacion`, { notarioId: 1 });
ok(r.s === 409, `No se formaliza una oferta que no fue aceptada (${r.s})`);
r = await api(asesor, 'POST', `/asesor/ofertas/${gana}/operacion`, {});
ok(r.s === 400, `Formalizar sin notario se rechaza (${r.s})`);
r = await api(asesor, 'POST', `/asesor/ofertas/${gana}/operacion`, { notarioId: 1 });
ok(r.s === 201, `Asesor inicia la formalización con notario (${r.s})`);
const OP = r.j.id;
r = await api(asesor, 'POST', `/asesor/ofertas/${gana}/operacion`, { notarioId: 1 });
ok(r.s === 409, `No se crea una segunda operación (${r.s})`);
r = await api(b3, 'GET', `/asesor/operaciones/${OP}`);
ok(r.s === 403, `Un cliente no entra a la operación del asesor (${r.s})`);
let f = (await api(asesor, 'GET', `/asesor/operaciones/${OP}`)).j;
ok(f.tipo === 'VENTA' && f.monto === montoPactado && f.bloqueos.length >= 1, `Ficha de operación con bloqueos explicados (${f.bloqueos[0]})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${OP}/formalizar`, { fecha_firma: hoy });
ok(r.s === 409 && r.j.bloqueos?.length >= 1, `Formalizar sin expediente se bloquea con motivos (${r.s})`);

const subir = async (tipo, blob = PDF()) => {
  const fd = new FormData(); fd.append('tipo', tipo); fd.append('archivo', blob, `${tipo}.pdf`);
  return api(asesor, 'POST', `/asesor/operaciones/${OP}/documentos`, fd);
};
r = await subir('CONTRATO', EXE());
ok(r.s === 400, `Contrato falso se rechaza (${r.s})`);
const docs = {};
for (const t of ['CONTRATO', 'IDENTIFICACION']) { r = await subir(t); ok(r.s === 201, `Sube ${t} al expediente (${r.s})`); docs[t] = r.j.id; }
r = await api(asesor, 'POST', `/asesor/operaciones/${OP}/formalizar`, { fecha_firma: hoy });
ok(r.s === 409 && /Pendiente de revisión/.test(JSON.stringify(r.j)), 'Con documentos pendientes de revisión sigue bloqueado');

let cola = (await api(legal, 'GET', '/legal/documentos')).j.filter((d) => d.origen === 'EXPEDIENTE' && [docs.CONTRATO, docs.IDENTIFICACION].includes(d.id));
ok(cola.length === 2, 'El Área Legal ve los 2 documentos del expediente');
r = await api(legal, 'GET', `/documentos/${docs.CONTRATO}/archivo`);
ok(r.s === 200, `Legal abre el contrato del expediente (${r.s})`);
r = await api(dueno, 'GET', `/documentos/${docs.CONTRATO}/archivo`);
ok(r.s === 200, `El dueño (parte de la operación) ve el expediente (${r.s})`);
r = await api(b3, 'GET', `/documentos/${docs.CONTRATO}/archivo`);
ok(r.s === 404, `Un tercero no ve el expediente (${r.s})`);
r = await api(legal, 'PATCH', `/legal/documentos/${docs.CONTRATO}`, { decision: 'RECHAZADO', observaciones: 'Falta firma de testigos' });
ok(r.s === 200, `Legal rechaza el contrato con observaciones (${r.s})`);
lista = await ofertasAsesor();
ok(lista.find((g) => g.propiedad.id === V).propiedad.estatus === 'EN_NEGOCIACION', 'Rechazar un documento del expediente NO pausa la propiedad');
ok((await avisos(asesor, 'Documento del expediente rechazado')).length >= 1, 'El asesor recibe el aviso del rechazo');
r = await subir('CONTRATO'); const contrato2 = r.j.id;
for (const d of [docs.IDENTIFICACION, contrato2]) { r = await api(legal, 'PATCH', `/legal/documentos/${d}`, { decision: 'APROBADO' }); ok(r.s === 200, `Legal aprueba documento ${d} (${r.s})`); }

r = await api(asesor, 'POST', `/asesor/operaciones/${OP}/posponer`, { motivo: 'x' });
ok(r.s === 400, `Posponer sin motivo claro se rechaza (${r.s})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${OP}/posponer`, { motivo: 'Pago del enganche no completado' });
ok(r.s === 200, `Se pospone el cierre con motivo (${r.s})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${OP}/formalizar`, { fecha_firma: hoy });
ok(r.s === 409 && /pospuesto/.test(JSON.stringify(r.j)), 'Una operación pospuesta no se formaliza');
ok((await avisos(gerente, 'Cierre pospuesto')).length >= 1, 'El Gerente recibe aviso de la posposición');
r = await api(asesor, 'POST', `/asesor/operaciones/${OP}/reanudar`);
ok(r.s === 200, `Se reanuda el cierre (${r.s})`);

r = await api(asesor, 'POST', `/asesor/operaciones/${OP}/formalizar`, { fecha_firma: '2026-02-31' });
ok(r.s === 400, `Fecha de firma imposible se rechaza (${r.s})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${OP}/formalizar`, { fecha_firma: '2099-01-01' });
ok(r.s === 400, `Fecha de firma demasiado lejana se rechaza (${r.s})`);
const cargaAsesor = async () => (await api(gerente, 'GET', '/gerente/plaza')).j.asesores.find((a) => a.id === 1).carga_actual;
const cargaAntes = await cargaAsesor();
const cfg = (await api(comercial, 'GET', '/comercial/comisiones')).j;
const pa = cfg.vigente.porcentaje_asesor, pc = cfg.vigente.porcentaje_credix;
r = await api(asesor, 'POST', `/asesor/operaciones/${OP}/formalizar`, { fecha_firma: hoy });
ok(r.s === 200, `Asesor formaliza la venta (${r.s})`);
ok((await cargaAsesor()) === cargaAntes - 1, `Al cerrar, el asesor recupera un lugar en su carga (${cargaAntes} → ${await cargaAsesor()})`);
ok(r.j.estatus === 'VENDIDA' && r.j.comisiones.asesor === Math.round(montoPactado * pa) / 100 && r.j.comisiones.credix === Math.round(montoPactado * pc) / 100, `2 comisiones calculadas sobre ${montoPactado} (${pa} % y ${pc} %)`);
r = await api(asesor, 'POST', `/asesor/operaciones/${OP}/formalizar`, { fecha_firma: hoy });
ok(r.s === 409, `No se formaliza dos veces (${r.s})`);
r = await api(asesor, 'POST', `/asesor/operaciones/${OP}/cancelar`, { motivo: 'Ya no quiero' });
ok(r.s === 409, `Una operación formalizada no se cancela (${r.s})`);
lista = await ofertasAsesor();
ok(lista.find((g) => g.propiedad.id === V).propiedad.estatus === 'VENDIDA', 'La propiedad queda VENDIDA');
mias = (await api(tokPierde, 'GET', '/ofertas/mias')).j.find((o) => o.id === pierde);
ok(mias.estatus === 'RECHAZADA', 'La oferta que no ganó se cierra automáticamente');
ok((await avisos(tokPierde, 'La propiedad ya no está disponible')).length === 1, 'Su cliente recibe aviso de que ya no está disponible');
r = await api(tokGana, 'POST', `/ofertas/${gana}/responder`, { accion: 'DESISTIR' });
ok(r.s === 409, `Tras formalizar, el cliente ya no puede desistir (${r.s})`);
ok((await avisos(gerente, 'Operación formalizada')).length >= 1, 'El Gerente recibe aviso del cierre');
ok((await avisos(dueno, 'Operación formalizada')).length >= 1, 'El dueño recibe aviso del cierre');

// Porcentajes configurables
f = (await api(asesor, 'GET', `/asesor/operaciones/${OP}`)).j;
ok(f.comisiones.length === 2 && f.estatus === 'FORMALIZADA', 'La ficha muestra las 2 comisiones y la operación formalizada');
r = await api(asesor, 'POST', '/comercial/comisiones', { porcentaje_asesor: 2, porcentaje_credix: 3 });
ok(r.s === 403, `El asesor no cambia porcentajes (${r.s})`);
r = await api(comercial, 'POST', '/comercial/comisiones', { porcentaje_asesor: 300, porcentaje_credix: 3 });
ok(r.s === 400, `Porcentaje absurdo se rechaza (${r.s})`);
r = await api(comercial, 'POST', '/comercial/comisiones', { porcentaje_asesor: 4, porcentaje_credix: 6 });
ok(r.s === 200 && r.j.vigente.porcentaje_asesor === 4, 'Gerencia Comercial cambia los porcentajes');
f = (await api(asesor, 'GET', `/asesor/operaciones/${OP}`)).j;
ok(f.comisiones.find((c) => c.beneficiario === 'ASESOR').porcentaje === pa, 'Las operaciones ya cerradas conservan sus porcentajes originales');
await api(comercial, 'POST', '/comercial/comisiones', { porcentaje_asesor: pa, porcentaje_credix: pc }); // se restauran

// =========================== RENTA ===========================
console.log('— Renta —');
const R = await crearPublicada('RENTA');
r = await api(b4, 'POST', '/ofertas', form({ propiedadId: R, monto: 9000 }));
ok(r.s === 400 && /Identificación/.test(JSON.stringify(r.j)) && /ingresos/.test(JSON.stringify(r.j)) && /Referencia/.test(JSON.stringify(r.j)), `Solicitud de renta sin documentos se bloquea y dice cuáles faltan (${r.s})`);
r = await api(b4, 'POST', '/ofertas', form({ propiedadId: R, monto: 9000 }, { IDENTIFICACION: PDF(), REFERENCIA: PDF() }));
ok(r.s === 400 && /ingresos/.test(JSON.stringify(r.j)) && !/Referencia/.test(JSON.stringify(r.j)), 'Con documentos incompletos sigue bloqueada (solo falta ingresos)');
r = await api(b4, 'POST', '/ofertas', form({ propiedadId: R, monto: 9000 }, { IDENTIFICACION: PDF(), COMPROBANTE_INGRESOS: PDF(), REFERENCIA: PDF(), AVAL: PDF() }));
ok(r.s === 201, `Con los documentos requeridos se envía la solicitud de renta (${r.s})`);
const oR = r.j.id;
await confirmarGerente(R);
r = await api(asesor, 'POST', `/asesor/ofertas/${oR}/decision`, { decision: 'ACEPTAR' });
ok(r.s === 200, `Se acepta la solicitud de renta (${r.s})`);
r = await api(asesor, 'POST', `/asesor/ofertas/${oR}/operacion`, { notarioId: 2 });
ok(r.s === 400, `Un arrendamiento exige fecha de inicio (${r.s})`);
r = await api(asesor, 'POST', `/asesor/ofertas/${oR}/operacion`, { notarioId: 2, fecha_inicio: '2026-12-15', plazo_meses: 12, deposito: 9000 });
ok(r.s === 201, `Inicia la operación de arrendamiento (${r.s})`);
const OPR = r.j.id;
f = (await api(asesor, 'GET', `/asesor/operaciones/${OPR}`)).j;
ok(f.tipo === 'ARRENDAMIENTO' && f.arrendamiento.plazo_meses === 12 && f.arrendamiento.deposito === 9000, 'La ficha trae plazo, depósito y tipo de contrato');

// El cliente desiste: la propiedad vuelve al catálogo y la operación se cancela
r = await api(b4, 'POST', `/ofertas/${oR}/responder`, { accion: 'DESISTIR' });
ok(r.s === 200, `El cliente desiste (${r.s})`);
f = (await api(asesor, 'GET', `/asesor/operaciones/${OPR}`)).j;
ok(f.estatus === 'CANCELADA' && /desisti/i.test(f.motivo_cancelacion), 'La operación se cancela con el motivo registrado');
r = await api(b4, 'GET', `/catalogo/${R}`);
ok(r.s === 200 && r.j.oferta === null, 'La propiedad vuelve a PUBLICADA y puede ofertar de nuevo');

// Cancelación por el asesor
r = await api(b4, 'POST', '/ofertas', form({ propiedadId: R, monto: 8500 }, { IDENTIFICACION: PDF(), COMPROBANTE_INGRESOS: PDF(), REFERENCIA: PDF() }));
ok(r.s === 201, `Presenta una nueva solicitud tras desistir (${r.s})`);
const oR2 = r.j.id;
await api(asesor, 'POST', `/asesor/ofertas/${oR2}/decision`, { decision: 'ACEPTAR' });
r = await api(asesor, 'POST', `/asesor/ofertas/${oR2}/operacion`, { notarioNuevo: { nombre: 'Lic. Notario Aportado', telefono: '6671112233' }, fecha_inicio: '2027-01-01', plazo_meses: 24 });
ok(r.s === 201, `Notario aportado por las partes (${r.s})`);
const OPR2 = r.j.id;
r = await api(asesor, 'POST', `/asesor/operaciones/${OPR2}/cancelar`, { motivo: 'Las partes no llegaron a un acuerdo' });
ok(r.s === 200, `El asesor cancela con motivo (${r.s})`);
f = (await api(asesor, 'GET', `/asesor/operaciones/${OPR2}`)).j;
ok(f.estatus === 'CANCELADA' && f.motivo_cancelacion.includes('acuerdo'), 'Motivo de cancelación guardado');
r = await api(asesor, 'POST', `/asesor/operaciones/${OPR2}/cancelar`, { motivo: 'Otra vez cancelando' });
ok(r.s === 409, `No se cancela dos veces (${r.s})`);
r = await api(b4, 'GET', `/catalogo/${R}`);
ok(r.s === 200, 'La propiedad rentada-cancelada vuelve a estar disponible en el catálogo');
r = await api(asesor, 'POST', `/asesor/ofertas/${oR2}/decision`, { decision: 'RECHAZAR' });
ok(r.s === 404 || r.s === 409, `Una oferta cancelada ya no admite decisiones (${r.s})`);

// Deja una oferta pendiente para probar el recordatorio de 48 h (ext. 10a) desde la base
r = await api(b3, 'POST', '/ofertas', form({ propiedadId: R, monto: 8000 }, { IDENTIFICACION: PDF(), COMPROBANTE_INGRESOS: PDF(), REFERENCIA: PDF() }));
ok(r.s === 201, `Deja una oferta pendiente para el recordatorio (${r.s})`);
await confirmarGerente(R);

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo en orden');
console.log(JSON.stringify({ V, R, o1, o2, OP }));
process.exit(fallos ? 1 : 0);
