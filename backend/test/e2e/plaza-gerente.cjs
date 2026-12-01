// El asesor pertenece a la PLAZA, no a la persona del gerente. Cambiar de gerente una plaza es UN solo UPDATE
// sobre `plaza`: los asesores se quedan en su plaza y pasan a reportar al gerente nuevo. Comprueba:
//   · que ya no existe asesor.gerente_id (una sola fuente de verdad);
//   · que tras intercambiar a los dos gerentes cada uno ve SOLO la plaza que ahora lleva y sus asesores;
//   · que los avisos y los archivos siguen al gerente de la plaza, no a la persona anterior.
// Intercambia a los gerentes y SIEMPRE los regresa a su plaza al terminar (aun si algo falla). Datos propios.
const R = process.env.SAGI_BACKEND ?? require('path').resolve(__dirname, '../..');
require(`${R}/node_modules/dotenv`).config({ path: `${R}/.env` });
const { PrismaClient } = require(`${R}/node_modules/@prisma/client`);
const jwt = require(`${R}/node_modules/jsonwebtoken`);
const { execFileSync } = require('child_process');
const BASE = process.env.BASE ?? 'http://localhost:3000/api';
const p = new PrismaClient();
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fallos++; };
const SUFIJO = Date.now();
const INICIO = new Date(Date.now() - 2000);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const token = (id) => jwt.sign({ sub: id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '10m' });
const get = async (t, ruta) => { const r = await fetch(BASE + ruta, { headers: { Authorization: `Bearer ${t}` } }); let json = null; try { json = await r.json(); } catch { /* binario */ } return { s: r.status, json }; };
const tarea = (m) => JSON.parse(execFileSync('node', [`${R}/test/e2e/tareas.cjs`, m], { cwd: R, encoding: 'utf8' }).trim().split('\n').pop());
const nombres = (xs) => xs.map((x) => x.nombre).sort().join(', ');

(async () => {
  const props = []; let original = null;
  try {
    // 0. Una sola fuente de verdad
    const col = await p.$queryRaw`select count(*) as n from information_schema.columns where table_schema = database() and table_name = 'asesor' and column_name = 'gerente_id'`;
    ok(Number(col[0].n) === 0, 'La tabla asesor ya NO tiene gerente_id (el asesor pertenece a la plaza)');

    const u = async (c) => (await p.usuario.findUniqueOrThrow({ where: { correo: c } })).id;
    const uRoberto = await u('gerente.culiacan@sagi.test'), uLucia = await u('gerente.mazatlan@sagi.test');
    const tRoberto = token(uRoberto), tLucia = token(uLucia), tDueno = token(await u('cliente@sagi.test'));
    const gRoberto = await p.gerente_plaza.findUniqueOrThrow({ where: { usuario_id: uRoberto } });
    const gLucia = await p.gerente_plaza.findUniqueOrThrow({ where: { usuario_id: uLucia } });
    const pCul = await p.plaza.findUniqueOrThrow({ where: { ciudad: 'Culiacán' } });
    const pMaz = await p.plaza.findUniqueOrThrow({ where: { ciudad: 'Mazatlán' } });
    original = { cul: pCul.gerente_id, maz: pMaz.gerente_id };
    ok(original.cul === gRoberto.id && original.maz === gLucia.id, 'Punto de partida: Roberto lleva Culiacán y Lucía lleva Mazatlán');
    const asesoresAntes = (await p.asesor.findMany({ orderBy: { id: 'asc' }, select: { id: true, plaza_id: true } })).map((a) => `${a.id}:${a.plaza_id}`).join('|');

    // Datos propios: una solicitud de Culiacán con una foto, y una propiedad publicada de Laura sin ofertas (60+ días)
    const dueno = await p.cliente.findFirstOrThrow({ where: { correo: 'cliente@sagi.test' } });
    const laura = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor1@sagi.test' } });
    const a = await p.propiedad.create({ data: { dueno_id: dueno.id, plaza_id: pCul.id, direccion: `PlazaGerente Solicitud ${SUFIJO}`, ciudad: 'Culiacán', tipo_inmueble: 'CASA', tipo_operacion: 'VENTA', estatus: 'REGISTRADA' } });
    const b = await p.propiedad.create({ data: { dueno_id: dueno.id, plaza_id: pCul.id, asesor_id: laura.id, direccion: `PlazaGerente Publicada ${SUFIJO}`, ciudad: 'Culiacán', tipo_inmueble: 'CASA', tipo_operacion: 'VENTA', estatus: 'PUBLICADA', precio: 1000000, fecha_publicacion: new Date(Date.now() - 61 * 864e5) } });
    props.push(a.id, b.id);
    const fd = new FormData(); fd.append('archivo', new Blob([PNG], { type: 'image/png' }), 'a.png');
    const fotoId = (await (await fetch(`${BASE}/propiedades/${a.id}/fotos`, { method: 'POST', headers: { Authorization: `Bearer ${tDueno}` }, body: fd })).json()).id;

    // 1. ANTES del cambio
    let r = await get(tRoberto, '/gerente/plaza');
    ok(r.json.plazas.join() === 'Plaza Culiacán' && nombres(r.json.asesores) === 'Laura Pérez, Miguel Ángel Soto', 'ANTES · Roberto ve Plaza Culiacán con Laura y Miguel');
    r = await get(tLucia, '/gerente/plaza');
    ok(r.json.plazas.join() === 'Plaza Mazatlán' && nombres(r.json.asesores) === 'Daniela Ruiz', 'ANTES · Lucía ve Plaza Mazatlán con Daniela');
    ok((await get(tRoberto, `/fotos/${fotoId}/archivo`)).s === 200 && (await get(tLucia, `/fotos/${fotoId}/archivo`)).s === 404, 'ANTES · solo Roberto abre la foto de la solicitud de Culiacán');
    let avisos = async () => (await p.notificacion.findMany({ where: { fecha: { gte: INICIO }, asunto: 'Propiedad sin ofertas', mensaje: { contains: `${SUFIJO}` } }, select: { usuario_id: true } })).map((x) => x.usuario_id);
    const t1 = tarea('sinofertas');
    const dest1 = await avisos();
    ok(t1[0] >= 1 && dest1.includes(uRoberto) && dest1.includes(laura.usuario_id) && !dest1.includes(uLucia), 'ANTES · el aviso «sin ofertas» le llega a Laura y a Roberto (no a Lucía)');
    await p.notificacion.deleteMany({ where: { fecha: { gte: INICIO }, asunto: 'Propiedad sin ofertas', mensaje: { contains: `${SUFIJO}` } } });
    await p.propiedad.update({ where: { id: b.id }, data: { aviso_sin_ofertas_en: null } });

    // 2. EL CAMBIO: solo se toca la tabla plaza (esto es lo que se hace a mano en la base)
    await p.plaza.update({ where: { id: pMaz.id }, data: { gerente_id: gRoberto.id } });
    await p.plaza.update({ where: { id: pCul.id }, data: { gerente_id: gLucia.id } });

    // 3. DESPUÉS: los asesores no se movieron; los gerentes ven la plaza que ahora llevan
    const asesoresDespues = (await p.asesor.findMany({ orderBy: { id: 'asc' }, select: { id: true, plaza_id: true } })).map((x) => `${x.id}:${x.plaza_id}`).join('|');
    ok(asesoresAntes === asesoresDespues, 'Los asesores NO se movieron de plaza (plaza_id intacto)');
    r = await get(tRoberto, '/gerente/plaza');
    ok(r.json.plazas.join() === 'Plaza Mazatlán' && nombres(r.json.asesores) === 'Daniela Ruiz', 'DESPUÉS · Roberto ve Plaza Mazatlán con Daniela, y ya no ve Culiacán');
    r = await get(tLucia, '/gerente/plaza');
    ok(r.json.plazas.join() === 'Plaza Culiacán' && nombres(r.json.asesores) === 'Laura Pérez, Miguel Ángel Soto', 'DESPUÉS · Lucía ve Plaza Culiacán con Laura y Miguel');
    ok(r.json.solicitudes.some((s) => s.id === a.id), 'DESPUÉS · la solicitud de Culiacán aparece en «Por asignar» de Lucía');
    ok((await get(tLucia, `/gerente/propiedades/${a.id}`)).s === 200 && (await get(tRoberto, `/gerente/propiedades/${a.id}`)).s === 404, 'DESPUÉS · Lucía abre la solicitud completa; Roberto recibe 404');
    ok((await get(tLucia, `/gerente/asesores/${laura.id}`)).s === 200 && (await get(tRoberto, `/gerente/asesores/${laura.id}`)).s === 404, 'DESPUÉS · Lucía abre a Laura; Roberto ya no');
    ok((await get(tLucia, `/fotos/${fotoId}/archivo`)).s === 200 && (await get(tRoberto, `/fotos/${fotoId}/archivo`)).s === 404, 'DESPUÉS · los archivos siguen a la plaza: ahora los abre Lucía y no Roberto');
    const t2 = tarea('sinofertas');
    const dest2 = await avisos();
    const enl = await p.notificacion.findMany({ where: { fecha: { gte: INICIO }, asunto: 'Propiedad sin ofertas', mensaje: { contains: `${SUFIJO}` } }, select: { usuario_id: true, enlace: true } });
    ok(enl.find((x) => x.usuario_id === laura.usuario_id)?.enlace === `/casos/${b.id}` && enl.find((x) => x.usuario_id === uLucia)?.enlace === `/gerente/propiedades/${b.id}`, 'Cada quien recibe SU enlace: Laura va a su caso y el gerente a la propiedad de su plaza');
    ok(t2[0] >= 1 && dest2.includes(uLucia) && dest2.includes(laura.usuario_id) && !dest2.includes(uRoberto), 'DESPUÉS · el aviso «sin ofertas» le llega a Laura y a Lucía (el gerente ACTUAL de su plaza), no a Roberto');
  } catch (e) { console.error('✘ Error inesperado:', e); fallos++; }
  finally {
    // SIEMPRE regresar a cada gerente a su plaza
    if (original) {
      await p.plaza.update({ where: { ciudad: 'Culiacán' }, data: { gerente_id: original.cul } });
      await p.plaza.update({ where: { ciudad: 'Mazatlán' }, data: { gerente_id: original.maz } });
      const v = await p.plaza.findMany({ orderBy: { id: 'asc' }, select: { ciudad: true, gerente_id: true } });
      const igual = v.find((x) => x.ciudad === 'Culiacán').gerente_id === original.cul && v.find((x) => x.ciudad === 'Mazatlán').gerente_id === original.maz;
      ok(igual, 'Limpieza · cada gerente quedó de nuevo en su plaza original');
    }
    const fs = require('fs'), path = require('path'), raiz = process.env.UPLOADS_DIR ?? path.join(R, 'uploads');
    for (const id of props) {
      for (const f of await p.fotografia.findMany({ where: { propiedad_id: id } })) fs.rmSync(path.join(raiz, 'fotos', path.basename(f.url)), { force: true });
      await p.propiedad.delete({ where: { id } }).catch((e) => console.error('No se pudo borrar la propiedad', id, e.message));
    }
    await p.notificacion.deleteMany({ where: { fecha: { gte: INICIO }, OR: [{ mensaje: { contains: `${SUFIJO}` } }, { asunto: 'Recibimos tu propiedad' }] } });
    await p.$disconnect();
    console.log(fallos ? `\n${fallos} comprobación(es) fallaron.` : '\nTodas las comprobaciones pasaron.');
    process.exit(fallos ? 1 : 0);
  }
})();
