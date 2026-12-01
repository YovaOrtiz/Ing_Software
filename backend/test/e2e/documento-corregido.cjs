// Flujo correcto cuando Legal rechaza un documento:
//   Legal rechaza → la propiedad queda En pausa → el Asesor sube la versión CORREGIDA y reanuda → Legal recibe un
//   aviso y la ve de nuevo en su revisión (solo la versión nueva) → la aprueba → ya se puede publicar.
// Comprueba además que el gerente ve UNA fila por documento (la versión vigente) y no el rechazo viejo.
// Usa datos propios, firma tokens (no gasta el límite de login) y los borra.
const R = process.env.SAGI_BACKEND ?? require('path').resolve(__dirname, '../..');
require(`${R}/node_modules/dotenv`).config({ path: `${R}/.env` });
const { PrismaClient } = require(`${R}/node_modules/@prisma/client`);
const jwt = require(`${R}/node_modules/jsonwebtoken`);
const BASE = process.env.BASE ?? 'http://localhost:3000/api';
const p = new PrismaClient();
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fallos++; };
const SUFIJO = Date.now();
const INICIO = new Date(Date.now() - 2000);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
const token = (id) => jwt.sign({ sub: id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '10m' });
const api = async (t, metodo, ruta, cuerpo) => {
  const r = await fetch(BASE + ruta, { method: metodo, headers: { Authorization: `Bearer ${t}`, ...(cuerpo && !(cuerpo instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo instanceof FormData ? cuerpo : cuerpo ? JSON.stringify(cuerpo) : undefined });
  let json = null; try { json = await r.json(); } catch { /* sin cuerpo */ }
  return { s: r.status, json };
};
const subir = (t, id, tipo) => { const fd = new FormData(); fd.append('tipo', tipo); fd.append('archivo', new Blob([PDF], { type: 'application/pdf' }), `${tipo}.pdf`); return api(t, 'POST', `/asesor/propiedades/${id}/documentos`, fd); };

(async () => {
  let propId;
  try {
    const u = async (c) => (await p.usuario.findUniqueOrThrow({ where: { correo: c } })).id;
    const uLegal = await u('legal@sagi.test');
    const tLegal = token(uLegal), tAsesor = token(await u('asesor1@sagi.test')), tRoberto = token(await u('gerente.culiacan@sagi.test'));
    const laura = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor1@sagi.test' } });
    const dueno = await p.cliente.findFirstOrThrow({ where: { correo: 'cliente@sagi.test' } });
    const pCul = await p.plaza.findUniqueOrThrow({ where: { ciudad: 'Culiacán' } });
    const prop = await p.propiedad.create({ data: { dueno_id: dueno.id, plaza_id: pCul.id, asesor_id: laura.id, direccion: `Corregido ${SUFIJO}`, ciudad: 'Culiacán', tipo_inmueble: 'CASA', tipo_operacion: 'VENTA', estatus: 'VALORADA', precio: 1200000 } });
    propId = prop.id;
    await p.fotografia.create({ data: { propiedad_id: propId, url: `x-${SUFIJO}.png` } }); // publicar exige al menos una foto
    const avisosLegal = (asunto) => p.notificacion.count({ where: { usuario_id: uLegal, fecha: { gte: INICIO }, asunto, mensaje: { contains: `${SUFIJO}` } } });
    const cola = async () => (await api(tLegal, 'GET', '/legal/documentos')).json.filter((d) => d.propiedad.id === propId);

    // 1. Primera carga: sin aviso por cada archivo
    for (const t of ['ESCRITURA', 'PREDIAL', 'CERTIFICADO_GRAVAMEN']) ok((await subir(tAsesor, propId, t)).s === 201, `El asesor sube ${t}`);
    ok((await avisosLegal('Documento corregido por revisar')) === 0, 'La primera carga NO manda un aviso por cada archivo');
    let c = await cola();
    ok(c.length === 3, `Legal ve los 3 documentos de la propiedad (${c.length})`);

    // 2. Legal aprueba dos y rechaza el certificado
    for (const d of c.filter((x) => x.tipo !== 'CERTIFICADO_GRAVAMEN')) ok((await api(tLegal, 'PATCH', `/legal/documentos/${d.id}`, { decision: 'APROBADO' })).s === 200, `Legal aprueba ${d.tipo}`);
    const cert = c.find((x) => x.tipo === 'CERTIFICADO_GRAVAMEN');
    let r = await api(tLegal, 'PATCH', `/legal/documentos/${cert.id}`, { decision: 'RECHAZADO', observaciones: 'esta ilgible' });
    ok(r.s === 200, 'Legal rechaza el certificado: «esta ilgible»');
    ok((await p.propiedad.findUniqueOrThrow({ where: { id: propId } })).estatus === 'EN_PAUSA', 'La propiedad queda En pausa');
    ok((await cola()).length === 0, 'Lo rechazado sale de la cola de Legal (ya no hay nada por revisar)');

    // 3. El asesor sube la versión corregida y reanuda
    r = await subir(tAsesor, propId, 'CERTIFICADO_GRAVAMEN'); ok(r.s === 201, 'El asesor sube la versión corregida');
    ok((await avisosLegal('Documento corregido por revisar')) === 1, 'Legal recibe UN aviso: «Documento corregido por revisar»');
    const aviso = await p.notificacion.findFirst({ where: { usuario_id: uLegal, fecha: { gte: INICIO }, asunto: 'Documento corregido por revisar' } });
    ok(aviso?.enlace === `/legal?propiedad=${propId}`, `El aviso lo lleva a la revisión de ESA propiedad (${aviso?.enlace})`);
    r = await api(tAsesor, 'POST', `/asesor/propiedades/${propId}/reanudar`); ok(r.s === 200, 'El asesor reanuda la propiedad');

    // 4. Legal la ve de nuevo: solo la versión nueva
    c = await cola();
    ok(c.length === 1 && c[0].tipo === 'CERTIFICADO_GRAVAMEN' && c[0].id > cert.id, 'Legal vuelve a ver el documento: solo la versión NUEVA, no la rechazada');

    // 5. Mientras está en revisión, el gerente ve el estado real
    r = await api(tRoberto, 'GET', `/gerente/propiedades/${propId}`);
    let g = r.json.documentos.find((d) => d.tipo === 'CERTIFICADO_GRAVAMEN');
    ok(r.json.documentos.length === 3 && g.estatus === 'PENDIENTE' && g.rechazoAnterior === 'esta ilgible', 'El gerente ve 3 filas; el certificado «En revisión» con la nota de que la anterior se rechazó');

    // 6. Legal la aprueba
    ok((await api(tLegal, 'PATCH', `/legal/documentos/${c[0].id}`, { decision: 'APROBADO' })).s === 200, 'Legal aprueba la versión corregida');
    ok((await cola()).length === 0, 'La cola de Legal queda vacía para esa propiedad');
    r = await api(tRoberto, 'GET', `/gerente/propiedades/${propId}`);
    g = r.json.documentos.find((d) => d.tipo === 'CERTIFICADO_GRAVAMEN');
    ok(r.json.documentos.length === 3 && r.json.documentos.every((d) => d.estatus === 'APROBADO') && g.versiones === 2, 'El gerente ve las 3 filas Aprobadas (el certificado, de 2 versiones): ya no aparece el «Rechazado» viejo');
    r = await api(tAsesor, 'POST', `/asesor/propiedades/${propId}/publicar`); ok(r.s === 200 || r.s === 201, `Con todo aprobado, el asesor ya puede publicar (${r.s}${r.json?.message ? ': ' + r.json.message : ''})`);
  } catch (e) { console.error('✘ Error inesperado:', e); fallos++; }
  finally {
    if (propId) {
      await p.historial_edicion.deleteMany({ where: { propiedad_id: propId } });
      await p.documento.deleteMany({ where: { propiedad_id: propId } });
      await p.propiedad.delete({ where: { id: propId } }).catch((e) => console.error('No se pudo borrar la propiedad:', e.message));
      await p.notificacion.deleteMany({ where: { fecha: { gte: INICIO }, OR: [{ mensaje: { contains: `${SUFIJO}` } }, { asunto: { in: ['Documento rechazado', 'Documentación aprobada', 'Tu propiedad está en pausa', 'Tu propiedad ya está publicada', 'Documento corregido por revisar'] } }] } });
    }
    await p.$disconnect();
    console.log(fallos ? `\n${fallos} comprobación(es) fallaron.` : '\nTodas las comprobaciones pasaron.');
    process.exit(fallos ? 1 : 0);
  }
})();
