// Gerencia Comercial responde las solicitudes de propiedades en ciudades SIN plaza:
//   · las RECHAZA: el dueño recibe el aviso con dónde sí hay plaza y los rangos de venta y renta, y la ve «Rechazada»;
//   · o las ASIGNA a una plaza existente (el dueño solo escribió mal la ciudad) y le toca al gerente de esa plaza.
// Comprueba permisos, mensajes, historial, que no se repita una respuesta y que lo rechazado deje de escalarse.
// Usa datos propios (incluye dos propiedades publicadas en Culiacán para tener rangos) y los borra.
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
const token = (id) => jwt.sign({ sub: id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '10m' });
const api = async (t, metodo, ruta, cuerpo) => {
  const r = await fetch(BASE + ruta, { method: metodo, headers: { Authorization: `Bearer ${t}`, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  let json = null; try { json = await r.json(); } catch { /* sin cuerpo */ }
  return { s: r.status, json };
};
const pesos = (n) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(n);
const rango = (a, b) => (a === b ? `por ${pesos(a)}` : `de ${pesos(a)} a ${pesos(b)}`);
const tarea = (m) => JSON.parse(execFileSync('node', [`${R}/test/e2e/tareas.cjs`, m], { cwd: R, encoding: 'utf8' }).trim().split('\n').pop());

(async () => {
  const props = [];
  try {
    const u = async (c) => (await p.usuario.findUniqueOrThrow({ where: { correo: c } })).id;
    const uDueno = await u('cliente@sagi.test'), uRoberto = await u('gerente.culiacan@sagi.test');
    const tDueno = token(uDueno), tCom = token(await u('comercial@sagi.test')), tRoberto = token(uRoberto), tLucia = token(await u('gerente.mazatlan@sagi.test'));
    const tAsesor = token(await u('asesor1@sagi.test')), tLegal = token(await u('legal@sagi.test'));
    const pCul = await p.plaza.findUniqueOrThrow({ where: { ciudad: 'Culiacán' } });
    const laura = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor1@sagi.test' } });
    const dueno = await p.cliente.findFirstOrThrow({ where: { correo: 'cliente@sagi.test' } });

    // Dos propiedades PUBLICADAS en Culiacán: dan el rango de venta y de renta que se le informa al dueño
    const pub = (extra) => p.propiedad.create({ data: { dueno_id: dueno.id, plaza_id: pCul.id, asesor_id: laura.id, ciudad: 'Culiacán', tipo_inmueble: 'CASA', estatus: 'PUBLICADA', fecha_publicacion: new Date(), ...extra } });
    props.push((await pub({ direccion: `SinPlaza Venta ${SUFIJO}`, tipo_operacion: 'VENTA', precio: 1500000 })).id);
    props.push((await pub({ direccion: `SinPlaza Renta ${SUFIJO}`, tipo_operacion: 'RENTA', monto_renta: 15000 })).id);

    // Lo esperado se calcula desde la base: en una base con más propiedades publicadas los rangos son otros
    const agg = async (op, campo) => (await p.propiedad.aggregate({ where: { estatus: 'PUBLICADA', plaza_id: pCul.id, tipo_operacion: op }, _min: { [campo]: true }, _max: { [campo]: true } }));
    const v = await agg('VENTA', 'precio'), rt = await agg('RENTA', 'monto_renta');
    const esperadoCul = `Culiacán (ventas ${rango(Number(v._min.precio), Number(v._max.precio))}; rentas ${rango(Number(rt._min.monto_renta), Number(rt._max.monto_renta))})`;

    // El dueño registra tres propiedades en ciudades sin plaza
    const registrar = async (op, ciudad, nombre) => {
      const r = await api(tDueno, 'POST', '/propiedades', { tipo_operacion: op, ...(op === 'RENTA' ? { con_administracion: false } : {}), tipo_inmueble: 'CASA', direccion: `${nombre} ${SUFIJO}`, ciudad });
      props.push(r.json.id); return r;
    };
    const rA = await registrar('VENTA', 'Tijuana', 'SinPlaza A'), rB = await registrar('RENTA', 'Tijuana', 'SinPlaza B'), rC = await registrar('VENTA', 'CLN', 'SinPlaza C');
    ok([rA, rB, rC].every((r) => r.s === 201 && r.json.sinPlaza === true), 'Registrar en «Tijuana» y «CLN» funciona y queda marcado sin plaza');
    const [A, B, C] = [rA.json.id, rB.json.id, rC.json.id];

    // Permisos
    ok((await api(tCom, 'GET', '/comercial/sin-plaza')).s === 200, 'Gerencia Comercial abre la lista de solicitudes sin plaza');
    for (const [n, t] of [['un gerente de plaza', tRoberto], ['un asesor', tAsesor], ['el Área Legal', tLegal], ['el dueño', tDueno]]) {
      const l = await api(t, 'GET', '/comercial/sin-plaza'), re = await api(t, 'POST', `/comercial/sin-plaza/${A}/rechazar`, {});
      ok(l.s === 403 && re.s === 403, `${n} NO puede ver ni rechazar (403)`);
    }

    // Lista y mensaje
    let r = await api(tCom, 'GET', '/comercial/sin-plaza');
    const mias = r.json.solicitudes.filter((s) => [A, B, C].includes(s.id));
    ok(mias.length === 3 && mias.every((s) => s.dueno.telefono && s.dueno.correo), 'La lista trae las 3 con el contacto del dueño');
    ok(r.json.cobertura.includes(esperadoCul) && r.json.cobertura.includes('Mazatlán'), `«Hoy tenemos plaza en»: ${r.json.cobertura}`);
    ok(r.json.plazas.length === 2, 'Ofrece las 2 plazas existentes para asignar');
    ok(mias.find((s) => s.id === A).mensaje.includes('no tiene plaza (oficina) en Tijuana'), 'Cada solicitud muestra el mensaje exacto que recibiría el dueño');

    // RECHAZAR A (con nota)
    r = await api(tCom, 'POST', `/comercial/sin-plaza/${A}/rechazar`, { nota: 'Pronto abriremos en tu ciudad.' });
    ok(r.s === 200, `Comercial rechaza la solicitud A (${r.s})`);
    const a = await p.propiedad.findUniqueOrThrow({ where: { id: A } });
    ok(a.estatus === 'RECHAZADA' && a.plaza_id === null, 'La propiedad queda RECHAZADA');
    const hist = await p.cambio_estatus.findFirst({ where: { propiedad_id: A, estatus_nuevo: 'RECHAZADA' } });
    ok(hist && hist.estatus_anterior === 'REGISTRADA' && hist.usuario_id !== uDueno && /Tijuana/.test(hist.motivo), `Queda en el historial: «${hist?.motivo}»`);
    const aviso = await p.notificacion.findFirst({ where: { usuario_id: uDueno, fecha: { gte: INICIO }, asunto: 'Tu propiedad no está disponible' } });
    const m = aviso?.mensaje ?? '';
    ok(aviso?.enlace === '/propiedades', `El aviso de rechazo lleva al dueño a «Mis propiedades» (${aviso?.enlace})`);
    ok(m.includes('Tijuana') && m.includes('no tiene plaza (oficina)') && m.includes(esperadoCul) && m.includes('Mazatlán') && m.includes('Nota de SAGI: Pronto abriremos en tu ciudad.'),
      'El dueño recibe el aviso: no está disponible, dónde hay plaza, rangos de venta y renta, y la nota');
    const mi = (await api(tDueno, 'GET', '/propiedades/mias')).json;
    const miA = mi.find((x) => x.id === A), miB = mi.find((x) => x.id === B);
    ok(miA.estatus === 'RECHAZADA' && miA.infoPlazas?.includes('Culiacán (') && miA.infoPlazas.includes('Mazatlán'), 'En «Mis propiedades» la ve Rechazada, con las ciudades donde sí hay plaza');
    ok(miB.estatus === 'REGISTRADA' && miB.plaza_id === null && miB.infoPlazas === null, 'Una sin responder sigue «Recibida», sin plaza, y avisa que Comercial la revisará');

    // No se responde dos veces; no se mezcla con propiedades que ya tienen plaza
    r = await api(tCom, 'POST', `/comercial/sin-plaza/${A}/rechazar`, {}); ok(r.s === 409 && /ya fue atendida/.test(r.json.message), `Rechazarla otra vez se rechaza (${r.s})`);
    r = await api(tCom, 'POST', `/comercial/sin-plaza/${A}/asignar`, { plazaId: pCul.id }); ok(r.s === 409, `Asignar una ya rechazada se rechaza (${r.s})`);
    r = await api(tCom, 'POST', `/comercial/sin-plaza/${props[0]}/rechazar`, {}); ok(r.s === 409 && /ya tiene plaza/.test(r.json.message), `Una propiedad que SÍ tiene plaza no se puede rechazar (${r.s})`);
    r = await api(tCom, 'POST', '/comercial/sin-plaza/99999999/rechazar', {}); ok(r.s === 404, 'Una propiedad que no existe: 404');
    r = await api(tCom, 'GET', '/comercial/sin-plaza'); ok(!r.json.solicitudes.some((s) => s.id === A), 'La rechazada ya no aparece en la lista');

    // Lo rechazado deja de escalarse (envejecida 30 h: ni se escala ni vuelve a avisar)
    await p.propiedad.update({ where: { id: A }, data: { fecha_registro: new Date(Date.now() - 30 * 36e5) } });
    const e = tarea('escalar'); ok(e[0] === 0, `La tarea de las 24 h no escala la rechazada (${e.join(',')})`);

    // ASIGNAR C (la ciudad estaba mal escrita: «CLN»)
    r = await api(tCom, 'POST', `/comercial/sin-plaza/${C}/asignar`, { plazaId: 99999999 }); ok(r.s === 400, `Una plaza que no existe se rechaza (${r.s})`);
    r = await api(tRoberto, 'POST', `/comercial/sin-plaza/${C}/asignar`, { plazaId: pCul.id }); ok(r.s === 403, 'Un gerente no puede asignar plazas (403)');
    r = await api(tCom, 'POST', `/comercial/sin-plaza/${C}/asignar`, { plazaId: pCul.id });
    ok(r.s === 200, `Comercial asigna «CLN» a Plaza Culiacán (${r.s})`);
    const c = await p.propiedad.findUniqueOrThrow({ where: { id: C } });
    ok(c.plaza_id === pCul.id && c.ciudad === 'Culiacán' && c.estatus === 'REGISTRADA', 'La propiedad queda en Culiacán, «Por asignar»');
    r = await api(tRoberto, 'GET', '/gerente/plaza'); ok(r.json.solicitudes.some((s) => s.id === C), 'Roberto (Culiacán) la ve en «Por asignar»');
    r = await api(tLucia, 'GET', '/gerente/plaza'); ok(!r.json.solicitudes.some((s) => s.id === C), 'Lucía (Mazatlán) no la ve');
    const avG = await p.notificacion.count({ where: { usuario_id: uRoberto, fecha: { gte: INICIO }, asunto: 'Nueva propiedad por asignar', mensaje: { contains: `${SUFIJO}` } } });
    const avD = await p.notificacion.count({ where: { usuario_id: uDueno, fecha: { gte: INICIO }, asunto: 'Ya atendemos tu propiedad' } });
    ok(avG === 1 && avD === 1, 'El gerente de la plaza y el dueño reciben su aviso');
    const enG = await p.notificacion.findFirst({ where: { usuario_id: uRoberto, fecha: { gte: INICIO }, asunto: 'Nueva propiedad por asignar', mensaje: { contains: `${SUFIJO}` } } });
    ok(enG?.enlace === `/gerente/propiedades/${C}`, `El aviso del gerente lleva a la propiedad de su plaza (${enG?.enlace})`);
    const enC = await p.notificacion.findFirst({ where: { fecha: { gte: INICIO }, asunto: 'Propiedad en una ciudad sin plaza' } });
    ok(enC?.enlace === '/sin-plaza', `El aviso a Comercial lleva a «Sin plaza» (${enC?.enlace})`);
    const hC = await p.cambio_estatus.findFirst({ where: { propiedad_id: C, motivo: { contains: 'Gerencia Comercial la asignó' } } });
    ok(!!hC, 'Queda en el historial quién la asignó');
    r = await api(tCom, 'GET', '/comercial/sin-plaza'); ok(!r.json.solicitudes.some((s) => s.id === C) && r.json.solicitudes.some((s) => s.id === B), 'La asignada sale de la lista; la B sigue pendiente');

    // RECHAZAR B (sin nota)
    r = await api(tCom, 'POST', `/comercial/sin-plaza/${B}/rechazar`, {}); ok(r.s === 200, 'Rechazar sin nota también funciona');
    const avB = await p.notificacion.findFirst({ where: { usuario_id: uDueno, fecha: { gte: INICIO }, asunto: 'Tu propiedad no está disponible', mensaje: { contains: `SinPlaza B ${SUFIJO}` } } });
    ok(avB && !avB.mensaje.includes('Nota de SAGI'), 'Sin nota, el mensaje no trae «Nota de SAGI»');
  } catch (e) { console.error('✘ Error inesperado:', e); fallos++; }
  finally {
    for (const id of props) await p.propiedad.delete({ where: { id } }).catch((e) => console.error('No se pudo borrar la propiedad', id, e.message));
    await p.notificacion.deleteMany({ where: { fecha: { gte: INICIO }, asunto: { in: ['Recibimos tu propiedad', 'Propiedad en una ciudad sin plaza', 'Tu propiedad no está disponible', 'Ya atendemos tu propiedad', 'Nueva propiedad por asignar', 'Propiedad sin asesor por más de 24 horas'] } } });
    await p.$disconnect();
    console.log(fallos ? `\n${fallos} comprobación(es) fallaron.` : '\nTodas las comprobaciones pasaron.');
    process.exit(fallos ? 1 : 0);
  }
})();
