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
// CU-03/04: el Gerente de Plaza confirma al asesor antes de que este vea la oferta.
async function confirmarGerente(propiedadId) {
  const pend = ((await api(gerente, 'GET', '/gerente/solicitudes')).j.solicitudes ?? []).filter((s) => s.propiedad.id === propiedadId);
  for (const s of pend) await api(gerente, 'POST', `/gerente/solicitudes/${s.id}/confirmar`, {});
}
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
const ofertasAsesor = async () => (await api(asesor, 'GET', '/asesor/ofertas')).j;
const buscarOferta = (lista, id) => lista.flatMap((g) => g.ofertas.map((o) => ({ ...o, prop: g.propiedad }))).find((o) => o.id === id);


const b1 = await registrar('Compradora');
const b2 = await registrar('Comprador');
const resultados = [];
for (let i = 0; i < 10; i++) {
  const V = await crearPublicada('VENTA');
  const o1 = (await api(b1, 'POST', '/ofertas', form({ propiedadId: V, monto: 1300000 }))).j.id;
  const o2 = (await api(b2, 'POST', '/ofertas', form({ propiedadId: V, monto: 1400000 }))).j.id;
  await confirmarGerente(V);
  await api(asesor, 'POST', `/asesor/ofertas/${o1}/decision`, { decision: 'CONTRAOFERTA', monto_contraoferta: 1350000 });
  const [x, y] = await Promise.all([
    api(asesor, 'POST', `/asesor/ofertas/${o2}/decision`, { decision: 'ACEPTAR' }),
    api(b1, 'POST', `/ofertas/${o1}/responder`, { accion: 'ACEPTAR' }),
  ]);
  const par = [x.s, y.s].sort().join();
  resultados.push(par);
  ok(par === '200,409', `Carrera ${i + 1}: ${x.s} / ${y.s}`);
}
console.log(JSON.stringify(resultados));
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo en orden');
process.exit(fallos ? 1 : 0);
