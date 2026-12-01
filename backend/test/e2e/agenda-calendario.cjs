// Agenda con calendario mensual: el endpoint de visitas por rango de fechas (GET /agenda/visitas-rango) y las listas
// «por agendar» sin elegir asesor.
//   · trae las visitas del rango, de un asesor o de todos, con la fecha, el asesor, el tipo (valoración o visita de
//     cliente) y a quién se llama; las canceladas no salen;
//   · valida el rango (fechas válidas, final no anterior a la inicial, máximo 62 días);
//   · solo la Secretaria (agenda.gestionar) puede pedirlo;
//   · «por agendar» (valoraciones) sin asesor trae las propiedades de todos, cada una con su asesor.
// Usa datos propios (propiedades y un cliente de prueba), firma tokens (no gasta el límite de login) y los borra.
const R = process.env.SAGI_BACKEND ?? require('path').resolve(__dirname, '../..');
require(`${R}/node_modules/dotenv`).config({ path: `${R}/.env` });
const { PrismaClient } = require(`${R}/node_modules/@prisma/client`);
const jwt = require(`${R}/node_modules/jsonwebtoken`);
const { ahoraLocal } = require(`${R}/dist/src/reglas`);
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
const dia = (n) => ahoraLocal(new Date(Date.now() + n * 864e5)).fecha;

(async () => {
  const props = [], usuarios = [], clientes = [];
  try {
    const u = async (c) => (await p.usuario.findUniqueOrThrow({ where: { correo: c } })).id;
    const uSec = await u('secretaria@sagi.test');
    const tSec = token(uSec), tLaura = token(await u('asesor1@sagi.test')), tRoberto = token(await u('gerente.culiacan@sagi.test')), tDueno = token(await u('cliente@sagi.test'));
    const laura = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor1@sagi.test' } });
    const miguel = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor2@sagi.test' } });
    const dueno = await p.cliente.findFirstOrThrow({ where: { correo: 'cliente@sagi.test' } });
    const pCul = await p.plaza.findUniqueOrThrow({ where: { ciudad: 'Culiacán' } });
    const rolCliente = await p.rol.findUniqueOrThrow({ where: { codigo: 'DUENO_CLIENTE' } });
    const propiedad = async (nombre, asesor, estatus) => {
      const x = await p.propiedad.create({ data: { dueno_id: dueno.id, plaza_id: pCul.id, asesor_id: asesor.id, direccion: `${nombre} ${SUFIJO}`, ciudad: 'Culiacán', tipo_inmueble: 'CASA', tipo_operacion: 'RENTA', monto_renta: 9000, estatus, ...(estatus === 'PUBLICADA' ? { fecha_publicacion: new Date() } : {}) } });
      props.push(x.id); return x;
    };
    const V1 = await propiedad('Calendario Uno', laura, 'ASIGNADA'), V2 = await propiedad('Calendario Dos', miguel, 'ASIGNADA');
    const V3 = await propiedad('Calendario Tres', miguel, 'ASIGNADA'), PC = await propiedad('Calendario Cliente', laura, 'PUBLICADA');
    const correo = `cal-${SUFIJO}@sagi.test`;
    const us = await p.usuario.create({ data: { correo, hash_contrasena: '$argon2id$prueba', rol_id: rolCliente.id, cliente: { create: { nombre: 'Cal Prueba', telefono: '6671234567', correo } } }, include: { cliente: true } });
    usuarios.push(us.id); clientes.push(us.cliente.id);
    const tCli = token(us.id);

    const d1 = dia(1), d2 = dia(2), d3 = dia(3);
    let r = await api(tSec, 'POST', '/visitas', { propiedadId: V1.id, fecha: d1, hora: '10:00' }); ok(r.s === 201, `Valoración de Laura el ${d1} (${r.s})`);
    r = await api(tSec, 'POST', '/visitas', { propiedadId: V2.id, fecha: d1, hora: '10:00' }); ok(r.s === 201, 'Valoración de Miguel a la misma hora (otro asesor: sí se puede)');
    const vMiguel = r.json.id;
    r = await api(tCli, 'POST', '/solicitudes', { propiedadId: PC.id });
    const sol = await p.solicitud_contacto.findUniqueOrThrow({ where: { cliente_id_propiedad_id: { cliente_id: us.cliente.id, propiedad_id: PC.id } } });
    r = await api(tSec, 'POST', '/visitas/cliente', { solicitudId: sol.id, fecha: d2, hora: '12:00' }); ok(r.s === 201, `Visita de cliente con Laura el ${d2} (${r.s})`);

    // Rango de todos los asesores
    r = await api(tSec, 'GET', `/agenda/visitas-rango?desde=${d1}&hasta=${d3}`);
    const mias = (r.json ?? []).filter((v) => [V1.id, V2.id, PC.id].includes(v.propiedad.id));
    ok(r.s === 200 && mias.length === 3, `El rango de todos trae las 3 visitas (${r.s}, ${mias.length})`);
    const vl = mias.find((v) => v.propiedad.id === V1.id), vm = mias.find((v) => v.propiedad.id === V2.id), vc = mias.find((v) => v.propiedad.id === PC.id);
    ok(vl.fecha === d1 && vl.hora === '10:00' && vl.motivo === 'VALORACION' && vl.asesor.id === laura.id && vl.asesor.nombre === 'Laura Pérez' && vl.contacto.rol === 'dueno', 'Cada visita trae su fecha, hora, tipo, asesor y a quién se llama (valoración → dueño)');
    ok(vm.asesor.id === miguel.id && vc.motivo === 'VISITA_CLIENTE' && vc.fecha === d2 && vc.contacto.rol === 'cliente' && vc.contacto.nombre === 'Cal Prueba', 'La visita de cliente se distingue de la valoración y llama al cliente');
    const orden = (r.json ?? []).map((v) => `${v.fecha} ${v.hora}`);
    ok(orden.every((x, i) => i === 0 || orden[i - 1] <= x), 'Vienen ordenadas por fecha y hora');

    // Por asesor
    r = await api(tSec, 'GET', `/agenda/visitas-rango?desde=${d1}&hasta=${d3}&asesorId=${laura.id}`);
    const l = (r.json ?? []).filter((v) => [V1.id, V2.id, PC.id].includes(v.propiedad.id));
    ok(l.length === 2 && l.every((v) => v.asesor.id === laura.id), 'Con asesor elegido solo salen las suyas');
    r = await api(tSec, 'GET', `/agenda/visitas-rango?desde=${d1}&hasta=${d1}`);
    ok((r.json ?? []).filter((v) => [V1.id, V2.id, PC.id].includes(v.propiedad.id)).length === 2, 'Un solo día (desde = hasta) trae las de ese día');
    r = await api(tSec, 'GET', `/agenda/visitas?asesorId=${laura.id}&fecha=${d1}`);
    ok(r.s === 200 && r.json.some((v) => v.propiedad.id === V1.id), 'La consulta de un día sigue funcionando');

    // Las canceladas no salen
    r = await api(tSec, 'PATCH', `/visitas/${vMiguel}/cancelar`); ok(r.s === 200, `Se cancela la de Miguel (${r.s})`);
    r = await api(tSec, 'GET', `/agenda/visitas-rango?desde=${d1}&hasta=${d3}`);
    ok(!(r.json ?? []).some((v) => v.id === vMiguel), 'La cancelada ya no aparece en el calendario');

    // Validación del rango
    for (const [n, q] of [['sin fechas', ''], ['fecha mal escrita', 'desde=ayer&hasta=hoy'], ['final anterior a la inicial', `desde=${d3}&hasta=${d1}`], ['más de 62 días', `desde=${d1}&hasta=${dia(90)}`], ['asesor inválido', `desde=${d1}&hasta=${d2}&asesorId=abc`]]) {
      r = await api(tSec, 'GET', `/agenda/visitas-rango?${q}`); ok(r.s === 400, `Rango inválido (${n}): 400 (${r.s})`);
    }
    r = await api(tSec, 'GET', `/agenda/visitas-rango?desde=${d1}&hasta=${dia(63)}`); ok(r.s === 200, `62 días exactos sí se permiten (${r.s})`);
    r = await api(tSec, 'GET', `/agenda/visitas-rango?desde=${d1}&hasta=${dia(64)}`); ok(r.s === 400, `63 días ya no (${r.s})`);

    // Permisos
    for (const [n, t] of [['un asesor', tLaura], ['un gerente', tRoberto], ['un dueño/cliente', tDueno]]) {
      r = await api(t, 'GET', `/agenda/visitas-rango?desde=${d1}&hasta=${d2}`); ok(r.s === 403, `${n} NO puede pedir el calendario (403)`);
    }
    r = await fetch(`${BASE}/agenda/visitas-rango?desde=${d1}&hasta=${d2}`); ok(r.status === 401, 'Sin sesión: 401');

    // Valoraciones por agendar sin elegir asesor
    r = await api(tSec, 'GET', '/agenda/por-agendar');
    const pa = r.json ?? [];
    const a3 = pa.find((x) => x.id === V3.id);
    ok(r.s === 200 && !!a3 && a3.asesor.id === miguel.id && a3.asesor.nombre === miguel.nombre, 'Sin elegir asesor, «por agendar» trae las propiedades de todos, con su asesor');
    ok(!pa.some((x) => x.id === V1.id), 'Una propiedad que ya tiene valoración agendada no aparece');
    r = await api(tSec, 'GET', `/agenda/por-agendar?asesorId=${miguel.id}`); ok((r.json ?? []).some((x) => x.id === V3.id), 'Con asesor elegido sigue filtrando');
    r = await api(tSec, 'GET', `/agenda/por-agendar?asesorId=${laura.id}`); ok(!(r.json ?? []).some((x) => x.id === V3.id), 'Y no mezcla las de otro asesor');
  } catch (e) { console.error('✘ Error inesperado:', e); fallos++; }
  finally {
    await p.visita.deleteMany({ where: { propiedad_id: { in: props } } });
    await p.solicitud_contacto.deleteMany({ where: { OR: [{ cliente_id: { in: clientes } }, { propiedad_id: { in: props } }] } });
    for (const id of props) await p.propiedad.delete({ where: { id } }).catch((e) => console.error('No se pudo borrar la propiedad', id, e.message));
    await p.notificacion.deleteMany({ where: { fecha: { gte: INICIO }, OR: [{ usuario_id: { in: usuarios } }, { asunto: { in: ['Visita agendada', 'Visita cancelada', 'Cliente por agendar', 'Un cliente quiere contactarte'] } }] } });
    await p.cliente.deleteMany({ where: { id: { in: clientes } } });
    await p.usuario.deleteMany({ where: { id: { in: usuarios } } });
    await p.$disconnect();
    console.log(fallos ? `\n${fallos} comprobación(es) fallaron.` : '\nTodas las comprobaciones pasaron.');
    process.exit(fallos ? 1 : 0);
  }
})();
