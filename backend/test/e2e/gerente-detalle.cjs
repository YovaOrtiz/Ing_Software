// El Gerente de Plaza ve la solicitud completa (como el asesor) y los casos de cada asesor de SU plaza.
// Prueba: contenido del detalle, fotos de una propiedad sin asesor, historial, casos del asesor,
// y que otro gerente, un asesor o un cliente NO puedan ver nada ajeno. Usa datos propios y los borra.
const R = process.env.SAGI_BACKEND ?? require('path').resolve(__dirname, '../..');
require(`${R}/node_modules/dotenv`).config({ path: `${R}/.env` });
const { PrismaClient } = require(`${R}/node_modules/@prisma/client`);
const jwt = require(`${R}/node_modules/jsonwebtoken`);
const BASE = process.env.BASE ?? 'http://localhost:3000/api';
const p = new PrismaClient();
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fallos++; };
const SUFIJO = Date.now();
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const token = (id) => jwt.sign({ sub: id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '10m' });
const get = async (t, ruta) => { const r = await fetch(BASE + ruta, { headers: { Authorization: `Bearer ${t}` } }); let json = null; try { json = await r.json(); } catch { /* binario */ } return { s: r.status, json }; };

(async () => {
  let propId;
  try {
    const u = async (c) => (await p.usuario.findUniqueOrThrow({ where: { correo: c } })).id;
    const tCuli = token(await u('gerente.culiacan@sagi.test')), tMaza = token(await u('gerente.mazatlan@sagi.test'));
    const tAsesor = token(await u('asesor1@sagi.test')), tCliente = token(await u('cliente@sagi.test'));
    const plaza = await p.plaza.findUniqueOrThrow({ where: { ciudad: 'Culiacán' } });
    const asesor1 = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor1@sagi.test' } });
    const asesor3 = await p.asesor.findFirstOrThrow({ where: { correo: 'asesor3@sagi.test' } }); // plaza Mazatlán
    const dueno = await p.cliente.findFirstOrThrow({ where: { correo: 'cliente@sagi.test' } });
    const usuarioDueno = dueno.usuario_id;

    // Solicitud de Culiacán SIN asesor, con foto, descripción y un movimiento en el historial
    const prop = await p.propiedad.create({ data: { dueno_id: dueno.id, plaza_id: plaza.id, direccion: `Calle Detalle ${SUFIJO}`, ciudad: 'Culiacán', tipo_inmueble: 'CASA', tipo_operacion: 'VENTA', descripcion: 'Casa con patio', estatus: 'REGISTRADA' } });
    propId = prop.id;
    await p.cambio_estatus.create({ data: { propiedad_id: propId, usuario_id: usuarioDueno, estatus_anterior: null, estatus_nuevo: 'REGISTRADA', motivo: 'Solicitud registrada' } });
    const fd = new FormData(); fd.append('archivo', new Blob([PNG], { type: 'image/png' }), 'a.png');
    const sub = await fetch(`${BASE}/propiedades/${propId}/fotos`, { method: 'POST', headers: { Authorization: `Bearer ${tCliente}` }, body: fd });
    const fotoId = (await sub.json()).id;

    // Documentos con VERSIONES: la escritura se rechazó y se subió una corregida (aprobada); el predial está en revisión
    const docs = [['ESCRITURA', 'RECHAZADO', 'Está ilegible'], ['ESCRITURA', 'APROBADO', null], ['PREDIAL', 'PENDIENTE', null]];
    for (const [tipo, estatus, observaciones] of docs) await p.documento.create({ data: { propiedad_id: propId, tipo, estatus, observaciones, archivo_url: `x-${SUFIJO}-${tipo}-${estatus}.pdf` } });

    // 1. Contenido de la solicitud
    let r = await get(tCuli, `/gerente/propiedades/${propId}`);
    ok(r.s === 200, `El gerente de la plaza abre la solicitud (${r.s})`);
    ok(r.json?.dueno?.telefono && r.json?.dueno?.correo && r.json.dueno.nombre, 'Ve el nombre, teléfono y correo del dueño (igual que el asesor)');
    ok(r.json?.descripcion === 'Casa con patio' && r.json?.tipo_inmueble === 'CASA', 'Ve la descripción y los datos de la propiedad');
    ok(r.json?.asesor === null && r.json?.puedeReasignar === true, 'Sin asesor: puede asignar');
    ok(r.json?.fotos?.length === 1 && r.json.fotos[0].id === fotoId, 'Ve las fotos que subió el dueño');
    ok(r.json?.historial?.length === 1 && r.json.historial[0].motivo === 'Solicitud registrada', 'Ve el historial de la solicitud');
    const esc = r.json.documentos.find((d) => d.tipo === 'ESCRITURA'), pre = r.json.documentos.find((d) => d.tipo === 'PREDIAL');
    ok(r.json.documentos.length === 2, `Una fila por documento: la escritura rechazada y la corregida salen como UNA (${r.json.documentos.length} filas)`);
    ok(esc.estatus === 'APROBADO' && esc.versiones === 2 && esc.observaciones === null, 'La escritura muestra su versión vigente: Aprobada, de 2 versiones');
    ok(esc.rechazoAnterior === 'Está ilegible', 'Y avisa que la versión anterior fue rechazada, con el motivo de Legal');
    ok(pre.estatus === 'PENDIENTE' && pre.versiones === 1 && pre.rechazoAnterior === null, 'El predial en revisión se ve En revisión, sin historial de rechazo');

    // 2. Foto de una propiedad sin asesor (antes solo la veía el gerente del asesor)
    ok((await get(tCuli, `/fotos/${fotoId}/archivo`)).s === 200, 'El gerente abre la foto aunque la propiedad aún no tenga asesor');
    ok((await get(tMaza, `/fotos/${fotoId}/archivo`)).s === 404, 'El gerente de OTRA plaza no puede abrir esa foto');

    // 3. Aislamiento
    ok((await get(tMaza, `/gerente/propiedades/${propId}`)).s === 404, 'El gerente de otra plaza no ve la solicitud (404)');
    ok((await get(tAsesor, `/gerente/propiedades/${propId}`)).s === 403, 'Un asesor no usa la ruta del gerente (403)');
    ok((await get(tCliente, `/gerente/propiedades/${propId}`)).s === 403, 'Un cliente no usa la ruta del gerente (403)');
    ok((await get(tCuli, `/gerente/propiedades/99999999`)).s === 404, 'Solicitud que no existe: 404');

    // 4. Casos del asesor
    await p.propiedad.update({ where: { id: propId }, data: { asesor_id: asesor1.id, estatus: 'ASIGNADA' } });
    r = await get(tCuli, `/gerente/asesores/${asesor1.id}`);
    ok(r.s === 200 && r.json.asesor.nombre === asesor1.nombre, `El gerente abre a su asesor (${r.s})`);
    ok(r.json.asesor.telefono && r.json.asesor.correo && r.json.asesor.carga_maxima > 0, 'Ve su contacto y su carga');
    const caso = r.json.casos.find((c) => c.id === propId);
    ok(caso && caso.activo === true && caso.dueno.nombre, 'Ve los casos del asesor, con el dueño');
    await p.propiedad.update({ where: { id: propId }, data: { estatus: 'VENDIDA' } });
    r = await get(tCuli, `/gerente/asesores/${asesor1.id}`);
    ok(r.json.casos.find((c) => c.id === propId)?.activo === false, 'Un caso vendido pasa a concluidos');
    ok((await get(tMaza, `/gerente/asesores/${asesor1.id}`)).s === 404, 'El gerente de otra plaza no ve a ese asesor (404)');
    ok((await get(tCuli, `/gerente/asesores/${asesor3.id}`)).s === 404, 'No ve a un asesor de otra plaza (404)');
    ok((await get(tAsesor, `/gerente/asesores/${asesor1.id}`)).s === 403, 'Un asesor no puede ver la ruta de asesores (403)');

    // 5. El panel trae la fecha de última novedad
    r = await get(tCuli, '/gerente/plaza');
    ok(r.s === 200 && r.json.propiedades.every((x) => x.actualizada), 'El panel incluye la última novedad de cada solicitud');
  } catch (e) { console.error('✘ Error inesperado:', e); fallos++; }
  finally {
    if (propId) {
      const fs = require('fs'), path = require('path');
      const fotos = await p.fotografia.findMany({ where: { propiedad_id: propId } });
      const raiz = process.env.UPLOADS_DIR ?? path.join(R, 'uploads');
      for (const f of fotos) fs.rmSync(path.join(raiz, 'fotos', path.basename(f.url)), { force: true });
      await p.notificacion.deleteMany({ where: { mensaje: { contains: `${SUFIJO}` } } });
      await p.documento.deleteMany({ where: { propiedad_id: propId } });
      await p.propiedad.delete({ where: { id: propId } }).catch((e) => console.error('No se pudo borrar la propiedad:', e.message));
    }
    await p.$disconnect();
    console.log(fallos ? `\n${fallos} comprobación(es) fallaron.` : '\nTodas las comprobaciones pasaron.');
    process.exit(fallos ? 1 : 0);
  }
})();
