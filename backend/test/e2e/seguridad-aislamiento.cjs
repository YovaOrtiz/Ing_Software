// Pruebas de aislamiento entre usuarios del MISMO rol (IDOR): nadie debe tocar datos ajenos.
const R = process.env.SAGI_BACKEND ?? require('path').resolve(__dirname, '../..');
require(`${R}/node_modules/dotenv`).config({ path: `${R}/.env` });
const { NestFactory } = require(`${R}/node_modules/@nestjs/core`);
const { AppModule } = require(`${R}/dist/src/app.module`);
const { PrismaService } = require(`${R}/dist/src/prisma/prisma.service`);
const jwt = require(`${R}/node_modules/jsonwebtoken`);
const BASE = 'http://localhost:3001/api';

(async () => {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  const p = app.get(PrismaService);

  // Recursos reales (de las pruebas anteriores) y sus dueños legítimos
  const op = await p.operacion.findFirst({ where: { documento: { some: {} }, oferta: { documento: { some: {} } } }, orderBy: { id: 'desc' }, include: { oferta: { include: { documento: true } }, documento: true, propiedad: { include: { documento: true, asesor: true } }, asesor: { include: { plaza: true } } } });
  const credito = await p.solicitud_credito.findFirst({ orderBy: { id: 'desc' }, include: { operacion_venta: { include: { operacion: true } } } });
  const solicitud = await p.solicitud_contacto.findFirst({ where: { confirmada_por_gerente: true }, orderBy: { id: 'desc' }, include: { propiedad: { include: { plaza: true } }, asesor: true } });
  const ofertaPend = await p.oferta.findFirst({ where: { estatus: 'PENDIENTE' }, orderBy: { id: 'desc' }, include: { propiedad: true } });

  // Intrusos: mismo rol, pero sin relación con esos datos
  const asesorX = await p.asesor.findFirst({ where: { id: { not: op.asesor_id } }, include: { usuario: true } });
  const gerenteX = await p.gerente_plaza.findFirst({ where: { id: { not: op.asesor.plaza.gerente_id } } });
  const clienteX = await p.cliente.findFirst({ where: { id: { notIn: [op.oferta.cliente_id, op.propiedad.dueno_id] }, propiedad: { none: {} }, oferta: { none: {} } } });
  const usuarioDe = async (id) => (await p.usuario.findUnique({ where: { id } }));
  await app.close();

  const tok = (uid, rol) => jwt.sign({ sub: uid, rol }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '5m' });
  const tAsesorX = tok(asesorX.usuario_id, 'ASESOR');
  const tGerenteX = tok(gerenteX.usuario_id, 'GERENTE_PLAZA');
  const tClienteX = tok(clienteX.usuario_id, 'DUENO_CLIENTE');

  const docOferta = op.oferta.documento[0]?.id, docExp = op.documento[0]?.id, docProp = op.propiedad.documento[0]?.id;
  const llamar = async (t, m, u, b) => {
    const r = await fetch(BASE + u, { method: m, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
    return r.status;
  };
  const casos = [
    // Asesor ajeno sobre una operación, oferta y propiedad de otro asesor
    ['asesor ajeno', tAsesorX, 'GET', `/asesor/operaciones/${op.id}`],
    ['asesor ajeno', tAsesorX, 'POST', `/asesor/operaciones/${op.id}/formalizar`, { fecha_firma: '2026-01-01' }],
    ['asesor ajeno', tAsesorX, 'POST', `/asesor/operaciones/${op.id}/posponer`, { motivo: 'intruso intruso' }],
    ['asesor ajeno', tAsesorX, 'POST', `/asesor/operaciones/${op.id}/cancelar`, { motivo: 'intruso intruso' }],
    ['asesor ajeno', tAsesorX, 'POST', `/asesor/operaciones/${op.id}/reanudar`],
    ['asesor ajeno', tAsesorX, 'POST', `/asesor/operaciones/${op.id}/pago-contado`],
    ['asesor ajeno', tAsesorX, 'POST', `/asesor/operaciones/${op.id}/creditos`, { institucionId: 1, monto: 1000 }],
    ['asesor ajeno', tAsesorX, 'POST', `/asesor/operaciones/${credito.operacion_id}/creditos/${credito.id}/actualizar`],
    ['asesor ajeno', tAsesorX, 'POST', `/asesor/ofertas/${ofertaPend.id}/decision`, { decision: 'RECHAZAR' }],
    ['asesor ajeno', tAsesorX, 'POST', `/asesor/ofertas/${op.oferta_id}/operacion`, { notarioId: 1 }],
    ['asesor ajeno', tAsesorX, 'GET', `/asesor/propiedades/${op.propiedad_id}`],
    ['asesor ajeno', tAsesorX, 'PUT', `/asesor/propiedades/${op.propiedad_id}/valoracion`, { precio: 1 }],
    ['asesor ajeno', tAsesorX, 'POST', `/asesor/propiedades/${op.propiedad_id}/publicar`],
    ['asesor ajeno', tAsesorX, 'POST', `/asesor/propiedades/${op.propiedad_id}/pausar`, { motivo: 'intruso intruso' }],
    ['asesor ajeno', tAsesorX, 'PATCH', `/asesor/propiedades/${op.propiedad_id}/ficha`, { precio: 1 }],
    ['asesor ajeno', tAsesorX, 'GET', `/asesor/propiedades/${op.propiedad_id}/historial-edicion`],
    ['asesor ajeno', tAsesorX, 'PATCH', `/asesor/interesados/${solicitud.id}/atender`],
    ['asesor ajeno', tAsesorX, 'GET', `/documentos/${docOferta}/archivo`],
    ['asesor ajeno', tAsesorX, 'GET', `/documentos/${docExp}/archivo`],
    ['asesor ajeno', tAsesorX, 'GET', `/documentos/${docProp}/archivo`],
    // Cliente ajeno
    ['cliente ajeno', tClienteX, 'GET', `/documentos/${docOferta}/archivo`],
    ['cliente ajeno', tClienteX, 'GET', `/documentos/${docExp}/archivo`],
    ['cliente ajeno', tClienteX, 'GET', `/documentos/${docProp}/archivo`],
    ['cliente ajeno', tClienteX, 'POST', `/ofertas/${op.oferta_id}/responder`, { accion: 'DESISTIR' }],
    ['cliente ajeno', tClienteX, 'POST', `/ofertas/${ofertaPend.id}/responder`, { accion: 'DESISTIR' }],
    // Gerente de otra plaza
    ['gerente de otra plaza', tGerenteX, 'POST', `/gerente/solicitudes/${solicitud.id}/reasignar`, { asesorId: asesorX.id }],
    ['gerente de otra plaza', tGerenteX, 'POST', `/propiedades/${op.propiedad_id}/asignar`, { asesorId: asesorX.id, forzar: true }],
    ['gerente de otra plaza', tGerenteX, 'GET', `/documentos/${docOferta}/archivo`],
    ['gerente de otra plaza', tGerenteX, 'GET', `/documentos/${docExp}/archivo`],
  ];
  const fallos = [];
  for (const [quien, t, m, u, b] of casos) {
    const s = await llamar(t, m, u, b);
    if (![403, 404].includes(s)) fallos.push(`${quien}: ${m} ${u} → ${s} (debía ser 403/404)`);
  }
  console.log(JSON.stringify({ casos: casos.length, intrusos: { asesor: asesorX.id, gerente: gerenteX.id, cliente: clienteX.id }, fallos }, null, 2));
  process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
