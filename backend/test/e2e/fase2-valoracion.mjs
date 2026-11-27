// Prueba de humo de la Fase 2 contra la API real (localhost:3000). Solo cuentas de desarrollo.
const B = process.env.BASE ?? 'http://localhost:3000/api';
const PASS = 'Sagi#Demo2026';
import { readFileSync as _lee } from "node:fs";
const CLAVES = JSON.parse(_lee(new URL("../../prisma/cuentas-desarrollo.json", import.meta.url), "utf8"));
let fallos = 0;
const ok = (c, m) => {
  console.log(`${c ? '✔' : '✘'} ${m}`);
  if (!c) fallos++;
};

async function api(token, method, ruta, cuerpo) {
  const h = { Authorization: `Bearer ${token}` };
  let body;
  if (cuerpo instanceof FormData) body = cuerpo;
  else if (cuerpo) {
    h['Content-Type'] = 'application/json';
    body = JSON.stringify(cuerpo);
  }
  const r = await fetch(B + ruta, { method, headers: h, body });
  const t = await r.text();
  let j;
  try { j = JSON.parse(t); } catch { j = t; }
  return { s: r.status, j, r };
}
async function login(c) {
  const r = await fetch(`${B}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ correo: `${c}@sagi.test`, contrasena: (CLAVES[c] ?? PASS) }),
  });
  const j = await r.json();
  if (!j.accessToken) throw new Error(`login ${c}: ${JSON.stringify(j)}`);
  return j.accessToken;
}
const PDF = () => new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')], { type: 'application/pdf' });
const JPG = () => new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9])], { type: 'image/jpeg' });
const form = (campos, blob, nombre) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.append(k, v);
  f.append('archivo', blob, nombre);
  return f;
};

const dueno = await login('cliente');
const gerente = await login('gerente.culiacan');
const secre = await login('secretaria');
const asesor = await login('asesor1');
const legal = await login('legal');

// 1) Captación (Fase 1) para tener una propiedad ASIGNADA
let r = await api(dueno, 'POST', '/propiedades', {
  tipo_operacion: 'VENTA', tipo_inmueble: 'CASA', direccion: 'Calle Prueba 123',
  colonia: 'Centro', ciudad: 'Culiacán', monto_esperado: 1500000,
});
ok(r.s === 201, `Dueño registra propiedad (${r.s})`);
const id = r.j.id ?? r.j.propiedad?.id;
r = await api(gerente, 'POST', `/propiedades/${id}/asignar`, { asesorId: 1, forzar: true });
ok(r.s === 200, `Gerente asigna a asesor1 (${r.s})`);

// 2) Agenda (RF-14/15)
// Día distinto en cada corrida para no chocar con visitas de pruebas anteriores.
const dia = new Date(Date.now() + (30 + Math.floor(Math.random() * 600)) * 864e5).toISOString().slice(0, 10);
r = await api(secre, 'GET', '/agenda/asesores');
ok(r.s === 200 && Array.isArray(r.j), 'Secretaria lista asesores');
r = await api(secre, 'POST', '/visitas', { propiedadId: id, fecha: dia, hora: '10:00' });
ok(r.s === 201, `Secretaria agenda visita (${r.s}) ${r.s !== 201 ? JSON.stringify(r.j) : ''}`);
const visitaId = r.j.id ?? r.j.visita?.id;
r = await api(secre, 'POST', '/visitas', { propiedadId: id, fecha: dia, hora: '10:00' });
ok(r.s === 409, `Segunda visita de la misma propiedad se bloquea (${r.s})`);
r = await api(secre, 'PATCH', `/visitas/${visitaId}/reprogramar`, { fecha: dia, hora: '10:15' });
ok(r.s === 400, `Hora fuera de bloques de 30 min se rechaza (${r.s})`);
r = await api(asesor, 'POST', '/visitas', { propiedadId: id, fecha: dia, hora: '10:00' });
ok(r.s === 403, `Asesor no puede agendar (${r.s})`);

// 3) Valoración
r = await api(asesor, 'GET', '/asesor/valoraciones');
ok(r.s === 200 && r.j.some((p) => p.id === id), 'Asesor ve el caso en valoraciones');
r = await api(dueno, 'GET', `/asesor/propiedades/${id}`);
ok(r.s === 403, `Dueño no entra a la ficha del asesor (${r.s})`);
r = await api(asesor, 'PUT', `/asesor/propiedades/${id}/valoracion`, { precio: 1450000, descripcion: 'Casa de dos plantas' });
ok(r.s === 200, `Asesor registra valoración (${r.s}) ${r.s !== 200 ? JSON.stringify(r.j) : ''}`);
r = await api(asesor, 'PUT', `/asesor/propiedades/${id}/valoracion`, { monto_renta: 5000 });
ok(r.s === 400, `Venta sin precio se rechaza (${r.s})`);

// 4) Publicación bloqueada sin documentos
r = await api(asesor, 'POST', `/asesor/propiedades/${id}/publicar`);
ok(r.s === 409 && r.j.bloqueos?.length >= 1, `Publicar sin documentos se bloquea con motivos (${r.s}: ${r.j.bloqueos?.[0]})`);

// 5) Archivos: validación por contenido real
r = await api(asesor, 'POST', `/asesor/propiedades/${id}/documentos`,
  form({ tipo: 'ESCRITURA' }, new Blob([Buffer.from('MZ ejecutable')], { type: 'application/pdf' }), 'virus.pdf'));
ok(r.s === 400, `Ejecutable disfrazado de PDF se rechaza (${r.s})`);
const docs = {};
for (const t of ['ESCRITURA', 'PREDIAL', 'CERTIFICADO_GRAVAMEN']) {
  r = await api(asesor, 'POST', `/asesor/propiedades/${id}/documentos`, form({ tipo: t }, PDF(), `${t}.pdf`));
  ok(r.s === 201, `Sube ${t} (${r.s})`);
  docs[t] = r.j.id;
}
r = await api(asesor, 'POST', `/asesor/propiedades/${id}/fotos`, form({ descripcion: 'Fachada' }, JPG(), 'f.jpg'));
ok(r.s === 201, `Sube foto (${r.s})`);
const fotoId = r.j.id;
r = await api(asesor, 'POST', `/asesor/propiedades/${id}/publicar`);
ok(r.s === 409 && /Pendiente de revisión/.test(JSON.stringify(r.j)), 'Publicar con documentos pendientes sigue bloqueado');

// 6) Área Legal
r = await api(legal, 'GET', '/legal/documentos');
ok(r.s === 200 && r.j.filter((d) => d.propiedad.id === id).length === 3, 'Legal ve 3 documentos pendientes');
r = await api(asesor, 'GET', '/legal/documentos');
ok(r.s === 403, `Asesor no entra a la cola legal (${r.s})`);
r = await api(legal, 'PATCH', `/legal/documentos/${docs.PREDIAL}`, { decision: 'RECHAZADO' });
ok(r.s === 400, `Rechazar sin observaciones se bloquea (${r.s})`);
r = await api(legal, 'PATCH', `/legal/documentos/${docs.PREDIAL}`, { decision: 'RECHAZADO', observaciones: 'Predial vencido' });
ok(r.s === 200, `Legal rechaza predial (${r.s})`);
r = await api(asesor, 'GET', `/asesor/propiedades/${id}`);
ok(r.j.estatus === 'EN_PAUSA' && /Predial vencido/.test(r.j.motivoPausa), `Propiedad en pausa con motivo visible (${r.j.estatus})`);
r = await api(asesor, 'POST', `/asesor/propiedades/${id}/reanudar`);
ok(r.s === 409, `No se reanuda con documento rechazado (${r.s})`);

// Visor de archivos: pertenencia
r = await api(legal, 'GET', `/documentos/${docs.ESCRITURA}/archivo`);
ok(r.s === 200 && r.r.headers.get('x-content-type-options') === 'nosniff', `Legal abre el documento (${r.s})`);
const otroDueno = await login('direccion').catch(() => null);
const sec = await api(secre, 'GET', `/documentos/${docs.ESCRITURA}/archivo`);
ok(sec.s === 403, `Secretaria no abre documentos legales (${sec.s})`);

// Reemplazo del documento rechazado
r = await api(asesor, 'POST', `/asesor/propiedades/${id}/documentos`, form({ tipo: 'PREDIAL' }, PDF(), 'p2.pdf'));
const predial2 = r.j.id;
r = await api(legal, 'PATCH', `/legal/documentos/${docs.PREDIAL}`, { decision: 'APROBADO' });
ok(r.s === 409, `Documento ya revisado no se revisa dos veces (${r.s})`);
r = await api(asesor, 'POST', `/asesor/propiedades/${id}/reanudar`);
ok(r.s === 200 && r.j.estatus === 'VALORADA', `Se reanuda tras corregir (${r.j.estatus})`);
for (const d of [docs.ESCRITURA, predial2, docs.CERTIFICADO_GRAVAMEN]) {
  r = await api(legal, 'PATCH', `/legal/documentos/${d}`, { decision: 'APROBADO' });
  ok(r.s === 200, `Legal aprueba documento ${d} (${r.s})`);
}

// 7) Publicar
r = await api(asesor, 'POST', `/asesor/propiedades/${id}/publicar`);
ok(r.s === 200, `Publica con todo aprobado (${r.s})`);
r = await api(asesor, 'POST', `/asesor/propiedades/${id}/publicar`);
ok(r.s === 409, `Segunda publicación se rechaza (${r.s})`);

// 8) Edición con historial
r = await api(asesor, 'PATCH', `/asesor/propiedades/${id}/ficha`, { precio: 1400000, descripcion: 'Casa remodelada' });
ok(r.s === 200 && r.j.cambios === 2, `Edita ficha publicada (${r.s}, ${r.j.cambios} cambios)`);
r = await api(asesor, 'GET', `/asesor/propiedades/${id}/historial-edicion`);
ok(r.s === 200 && r.j.length === 2, `Historial de edición registra 2 cambios (${r.j.length})`);
r = await api(asesor, 'DELETE', `/asesor/propiedades/${id}/fotos/${fotoId}`);
ok(r.s === 200, `Quita foto de ficha publicada (${r.s})`);

// 9) Dueño ve el avance
r = await api(dueno, 'GET', '/propiedades/mias');
const mia = r.j.find?.((p) => p.id === id);
ok(!!mia, `Dueño ve su propiedad (estatus ${mia?.estatus})`);

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo en orden');
console.log('propiedad de prueba:', id);
process.exit(fallos ? 1 : 0);
