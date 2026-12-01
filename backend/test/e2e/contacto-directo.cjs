// Contacto directo Cliente → Asesor: el Gerente deja de ser un paso obligatorio y pasa a supervisar.
//   · la solicitud de contacto nace confirmada y le llega al asesor de inmediato (y al cliente: quién es su asesor);
//   · la Secretaria recibe «Cliente por agendar», agenda la visita del cliente (VISITA_CLIENTE), la confirma,
//     reprograma y cancela, con las mismas reglas que la valoración (sin traslapes), y los avisos van al CLIENTE;
//   · el Gerente ve todas las solicitudes de su plaza y puede reasignar al asesor (no con oferta ni con visita);
//   · una oferta le llega al asesor al instante, aunque el cliente nunca haya pedido contacto;
//   · a las 24 h sin visita se avisa una sola vez al Gerente.
// Usa datos propios (clientes y propiedades de prueba), firma tokens (no gasta el límite de login) y los borra.
const R = process.env.SAGI_BACKEND ?? require('path').resolve(__dirname, '../..');
require(`${R}/node_modules/dotenv`).config({ path: `${R}/.env` });
const { PrismaClient } = require(`${R}/node_modules/@prisma/client`);
const jwt = require(`${R}/node_modules/jsonwebtoken`);
const { execFileSync } = require('child_process');
const fs = require('fs/promises'), path = require('path');
const { ahoraLocal } = require(`${R}/dist/src/reglas`);
const BASE = process.env.BASE ?? 'http://localhost:3000/api';
const p = new PrismaClient();
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fallos++; };
const SUFIJO = Date.now();
const INICIO = new Date(Date.now() - 2000);
const token = (id) => jwt.sign({ sub: id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '10m' });
const api = async (t, metodo, ruta, cuerpo) => {
  const r = await fetch(BASE + ruta, { method: metodo, headers: { Authorization: `Bearer ${t}`, ...(cuerpo && !(cuerpo instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo instanceof FormData ? cuerpo : cuerpo ? JSON.stringify(cuerpo) : undefined });
  let json = null; try { json = await r.json(); } catch { /* sin cuerpo */ }
  return { s: r.status, json };
};
const tarea = (m) => JSON.parse(execFileSync('node', [`${R}/test/e2e/tareas.cjs`, m], { cwd: R, encoding: 'utf8' }).trim().split('\n').pop());
const manana = ahoraLocal(new Date(Date.now() + 864e5)).fecha;
const aviso = (usuario_id, asunto, extra = {}) => p.notificacion.findFirst({ where: { usuario_id, fecha: { gte: INICIO }, asunto, ...extra }, orderBy: { id: 'desc' } });
const cuantos = (usuario_id, asunto) => p.notificacion.count({ where: { usuario_id, fecha: { gte: INICIO }, asunto } });

(async () => {
  const props = [], clientes = [], usuarios = [];
  try {
    const u = async (c) => (await p.usuario.findUniqueOrThrow({ where: { correo: c } })).id;
    const uLaura = await u('asesor1@sagi.test'), uMiguel = await u('asesor2@sagi.test'), uSecretaria = await u('secretaria@sagi.test');
    const uRoberto = await u('gerente.culiacan@sagi.test'), uLucia = await u('gerente.mazatlan@sagi.test'), uDueno = await u('cliente@sagi.test');
    const tSec = token(uSecretaria), tRoberto = token(uRoberto), tLucia = token(uLucia), tLaura = token(uLaura), tMiguel = token(uMiguel), tComercial = token(await u('comercial@sagi.test'));
    const laura = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor1@sagi.test' } });
    const miguel = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor2@sagi.test' } });
    const daniela = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor3@sagi.test' } });
    const dueno = await p.cliente.findFirstOrThrow({ where: { correo: 'cliente@sagi.test' } });
    const pCul = await p.plaza.findUniqueOrThrow({ where: { ciudad: 'Culiacán' } });
    const rolCliente = await p.rol.findUniqueOrThrow({ where: { codigo: 'DUENO_CLIENTE' } });

    const nuevoCliente = async (nombre) => {
      const correo = `${nombre.toLowerCase()}-${SUFIJO}@sagi.test`;
      const us = await p.usuario.create({ data: { correo, hash_contrasena: '$argon2id$prueba', rol_id: rolCliente.id, cliente: { create: { nombre: `${nombre} Prueba`, telefono: '6671234567', correo } } }, include: { cliente: true } });
      usuarios.push(us.id); clientes.push(us.cliente.id);
      return { uid: us.id, cid: us.cliente.id, t: token(us.id), nombre: `${nombre} Prueba` };
    };
    const c1 = await nuevoCliente('Ana'), c2 = await nuevoCliente('Beto'), c3 = await nuevoCliente('Carla'), c4 = await nuevoCliente('Dino'), c5 = await nuevoCliente('Eva'), c6 = await nuevoCliente('Fer'), c7 = await nuevoCliente('Gus');
    const propiedad = async (nombre) => { const x = await p.propiedad.create({ data: { dueno_id: dueno.id, plaza_id: pCul.id, asesor_id: laura.id, direccion: `${nombre} ${SUFIJO}`, ciudad: 'Culiacán', tipo_inmueble: 'CASA', tipo_operacion: 'VENTA', estatus: 'PUBLICADA', precio: 1500000, fecha_publicacion: new Date() } }); props.push(x.id); return x; };
    const P = await propiedad('Contacto Directo'), P2 = await propiedad('Contacto Directo Dos');

    // ============ 1. La solicitud nace confirmada y le llega al asesor al instante ============
    let r = await api(c1.t, 'POST', '/solicitudes', { propiedadId: P.id, mensaje: 'Quiero verla el sábado' });
    ok(r.s === 201, `El cliente pide contacto (${r.s})`);
    const s1 = await p.solicitud_contacto.findUniqueOrThrow({ where: { cliente_id_propiedad_id: { cliente_id: c1.cid, propiedad_id: P.id } } });
    ok(s1.confirmada_por_gerente === true && s1.asesor_id === laura.id, 'La solicitud nace CONFIRMADA y con el asesor de la propiedad');
    r = await api(tLaura, 'GET', '/asesor/interesados');
    let ven = r.json.find((x) => x.id === s1.id);
    ok(!!ven && ven.cliente.nombre === c1.nombre && ven.mensaje === 'Quiero verla el sábado', 'El asesor la ve de inmediato, con el cliente y su mensaje (sin esperar al Gerente)');
    const aA = await aviso(uLaura, 'Un cliente quiere contactarte', { mensaje: { contains: c1.nombre } });
    ok(aA?.mensaje.includes('Quiero verla el sábado') && aA.enlace === '/interesados', 'El aviso al asesor trae el nombre del cliente y su mensaje, y lleva a Interesados');
    const aC = await aviso(c1.uid, 'Tu asesor es Laura Pérez');
    ok(aC?.mensaje.includes(laura.telefono) && aC.enlace === '/actividad', 'El cliente recibe «Tu asesor es Laura Pérez» con su teléfono');
    const aS = await aviso(uSecretaria, 'Cliente por agendar', { mensaje: { contains: c1.nombre } });
    ok(aS?.mensaje.includes('Laura Pérez') && aS.enlace === `/agenda?asesor=${laura.id}`, 'La Secretaria recibe «Cliente por agendar» con el asesor, y lleva a la Agenda con ese asesor ya elegido');
    ok(/quiere comprar la propiedad en/.test(aS.mensaje) && !/rentar/.test(aS.mensaje), 'El aviso de una propiedad en venta dice «comprar»');
    r = await api(c1.t, 'GET', '/solicitudes/mias');
    const mia = r.json.find((x) => x.propiedad.id === P.id);
    ok(mia.estado === 'ASESOR_ASIGNADO' && mia.asesor.telefono === laura.telefono && mia.visita === null, 'El cliente ve a su asesor y su teléfono desde el primer momento (sin «en revisión»)');
    r = await api(c1.t, 'POST', '/solicitudes', { propiedadId: P.id }); ok(r.s === 409, `Una segunda solicitud por la misma propiedad se rechaza (${r.s})`);
    r = await api(tRoberto, 'GET', '/gerente/solicitudes');
    const g1 = r.json.solicitudes.find((x) => x.id === s1.id);
    ok(!!g1 && g1.semaforo === 'VERDE' && g1.puedeReasignar === true && g1.visita === null, 'El Gerente la ve (supervisa) con su semáforo y puede reasignarla');

    // ============ 2. La Secretaria agenda la visita del cliente ============
    r = await api(tSec, 'GET', `/agenda/clientes-por-agendar?asesorId=${laura.id}`);
    ok(r.s === 200 && r.json.some((x) => x.id === s1.id && x.cliente.nombre === c1.nombre), 'La Secretaria ve al cliente en «Clientes por agendar» de Laura');
    r = await api(tSec, 'GET', `/agenda/clientes-por-agendar?asesorId=${miguel.id}`);
    ok(!r.json.some((x) => x.id === s1.id), 'No aparece en la lista de otro asesor');
    for (const [n, t] of [['un asesor', tLaura], ['un gerente', tRoberto], ['un cliente', c1.t]]) {
      const a = await api(t, 'GET', `/agenda/clientes-por-agendar?asesorId=${laura.id}`), b = await api(t, 'POST', '/visitas/cliente', { solicitudId: s1.id, fecha: manana, hora: '10:00' });
      ok(a.s === 403 && b.s === 403, `${n} NO puede ver ni agendar clientes (403)`);
    }
    r = await api(tSec, 'POST', '/visitas/cliente', { solicitudId: s1.id, fecha: manana, hora: '07:00' }); ok(r.s === 400, `Fuera del horario (7:00) se rechaza (${r.s})`);
    r = await api(tSec, 'POST', '/visitas/cliente', { solicitudId: s1.id, fecha: manana, hora: '10:15' }); ok(r.s === 400, `Una hora que no es de media en media se rechaza (${r.s})`);
    r = await api(tSec, 'POST', '/visitas/cliente', { solicitudId: s1.id, fecha: '2020-01-01', hora: '10:00' }); ok(r.s === 400, `Una fecha pasada se rechaza (${r.s})`);
    r = await api(tSec, 'POST', '/visitas/cliente', { solicitudId: 99999999, fecha: manana, hora: '10:00' }); ok(r.s === 404, `Una solicitud que no existe: 404 (${r.s})`);
    r = await api(tSec, 'POST', '/visitas/cliente', { solicitudId: s1.id, fecha: manana, hora: '10:00' });
    ok(r.s === 201, `La Secretaria agenda la visita del cliente (${r.s})`);
    const v1 = r.json.id;
    const visita = await p.visita.findUniqueOrThrow({ where: { id: v1 } });
    ok(visita.motivo === 'VISITA_CLIENTE' && visita.cliente_id === c1.cid && visita.asesor_id === laura.id && visita.propiedad_id === P.id, 'Queda como VISITA_CLIENTE, con el cliente y con el asesor');
    r = await api(tSec, 'GET', `/agenda/clientes-por-agendar?asesorId=${laura.id}`);
    ok(!r.json.some((x) => x.id === s1.id), 'Con visita activa, sale de «Clientes por agendar»');
    r = await api(tSec, 'POST', '/visitas/cliente', { solicitudId: s1.id, fecha: manana, hora: '11:00' }); ok(r.s === 409 && /Reprogramar/.test(r.json.message), `Una segunda visita activa se rechaza (${r.s})`);
    const avC = await aviso(c1.uid, 'Visita agendada'), avA = await aviso(uLaura, 'Visita agendada', { mensaje: { contains: c1.nombre } });
    ok(avC?.enlace === '/actividad' && /con Laura Pérez/.test(avC.mensaje) && avA?.enlace === '/casos', 'El aviso de la visita le llega al CLIENTE (a Mi actividad) y al asesor (a Mis casos)');
    ok((await cuantos(uDueno, 'Visita agendada')) === 0, 'El dueño de la propiedad NO recibe el aviso de la visita de un cliente');
    r = await api(tSec, 'GET', `/agenda/visitas?asesorId=${laura.id}&fecha=${manana}`);
    const fv = r.json.find((x) => x.id === v1);
    ok(fv?.motivo === 'VISITA_CLIENTE' && fv.contacto.rol === 'cliente' && fv.contacto.nombre === c1.nombre, 'En la Agenda del día se ve como visita de cliente, y se confirma con el cliente (no con el dueño)');
    r = await api(c1.t, 'GET', '/solicitudes/mias');
    ok(r.json.find((x) => x.propiedad.id === P.id).visita?.hora === '10:00', 'El cliente ve su visita en Mi actividad');
    r = await api(tLaura, 'GET', '/asesor/visitas'); ok(r.json.some((x) => x.id === v1 && x.motivo === 'VISITA_CLIENTE' && x.contacto.rol === 'cliente'), 'El asesor la ve en «Próximas visitas», con los datos del cliente');
    r = await api(tLaura, 'GET', '/asesor/interesados'); ok(r.json.find((x) => x.id === s1.id).visita?.hora === '10:00', 'El asesor ve la visita en Interesados');

    // Traslapes: el calendario del asesor es uno solo (valoración y visitas de cliente)
    await api(c2.t, 'POST', '/solicitudes', { propiedadId: P.id });
    const s2 = await p.solicitud_contacto.findUniqueOrThrow({ where: { cliente_id_propiedad_id: { cliente_id: c2.cid, propiedad_id: P.id } } });
    r = await api(tSec, 'POST', '/visitas/cliente', { solicitudId: s2.id, fecha: manana, hora: '10:00' });
    ok(r.s === 409 && /Laura/.test(r.json.message) && /otro horario/i.test(r.json.message), `No se empalma con otra visita del mismo asesor: lo explica (${r.s})`);
    const val = await p.visita.create({ data: { propiedad_id: P2.id, asesor_id: laura.id, fecha: new Date(`${manana}T00:00:00.000Z`), hora: new Date('1970-01-01T12:00:00.000Z'), motivo: 'VALORACION', estatus: 'PROGRAMADA' } });
    r = await api(tSec, 'POST', '/visitas/cliente', { solicitudId: s2.id, fecha: manana, hora: '12:00' });
    ok(r.s === 409, `Tampoco se empalma con una visita de valoración (${r.s})`);
    await p.visita.delete({ where: { id: val.id } });

    // Confirmar, reprogramar y cancelar: los avisos van al cliente
    r = await api(tSec, 'PATCH', `/visitas/${v1}/confirmar`); ok(r.s === 200, `La Secretaria confirma con el cliente (${r.s})`);
    ok(!!(await aviso(c1.uid, 'Visita confirmada')), 'El cliente recibe «Visita confirmada»');
    r = await api(tSec, 'PATCH', `/visitas/${v1}/reprogramar`, { fecha: manana, hora: '10:00' }); ok(r.s === 200, `Reprogramar a la misma hora de su propia visita se permite (${r.s})`);
    r = await api(tSec, 'PATCH', `/visitas/${v1}/reprogramar`, { fecha: manana, hora: '16:30' }); ok(r.s === 200, `La Secretaria reprograma (${r.s})`);
    ok(!!(await aviso(c1.uid, 'Cambió tu visita')) && (await cuantos(uDueno, 'Cambió tu visita')) === 0, 'El cliente (no el dueño) recibe «Cambió tu visita»');
    r = await api(tSec, 'PATCH', `/visitas/${v1}/cancelar`); ok(r.s === 200, `La Secretaria cancela (${r.s})`);
    ok(!!(await aviso(c1.uid, 'Visita cancelada')), 'El cliente recibe «Visita cancelada»');
    r = await api(tSec, 'GET', `/agenda/clientes-por-agendar?asesorId=${laura.id}`);
    ok(r.json.some((x) => x.id === s1.id), 'Cancelada la visita, el cliente vuelve a «Clientes por agendar»');

    // Recordatorio de un día antes: al cliente
    const luego = ahoraLocal(new Date(Date.now() + 2 * 36e5));
    const vr = await p.visita.create({ data: { propiedad_id: P.id, asesor_id: laura.id, cliente_id: c3.cid, fecha: new Date(`${luego.fecha}T00:00:00.000Z`), hora: new Date(`1970-01-01T${luego.hora}:00.000Z`), motivo: 'VISITA_CLIENTE', estatus: 'PROGRAMADA' } });
    const t1 = tarea('visitas');
    ok(t1[0] >= 1 && t1[1] === 0 && !!(await aviso(c3.uid, 'Recordatorio de visita')) && (await cuantos(uDueno, 'Recordatorio de visita')) === 0, `El recordatorio le llega al CLIENTE (no al dueño) y no se repite (${t1.join(',')})`);
    await p.visita.delete({ where: { id: vr.id } });

    // ============ 3. El Gerente supervisa y reasigna ============
    r = await api(tRoberto, 'POST', `/gerente/solicitudes/${s2.id}/reasignar`, { asesorId: miguel.id });
    ok(r.s === 200, `El Gerente reasigna al cliente a otro asesor de su plaza (${r.s})`);
    ok((await p.solicitud_contacto.findUniqueOrThrow({ where: { id: s2.id } })).asesor_id === miguel.id, 'La solicitud pasó a Miguel');
    ok(!!(await aviso(uMiguel, 'Te asignaron un cliente')) && !!(await aviso(uLaura, 'Reasignaron a un cliente')), 'Avisa al asesor nuevo y al anterior');
    const avR = await aviso(c2.uid, 'Cambió tu asesor');
    ok(avR?.mensaje.includes('Miguel Ángel Soto') && avR.mensaje.includes(miguel.telefono) && avR.enlace === '/actividad', 'Avisa al cliente: su nuevo asesor y su teléfono');
    r = await api(tMiguel, 'GET', '/asesor/interesados'); ok(r.json.some((x) => x.id === s2.id), 'Miguel ya la ve en Interesados');
    r = await api(tLaura, 'GET', '/asesor/interesados'); ok(!r.json.some((x) => x.id === s2.id), 'Laura ya no la ve');
    r = await api(tRoberto, 'POST', `/gerente/solicitudes/${s2.id}/reasignar`, { asesorId: miguel.id }); ok(r.s === 409, `Reasignar al mismo asesor se rechaza (${r.s})`);
    r = await api(tRoberto, 'POST', `/gerente/solicitudes/${s2.id}/reasignar`, { asesorId: daniela.id }); ok(r.s === 400 && /tu plaza/.test(r.json.message), `Un asesor de otra plaza se rechaza (${r.s})`);
    r = await api(tLucia, 'POST', `/gerente/solicitudes/${s2.id}/reasignar`, { asesorId: daniela.id }); ok(r.s === 404, `El gerente de otra plaza no la toca (${r.s})`);
    r = await api(tLucia, 'GET', '/gerente/solicitudes'); ok(!r.json.solicitudes.some((x) => x.id === s2.id), 'El gerente de otra plaza ni siquiera la ve');
    r = await api(tLaura, 'POST', `/gerente/solicitudes/${s2.id}/reasignar`, { asesorId: laura.id }); ok(r.s === 403, `Un asesor no reasigna (${r.s})`);
    // con visita agendada: no se reasigna a ciegas
    r = await api(tSec, 'POST', '/visitas/cliente', { solicitudId: s2.id, fecha: manana, hora: '09:00' }); ok(r.s === 201, 'Se agenda la visita del cliente reasignado (con Miguel)');
    const v2 = r.json.id;
    r = await api(tRoberto, 'POST', `/gerente/solicitudes/${s2.id}/reasignar`, { asesorId: laura.id });
    ok(r.s === 409 && /visita agendada/.test(r.json.message), `Con una visita agendada no se reasigna: avisa que primero se cancele o reprograme (${r.s})`);
    r = await api(tRoberto, 'GET', '/gerente/solicitudes');
    const g2 = r.json.solicitudes.find((x) => x.id === s2.id);
    ok(g2.visita?.hora === '09:00' && g2.puedeReasignar === false && g2.semaforo === null && /visita/.test(g2.noReasignable), 'El Gerente ve la visita y el motivo por el que no se puede reasignar');
    await api(tSec, 'PATCH', `/visitas/${v2}/cancelar`);
    // con oferta activa
    await api(c3.t, 'POST', '/solicitudes', { propiedadId: P.id });
    const s3 = await p.solicitud_contacto.findUniqueOrThrow({ where: { cliente_id_propiedad_id: { cliente_id: c3.cid, propiedad_id: P.id } } });
    await p.oferta.create({ data: { propiedad_id: P.id, cliente_id: c3.cid, tipo: 'VENTA', monto: 1400000 } });
    r = await api(tRoberto, 'POST', `/gerente/solicitudes/${s3.id}/reasignar`, { asesorId: miguel.id });
    ok(r.s === 400 && /oferta/.test(r.json.message), `Con una oferta activa no se reasigna (${r.s})`);
    // cerrada
    await p.solicitud_contacto.update({ where: { id: s3.id }, data: { estatus: 'CERRADA' } });
    r = await api(tRoberto, 'POST', `/gerente/solicitudes/${s3.id}/reasignar`, { asesorId: miguel.id }); ok(r.s === 409, `Una solicitud cerrada no se reasigna (${r.s})`);
    // el paso de «confirmar» ya no existe
    r = await api(tRoberto, 'POST', `/gerente/solicitudes/${s1.id}/confirmar`, {}); ok(r.s === 404, `Ya no existe el paso de «confirmar» (${r.s})`);

    // ============ 3. Renta: el aviso dice «rentar» con el monto, y la lista trae a los clientes de TODOS los asesores ============
    const PR = await p.propiedad.create({ data: { dueno_id: dueno.id, plaza_id: pCul.id, asesor_id: miguel.id, direccion: `Contacto Renta ${SUFIJO}`, colonia: 'Centro', ciudad: 'Culiacán', tipo_inmueble: 'CASA', tipo_operacion: 'RENTA', monto_renta: 12000, estatus: 'PUBLICADA', fecha_publicacion: new Date() } });
    props.push(PR.id);
    r = await api(c6.t, 'POST', '/solicitudes', { propiedadId: PR.id }); ok(r.s === 201, `Un cliente pide contacto por una casa en renta (${r.s})`);
    const s6 = await p.solicitud_contacto.findUniqueOrThrow({ where: { cliente_id_propiedad_id: { cliente_id: c6.cid, propiedad_id: PR.id } } });
    const aR = await aviso(uSecretaria, 'Cliente por agendar', { mensaje: { contains: c6.nombre } });
    ok(/quiere rentar la propiedad en Centro, Culiacán/.test(aR?.mensaje) && /renta publicada de .*12,000 al mes/.test(aR.mensaje) && /con Miguel/.test(aR.mensaje), `El aviso de la renta dice «rentar», el monto y el asesor (${aR?.mensaje})`);
    ok(aR.enlace === `/agenda?asesor=${miguel.id}`, `El aviso lleva a la Agenda con el asesor de ESE cliente (${aR?.enlace})`);
    const fr = new FormData(); fr.append('propiedadId', String(PR.id)); fr.append('monto', '11000');
    for (const t of ['IDENTIFICACION', 'COMPROBANTE_INGRESOS', 'REFERENCIA']) fr.append(t, new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')], { type: 'application/pdf' }), `${t}.pdf`);
    r = await api(c7.t, 'POST', '/ofertas', fr); ok(r.s === 201, `Un cliente presenta una solicitud de renta (${r.s})`);
    const aR2 = await aviso(uSecretaria, 'Cliente por agendar', { mensaje: { contains: c7.nombre } });
    ok(/quiere rentar/.test(aR2?.mensaje) && /solicitud de renta de .*11,000/.test(aR2.mensaje), `Con solicitud de renta, el aviso trae el monto ofrecido (${aR2?.mensaje})`);
    r = await api(tSec, 'GET', '/agenda/clientes-por-agendar');
    const rs = r.json;
    const e1 = rs.find((x) => x.id === s1.id), e6 = rs.find((x) => x.id === s6.id);
    ok(r.s === 200 && !!e1 && !!e6, 'Sin elegir asesor, la lista trae a los clientes de todos los asesores');
    ok(e1.asesor.nombre === 'Laura Pérez' && e1.propiedad.tipo_operacion === 'VENTA' && e6.asesor.id === miguel.id && e6.propiedad.tipo_operacion === 'RENTA' && e6.propiedad.monto_renta === 12000, 'Cada tarjeta trae el asesor de la solicitud y si es compra o renta, con el monto');
    r = await api(tSec, 'GET', `/agenda/clientes-por-agendar?asesorId=${miguel.id}`); ok(r.json.some((x) => x.id === s6.id) && !r.json.some((x) => x.id === s1.id), 'Con asesor elegido, la lista sigue filtrando');
    r = await api(tSec, 'POST', '/visitas/cliente', { solicitudId: s6.id, fecha: manana, hora: '09:00' });
    const vRenta = r.s === 201 ? await p.visita.findUniqueOrThrow({ where: { id: r.json.id } }) : null;
    ok(r.s === 201 && vRenta.asesor_id === miguel.id, `Al agendar se usa el asesor de esa solicitud, sin elegirlo antes (${r.s})`);
    for (const [n, t] of [['un asesor', tLaura], ['un gerente', tRoberto], ['un cliente', c6.t]]) { r = await api(t, 'GET', '/agenda/clientes-por-agendar'); ok(r.s === 403, `${n} NO puede ver la lista de todos (403)`); }

    // ============ 4. Una oferta le llega al asesor al instante, aunque nunca haya pedido contacto ============
    const fd = new FormData(); fd.append('propiedadId', String(P2.id)); fd.append('monto', '1300000');
    r = await api(c4.t, 'POST', '/ofertas', fd); ok(r.s === 201, `Un cliente que nunca pidió contacto presenta una oferta (${r.s})`);
    const s4 = await p.solicitud_contacto.findUnique({ where: { cliente_id_propiedad_id: { cliente_id: c4.cid, propiedad_id: P2.id } } });
    ok(s4?.confirmada_por_gerente === true && s4.asesor_id === laura.id, 'Se crea su solicitud ya confirmada, con el asesor de la propiedad');
    r = await api(tLaura, 'GET', '/asesor/ofertas');
    ok(r.json.some((g) => g.propiedad.id === P2.id && g.ofertas.some((o) => o.cliente.nombre === c4.nombre)), 'El asesor ve la oferta al instante (sin esperar al Gerente)');
    ok(!!(await aviso(uLaura, 'Nueva oferta', { mensaje: { contains: c4.nombre } })), 'El asesor recibe «Nueva oferta» de inmediato');
    const avO = await aviso(c4.uid, 'Recibimos tu oferta');
    ok(avO?.mensaje.includes('Laura Pérez') && avO.mensaje.includes(laura.telefono) && !/confirm|asign/i.test(avO.mensaje.replace('Laura Pérez', '')), 'El cliente ve quién es su asesor y su teléfono; ya no dice «esperando confirmación»');
    ok(!!(await aviso(uSecretaria, 'Cliente por agendar', { mensaje: { contains: c4.nombre } })), 'La Secretaria también recibe «Cliente por agendar»');
    ok((await cuantos(uRoberto, 'Nueva oferta por asignar')) === 0, 'El Gerente ya no recibe «Nueva oferta por asignar»');
    r = await api(tRoberto, 'GET', '/gerente/solicitudes');
    ok(r.json.solicitudes.find((x) => x.id === s4.id)?.tieneOferta === true, 'El Gerente la ve marcada con oferta activa');

    // ============ 5. A las 24 h sin visita se avisa una sola vez al Gerente ============
    await api(c5.t, 'POST', '/solicitudes', { propiedadId: P2.id });
    const s5 = await p.solicitud_contacto.findUniqueOrThrow({ where: { cliente_id_propiedad_id: { cliente_id: c5.cid, propiedad_id: P2.id } } });
    const hace = (h) => new Date(Date.now() - h * 36e5);
    const base = (await api(tComercial, 'GET', '/reportes/resumen')).json.alertas.solicitudesSinVisita;
    await p.solicitud_contacto.update({ where: { id: s5.id }, data: { fecha: hace(30) } });   // espera 30 h, sin visita
    await p.solicitud_contacto.update({ where: { id: s1.id }, data: { fecha: hace(30), estatus: 'ATENDIDA' } }); // atendida: no escala
    await p.solicitud_contacto.update({ where: { id: s4.id }, data: { fecha: hace(10) } });   // joven: no escala
    const rep = (await api(tComercial, 'GET', '/reportes/resumen')).json.alertas.solicitudesSinVisita;
    ok(rep === base + 1, `Reportes: «Clientes sin visita agendada (24+ h)» cuenta la que espera (${base} → ${rep})`);
    const antes = await cuantos(uRoberto, 'Cliente sin visita agendada por más de 24 horas');
    const e = tarea('solicitudes');
    ok(e[0] >= 1 && e[1] === 0 && e[2] === 0, `La tarea avisa una sola vez (${e.join(',')})`);
    const avE = await p.notificacion.findMany({ where: { usuario_id: uRoberto, fecha: { gte: INICIO }, asunto: 'Cliente sin visita agendada por más de 24 horas' } });
    ok(avE.length === antes + 1 && avE.some((x) => x.mensaje.includes(c5.nombre) && x.enlace === '/solicitudes'), 'El Gerente recibe el aviso de ESE cliente, con enlace a Solicitudes');
    ok(!avE.some((x) => x.mensaje.includes(c1.nombre)) && !avE.some((x) => x.mensaje.includes(c4.nombre)), 'No escala a la atendida ni a la que lleva menos de 24 h');
    ok((await p.solicitud_contacto.findUniqueOrThrow({ where: { id: s5.id } })).escalada_en !== null, 'Queda registrada la fecha del aviso (escalada_en)');
    ok((await cuantos(uLucia, 'Cliente sin visita agendada por más de 24 horas')) === 0, 'El gerente de otra plaza no recibe nada');
    // con visita agendada, ya no escala ni cuenta en el reporte
    await p.solicitud_contacto.update({ where: { id: s5.id }, data: { escalada_en: null } });
    r = await api(tSec, 'POST', '/visitas/cliente', { solicitudId: s5.id, fecha: manana, hora: '13:00' }); ok(r.s === 201, 'Se agenda la visita del cliente que esperaba');
    const e2 = tarea('solicitudes');
    ok(e2[0] === 0 || !(await p.notificacion.count({ where: { usuario_id: uRoberto, fecha: { gte: INICIO }, asunto: 'Cliente sin visita agendada por más de 24 horas', mensaje: { contains: c5.nombre }, id: { gt: avE[0].id } } })), 'Con visita agendada ya no se escala');
    const rep2 = (await api(tComercial, 'GET', '/reportes/resumen')).json.alertas.solicitudesSinVisita;
    ok(rep2 === base, `Y deja de contar en Reportes (${rep} → ${rep2})`);

    // ============ 6. Todos los avisos de este flujo llevan enlace y su destinatario puede abrirlo ============
    try {
      const out = execFileSync('node', [`${R}/test/e2e/avisos-enlaces.cjs`], { cwd: R, env: { ...process.env, MINUTOS: '3' }, encoding: 'utf8' });
      ok(/Todas las comprobaciones pasaron/.test(out), `Escáner de avisos: todos los avisos de este flujo llevan enlace y su destinatario puede abrirlo (${(out.match(/Avisos revisados[^\n]*/) ?? [''])[0]})`);
    } catch (e) { ok(false, `Escáner de avisos: ${String(e.stdout ?? e.message).split('\n').filter((l) => /✘/.test(l)).join(' | ')}`); }
  } catch (e) { console.error('✘ Error inesperado:', e); fallos++; }
  finally {
    await p.visita.deleteMany({ where: { OR: [{ cliente_id: { in: clientes } }, { propiedad_id: { in: props } }] } });
    const docs = await p.documento.findMany({ where: { oferta: { cliente_id: { in: clientes } } }, select: { archivo_url: true } });
    await p.documento.deleteMany({ where: { oferta: { cliente_id: { in: clientes } } } });
    for (const d of docs) await fs.unlink(path.join(R, 'uploads', 'documentos', d.archivo_url)).catch(() => {});
    await p.oferta.deleteMany({ where: { cliente_id: { in: clientes } } });
    await p.solicitud_contacto.deleteMany({ where: { OR: [{ cliente_id: { in: clientes } }, { propiedad_id: { in: props } }] } });
    for (const id of props) await p.propiedad.delete({ where: { id } }).catch((e) => console.error('No se pudo borrar la propiedad', id, e.message));
    await p.notificacion.deleteMany({ where: { fecha: { gte: INICIO }, OR: [{ usuario_id: { in: usuarios } }, { asunto: { in: ['Un cliente quiere contactarte', 'Cliente por agendar', 'Visita agendada', 'Visita confirmada', 'Cambió tu visita', 'Visita cancelada', 'Recordatorio de visita', 'Te asignaron un cliente', 'Reasignaron a un cliente', 'Cliente sin visita agendada por más de 24 horas', 'Nueva oferta', 'Recibimos tu oferta'] } }] } });
    await p.cliente.deleteMany({ where: { id: { in: clientes } } });
    await p.usuario.deleteMany({ where: { id: { in: usuarios } } });
    await p.$disconnect();
    console.log(fallos ? `\n${fallos} comprobación(es) fallaron.` : '\nTodas las comprobaciones pasaron.');
    process.exit(fallos ? 1 : 0);
  }
})();
