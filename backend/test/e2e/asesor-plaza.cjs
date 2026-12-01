// Un asesor puede cambiar de plaza (p. ej. de Mazatlán a Culiacán): solo se cambia asesor.plaza_id.
// Comprueba que, tras mudarse: lo ve el gerente de la plaza nueva y ya no el de la anterior; se le pueden asignar
// propiedades de la plaza nueva y NO de la anterior; y su ficha cuelga del gerente actual de su plaza.
// Usa a Daniela (sin casos abiertos), crea datos propios y SIEMPRE la regresa a su plaza al terminar.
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
const FINALES = ['VENDIDA', 'RENTADA', 'CANCELADA'];
const token = (id) => jwt.sign({ sub: id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '10m' });
const llamar = async (t, metodo, ruta, cuerpo) => {
  const r = await fetch(BASE + ruta, { method: metodo, headers: { Authorization: `Bearer ${t}`, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  let json = null; try { json = await r.json(); } catch { /* sin cuerpo */ }
  return { s: r.status, json };
};
const nombres = (xs) => xs.map((x) => x.nombre).sort().join(', ');

(async () => {
  const props = []; let original = null;
  try {
    const u = async (c) => (await p.usuario.findUniqueOrThrow({ where: { correo: c } })).id;
    const tRoberto = token(await u('gerente.culiacan@sagi.test')), tLucia = token(await u('gerente.mazatlan@sagi.test'));
    const daniela = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor3@sagi.test' } });
    const tDaniela = token(daniela.usuario_id);
    const pCul = await p.plaza.findUniqueOrThrow({ where: { ciudad: 'Culiacán' } });
    const pMaz = await p.plaza.findUniqueOrThrow({ where: { ciudad: 'Mazatlán' } });
    const abiertos = await p.propiedad.count({ where: { asesor_id: daniela.id, estatus: { notIn: FINALES } } });
    if (abiertos) { console.log(`✘ Daniela tiene ${abiertos} caso(s) abierto(s); no la muevo. Usa otra base o libera sus casos.`); process.exit(2); }
    original = { plaza_id: daniela.plaza_id, carga: daniela.carga_actual };
    ok(daniela.plaza_id === pMaz.id, 'Punto de partida: Daniela trabaja en Plaza Mazatlán, sin casos abiertos');

    const dueno = await p.cliente.findFirstOrThrow({ where: { correo: 'cliente@sagi.test' } });
    const nueva = (plaza, ciudad, nombre) => p.propiedad.create({ data: { dueno_id: dueno.id, plaza_id: plaza.id, direccion: `${nombre} ${SUFIJO}`, ciudad, tipo_inmueble: 'CASA', tipo_operacion: 'VENTA', estatus: 'REGISTRADA' } });
    const casaCul = await nueva(pCul, 'Culiacán', 'AsesorPlaza Culiacán'), casaMaz = await nueva(pMaz, 'Mazatlán', 'AsesorPlaza Mazatlán');
    props.push(casaCul.id, casaMaz.id);
    const asignar = (t, propId) => llamar(t, 'POST', `/propiedades/${propId}/asignar`, { asesorId: daniela.id });

    // ANTES
    let r = await llamar(tLucia, 'GET', '/gerente/plaza');
    ok(r.json.asesores.some((a) => a.nombre === 'Daniela Ruiz'), 'ANTES · Lucía (Mazatlán) ve a Daniela entre sus asesores');
    r = await llamar(tRoberto, 'GET', '/gerente/plaza');
    ok(!r.json.asesores.some((a) => a.nombre === 'Daniela Ruiz'), 'ANTES · Roberto (Culiacán) no la ve');
    r = await asignar(tRoberto, casaCul.id);
    ok(r.s === 400 && /tu plaza/i.test(r.json?.message ?? ''), `ANTES · no se le puede asignar una casa de Culiacán (${r.s}: «${r.json?.message}»)`);

    // LA MUDANZA: solo cambia asesor.plaza_id (esto es lo que se hace en la base)
    await p.asesor.update({ where: { id: daniela.id }, data: { plaza_id: pCul.id } });

    // DESPUÉS
    r = await llamar(tRoberto, 'GET', '/gerente/plaza');
    ok(r.json.asesores.some((a) => a.nombre === 'Daniela Ruiz'), 'DESPUÉS · Roberto (Culiacán) ya ve a Daniela entre sus asesores');
    ok(nombres(r.json.asesores) === 'Daniela Ruiz, Laura Pérez, Miguel Ángel Soto', `DESPUÉS · los asesores de Culiacán son ${nombres(r.json.asesores)}`);
    r = await llamar(tLucia, 'GET', '/gerente/plaza');
    ok(r.json.asesores.length === 0, 'DESPUÉS · Plaza Mazatlán se queda sin ella (0 asesores)');
    r = await asignar(tRoberto, casaCul.id);
    ok(r.s === 200, `DESPUÉS · Roberto le asigna una casa de Culiacán (${r.s})`);
    r = await llamar(tDaniela, 'GET', '/asesor/casos');
    ok(r.json.casos.some((c) => c.id === casaCul.id) && r.json.carga_actual === 1, 'DESPUÉS · Daniela ve el caso nuevo y su carga sube a 1');
    r = await asignar(tLucia, casaMaz.id);
    ok(r.s === 400, `DESPUÉS · ya no se le puede asignar una casa de Mazatlán (${r.s})`);
    ok((await llamar(tRoberto, 'GET', `/gerente/asesores/${daniela.id}`)).s === 200, 'DESPUÉS · Roberto abre la ficha de Daniela');
    ok((await llamar(tLucia, 'GET', `/gerente/asesores/${daniela.id}`)).s === 404, 'DESPUÉS · Lucía ya no puede abrirla (404)');
    const aviso = await p.notificacion.count({ where: { usuario_id: daniela.usuario_id, fecha: { gte: INICIO }, asunto: 'Tienes un caso nuevo' } });
    ok(aviso === 1, 'DESPUÉS · Daniela recibió el aviso «Tienes un caso nuevo»');
    const enl = await p.notificacion.findFirst({ where: { usuario_id: daniela.usuario_id, fecha: { gte: INICIO }, asunto: 'Tienes un caso nuevo' } });
    ok(enl?.enlace === `/casos/${casaCul.id}`, `El aviso lleva directo a su caso (${enl?.enlace})`);
  } catch (e) { console.error('✘ Error inesperado:', e); fallos++; }
  finally {
    if (original) {
      const d = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor3@sagi.test' } });
      for (const id of props) await p.propiedad.delete({ where: { id } }).catch((e) => console.error('No se pudo borrar la propiedad', id, e.message));
      await p.asesor.update({ where: { id: d.id }, data: { plaza_id: original.plaza_id, carga_actual: original.carga } });
      await p.notificacion.deleteMany({ where: { fecha: { gte: INICIO }, asunto: { in: ['Tienes un caso nuevo', 'Ya tienes asesor'] } } });
      const v = await p.asesor.findUniqueOrThrow({ where: { id: d.id } });
      ok(v.plaza_id === original.plaza_id && v.carga_actual === original.carga, 'Limpieza · Daniela regresó a Plaza Mazatlán con su carga original');
    }
    await p.$disconnect();
    console.log(fallos ? `\n${fallos} comprobación(es) fallaron.` : '\nTodas las comprobaciones pasaron.');
    process.exit(fallos ? 1 : 0);
  }
})();
