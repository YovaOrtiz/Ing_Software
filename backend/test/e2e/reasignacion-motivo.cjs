// Al CAMBIAR de asesor el Gerente debe decir por qué (vacaciones, incapacidad…). El motivo queda en el historial
// que ve el personal y NO llega al dueño. La primera asignación no lo pide. Usa datos propios y los borra;
// restaura la carga de los asesores que toca.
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
const token = (id) => jwt.sign({ sub: id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '10m' });
const llamar = async (t, metodo, ruta, cuerpo) => {
  const r = await fetch(BASE + ruta, { method: metodo, headers: { Authorization: `Bearer ${t}`, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const texto = await r.text(); let json = null; try { json = JSON.parse(texto); } catch { /* vacío */ }
  return { s: r.status, json, texto };
};

(async () => {
  let propId; const cargas = [];
  try {
    const u = async (c) => (await p.usuario.findUniqueOrThrow({ where: { correo: c } })).id;
    const tGerente = token(await u('gerente.culiacan@sagi.test')), tDueno = token(await u('cliente@sagi.test'));
    const tMaza = token(await u('gerente.mazatlan@sagi.test'));
    const a1 = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor1@sagi.test' } });
    const a2 = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor2@sagi.test' } });
    cargas.push([a1.id, a1.carga_actual], [a2.id, a2.carga_actual]);
    const dueno = await p.cliente.findFirstOrThrow({ where: { correo: 'cliente@sagi.test' } });
    const plaza = await p.plaza.findUniqueOrThrow({ where: { ciudad: 'Culiacán' } });
    const prop = await p.propiedad.create({ data: { dueno_id: dueno.id, plaza_id: plaza.id, direccion: `Calle Reasigna ${SUFIJO}`, ciudad: 'Culiacán', tipo_inmueble: 'CASA', tipo_operacion: 'VENTA', estatus: 'REGISTRADA' } });
    propId = prop.id;
    const asignar = (t, asesorId, extra = {}) => llamar(t, 'POST', `/propiedades/${propId}/asignar`, { asesorId, forzar: true, ...extra });

    // 1. Primera asignación: no pide motivo
    let r = await asignar(tGerente, a1.id);
    ok(r.s === 200, `La primera asignación NO pide motivo (${r.s})`);

    // 2. Cambiar de asesor: el motivo es obligatorio y se valida
    r = await asignar(tGerente, a2.id);
    ok(r.s === 400 && /por qué/i.test(r.json?.message ?? ''), `Cambiar de asesor sin motivo se rechaza (${r.s}: ${r.json?.message})`);
    r = await asignar(tGerente, a2.id, { motivo: 'PORQUE_SI' });
    ok(r.s === 400, `Un motivo que no está en la lista se rechaza (${r.s})`);
    r = await asignar(tGerente, a2.id, { motivo: 'OTRO' });
    ok(r.s === 400, `«Otro motivo» sin explicación se rechaza (${r.s})`);
    r = await asignar(tGerente, a2.id, { motivo: 'OTRO', detalle: 'a' });
    ok(r.s === 400, `«Otro motivo» con una sola letra se rechaza (${r.s})`);
    r = await asignar(tGerente, a2.id, { motivo: 'VACACIONES', detalle: 'x'.repeat(151) });
    ok(r.s === 400, `Un detalle de más de 150 caracteres se rechaza (${r.s})`);
    const sinCambio = await p.propiedad.findUniqueOrThrow({ where: { id: propId } });
    ok(sinCambio.asesor_id === a1.id, 'Los rechazos no cambiaron al asesor');
    r = await asignar(tMaza, a2.id, { motivo: 'VACACIONES' });
    ok(r.s === 403, `El gerente de otra plaza no puede cambiar de asesor (${r.s})`);

    // 3. Cambio válido
    r = await asignar(tGerente, a2.id, { motivo: 'INCAPACIDAD', detalle: 'del 1 al 15 de diciembre' });
    ok(r.s === 200, `Cambio con motivo válido (${r.s})`);
    const ahora = await p.propiedad.findUniqueOrThrow({ where: { id: propId } });
    ok(ahora.asesor_id === a2.id, 'La propiedad pasó al nuevo asesor');

    // 4. El gerente ve el motivo en el historial
    r = await llamar(tGerente, 'GET', `/gerente/propiedades/${propId}`);
    const mov = r.json.historial.find((h) => h.motivo_interno);
    ok(mov?.motivo_interno === 'Incapacidad: del 1 al 15 de diciembre', `El historial del gerente guarda el motivo («${mov?.motivo_interno}»)`);
    ok(/Reasignación de .* a /.test(mov?.motivo ?? ''), 'Sigue anotando de quién a quién se cambió');
    ok(r.json.historial.filter((h) => h.motivo_interno).length === 1, 'La primera asignación no tiene motivo interno');

    // 5. El dueño NO lo ve (es información interna)
    r = await llamar(tDueno, 'GET', '/propiedades/mias');
    ok(r.s === 200 && !r.texto.includes('Incapacidad') && !r.texto.includes('motivo_interno'), 'El dueño no recibe el motivo en «Mis propiedades»');

    // 6. Motivo sin detalle también vale
    r = await asignar(tGerente, a1.id, { motivo: 'CARGA_TRABAJO' });
    ok(r.s === 200, `Un motivo de la lista sin detalle es válido (${r.s})`);
    r = await llamar(tGerente, 'GET', `/gerente/propiedades/${propId}`);
    ok(r.json.historial.some((h) => h.motivo_interno === 'Exceso de carga de trabajo'), 'Se guarda el texto del motivo elegido');
  } catch (e) { console.error('✘ Error inesperado:', e); fallos++; }
  finally {
    if (propId) {
      await p.propiedad.delete({ where: { id: propId } }).catch((e) => console.error('No se pudo borrar la propiedad:', e.message));
      await p.notificacion.deleteMany({ where: { fecha: { gte: INICIO }, asunto: { in: ['Tienes un caso nuevo', 'Ya tienes asesor'] } } });
    }
    for (const [id, carga] of cargas) await p.asesor.update({ where: { id }, data: { carga_actual: carga } });
    await p.$disconnect();
    console.log(fallos ? `\n${fallos} comprobación(es) fallaron.` : '\nTodas las comprobaciones pasaron.');
    process.exit(fallos ? 1 : 0);
  }
})();
