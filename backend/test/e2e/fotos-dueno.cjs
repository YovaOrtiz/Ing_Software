// Fotos de la propiedad: el DUEÑO las sube al registrar o después, y el ASESOR las actualiza.
// Prueba: subir/quitar, archivo falso, aislamiento entre clientes, permisos, aviso al asesor, límite de 20
// y que el dueño ya no pueda cambiarlas cuando la propiedad está publicada. Usa datos propios y los borra.
const R = process.env.SAGI_BACKEND ?? require('path').resolve(__dirname, '../..');
require(`${R}/node_modules/dotenv`).config({ path: `${R}/.env` });
const { PrismaClient } = require(`${R}/node_modules/@prisma/client`);
const jwt = require(`${R}/node_modules/jsonwebtoken`);
const BASE = process.env.BASE ?? 'http://localhost:3000/api';
const p = new PrismaClient();
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fallos++; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const SUFIJO = Date.now();

const token = (id) => jwt.sign({ sub: id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '10m' });
const llamar = async (t, metodo, ruta, cuerpo) => {
  const r = await fetch(BASE + ruta, { method: metodo, headers: { Authorization: `Bearer ${t}`, ...(cuerpo && !(cuerpo instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
    body: cuerpo instanceof FormData ? cuerpo : cuerpo ? JSON.stringify(cuerpo) : undefined });
  let json = null; try { json = await r.json(); } catch { /* sin cuerpo */ }
  return { s: r.status, json };
};
const archivo = (buf, nombre, tipo) => { const fd = new FormData(); fd.append('archivo', new Blob([buf], { type: tipo }), nombre); return fd; };
const bajar = async (t, id) => (await fetch(`${BASE}/fotos/${id}/archivo`, { headers: { Authorization: `Bearer ${t}` } })).status;

(async () => {
  const creados = { props: [], usuarios: [] };
  const fotosIds = [];
  try {
    const u = async (correo) => (await p.usuario.findUniqueOrThrow({ where: { correo } })).id;
    const dueno = await u('cliente@sagi.test');
    const asesorUsuario = await u('asesor1@sagi.test');
    const asesor = await p.asesor.findUniqueOrThrow({ where: { usuario_id: asesorUsuario } });
    const tDueno = token(dueno), tAsesor = token(asesorUsuario);

    // Segundo cliente, solo para probar el aislamiento
    const rolCliente = await p.rol.findUniqueOrThrow({ where: { codigo: 'DUENO_CLIENTE' } });
    const otro = await p.usuario.create({ data: { correo: `otro-${SUFIJO}@sagi.test`, hash_contrasena: '$argon2id$prueba', rol_id: rolCliente.id,
      cliente: { create: { nombre: 'Otro Cliente', telefono: '6670000000', correo: `otro-${SUFIJO}@sagi.test` } } } });
    creados.usuarios.push(otro.id);
    const tOtro = token(otro.id);

    // Registro por la API (como lo hace la pantalla)
    const reg = await llamar(tDueno, 'POST', '/propiedades', { tipo_operacion: 'VENTA', tipo_inmueble: 'CASA', direccion: `Calle Fotos ${SUFIJO}`, ciudad: 'Culiacán' });
    ok(reg.s === 201, `El dueño registra una propiedad (${reg.s})`);
    const id = reg.json.id; creados.props.push(id);

    // 1. Dueño sube fotos sin asesor todavía
    let r = await llamar(tDueno, 'POST', `/propiedades/${id}/fotos`, archivo(PNG, 'sala.png', 'image/png'));
    ok(r.s === 201 && r.json.id, `Dueño sube una foto a su propiedad registrada (${r.s})`); fotosIds.push(r.json?.id);
    const foto1 = r.json?.id;

    r = await llamar(tDueno, 'POST', `/propiedades/${id}/fotos`, archivo(Buffer.from('esto no es una imagen'), 'falsa.png', 'image/png'));
    ok(r.s === 400, `Un archivo falso con extensión .png se rechaza (${r.s})`);

    r = await llamar(tDueno, 'POST', `/propiedades/${id}/fotos`, (() => { const fd = new FormData(); return fd; })());
    ok(r.s === 400, `Sin archivo: 400 (${r.s})`);

    // 2. Aislamiento y permisos
    r = await llamar(tOtro, 'POST', `/propiedades/${id}/fotos`, archivo(PNG, 'x.png', 'image/png'));
    ok(r.s === 404, `Otro cliente NO puede subir fotos a una propiedad ajena (${r.s})`);
    r = await llamar(tOtro, 'DELETE', `/propiedades/${id}/fotos/${foto1}`);
    ok(r.s === 404, `Otro cliente NO puede quitar fotos ajenas (${r.s})`);
    ok((await bajar(tOtro, foto1)) === 404, 'Otro cliente NO puede ver la foto de una propiedad aún no publicada');
    ok((await bajar(tDueno, foto1)) === 200, 'El dueño sí ve su propia foto');
    r = await llamar(tAsesor, 'POST', `/propiedades/${id}/fotos`, archivo(PNG, 'x.png', 'image/png'));
    ok(r.s === 403, `El asesor no usa la ruta del dueño (${r.s})`);
    r = await llamar(tAsesor, 'POST', `/asesor/propiedades/${id}/fotos`, archivo(PNG, 'x.png', 'image/png'));
    ok(r.s === 404, `El asesor sin el caso asignado no puede subir fotos (${r.s})`);

    // 3. Se asigna el asesor: ahora ve las fotos y recibe aviso con la primera foto nueva
    await p.propiedad.update({ where: { id }, data: { asesor_id: asesor.id, estatus: 'ASIGNADA' } });
    const antes = await p.notificacion.count({ where: { usuario_id: asesorUsuario, asunto: 'El dueño agregó fotos' } });
    // (ya hay una foto, así que estas no deben avisar: el aviso es solo con la primera)
    r = await llamar(tDueno, 'POST', `/propiedades/${id}/fotos`, archivo(PNG, 'cocina.png', 'image/png'));
    ok(r.s === 201, `El dueño sigue pudiendo subir fotos con la propiedad ASIGNADA (${r.s})`); fotosIds.push(r.json?.id);
    ok((await p.notificacion.count({ where: { usuario_id: asesorUsuario, asunto: 'El dueño agregó fotos' } })) === antes, 'No se avisa al asesor por cada foto, solo por la primera');

    // 4. El asesor actualiza las fotos desde su ficha
    r = await llamar(tAsesor, 'POST', `/asesor/propiedades/${id}/fotos`, archivo(PNG, 'asesor.png', 'image/png'));
    ok(r.s === 201, `El asesor asignado sube fotos nuevas (${r.s})`); const fotoAsesor = r.json?.id; fotosIds.push(fotoAsesor);
    ok((await bajar(tAsesor, foto1)) === 200, 'El asesor ve las fotos que subió el dueño');
    ok((await bajar(tDueno, fotoAsesor)) === 200, 'El dueño ve las fotos que subió el asesor');
    let mias = (await llamar(tDueno, 'GET', '/propiedades/mias')).json.find((x) => x.id === id);
    ok(mias.fotos.length === 3 && mias.puedeEditarFotos === true, `«Mis propiedades» trae las 3 fotos y permite editar (${mias.fotos.length})`);

    // 5. Quitar
    const reg2 = await llamar(tDueno, 'POST', '/propiedades', { tipo_operacion: 'RENTA', con_administracion: false, tipo_inmueble: 'DEPARTAMENTO', direccion: `Calle Dos ${SUFIJO}`, ciudad: 'Mazatlán' });
    creados.props.push(reg2.json.id);
    r = await llamar(tDueno, 'DELETE', `/propiedades/${reg2.json.id}/fotos/${foto1}`);
    ok(r.s === 404, `No se puede quitar una foto usando la ruta de otra propiedad (${r.s})`);
    r = await llamar(tDueno, 'DELETE', `/propiedades/${id}/fotos/${foto1}`);
    ok(r.s === 204, `El dueño quita su foto (${r.s})`);
    ok((await bajar(tDueno, foto1)) === 404, 'La foto quitada ya no existe');

    // El asesor recibe aviso con la PRIMERA foto de una propiedad que ya tiene asesor
    await p.propiedad.update({ where: { id: reg2.json.id }, data: { asesor_id: asesor.id, estatus: 'ASIGNADA' } });
    const previo = await p.notificacion.count({ where: { usuario_id: asesorUsuario, asunto: 'El dueño agregó fotos' } });
    r = await llamar(tDueno, 'POST', `/propiedades/${reg2.json.id}/fotos`, archivo(PNG, 'primera.png', 'image/png'));
    ok(r.s === 201, `Primera foto en una propiedad con asesor (${r.s})`); fotosIds.push(r.json?.id);
    ok((await p.notificacion.count({ where: { usuario_id: asesorUsuario, asunto: 'El dueño agregó fotos' } })) === previo + 1, 'El asesor recibe un aviso con la primera foto del dueño');

    // 6. Límite de 20
    const actuales = await p.fotografia.count({ where: { propiedad_id: id } });
    await p.fotografia.createMany({ data: Array.from({ length: 20 - actuales }, (_, i) => ({ propiedad_id: id, url: `relleno-${SUFIJO}-${i}.png` })) });
    r = await llamar(tDueno, 'POST', `/propiedades/${id}/fotos`, archivo(PNG, 'de-mas.png', 'image/png'));
    ok(r.s === 400, `Con 20 fotos ya no admite más (${r.s})`);
    await p.fotografia.deleteMany({ where: { propiedad_id: id, url: { startsWith: `relleno-${SUFIJO}` } } });

    // 7. Publicada: el dueño ya no cambia las fotos, el asesor sí
    await p.propiedad.update({ where: { id }, data: { estatus: 'PUBLICADA', fecha_publicacion: new Date() } });
    r = await llamar(tDueno, 'POST', `/propiedades/${id}/fotos`, archivo(PNG, 'tarde.png', 'image/png'));
    ok(r.s === 409, `Con la propiedad PUBLICADA el dueño ya no sube fotos (${r.s})`);
    const resto = await p.fotografia.findFirst({ where: { propiedad_id: id } });
    r = await llamar(tDueno, 'DELETE', `/propiedades/${id}/fotos/${resto.id}`);
    ok(r.s === 409, `Con la propiedad PUBLICADA el dueño ya no quita fotos (${r.s})`);
    mias = (await llamar(tDueno, 'GET', '/propiedades/mias')).json.find((x) => x.id === id);
    ok(mias.puedeEditarFotos === false, '«Mis propiedades» indica que ya no puede editar las fotos');
    r = await llamar(tAsesor, 'POST', `/asesor/propiedades/${id}/fotos`, archivo(PNG, 'publicada.png', 'image/png'));
    ok(r.s === 201, `El asesor sí puede actualizar fotos de una propiedad publicada (${r.s})`); fotosIds.push(r.json?.id);
    ok((await bajar(tOtro, resto.id)) === 200, 'Publicada: cualquier cliente del catálogo ve sus fotos');
  } catch (e) {
    console.error('✘ Error inesperado:', e);
    fallos++;
  } finally {
    // Limpieza: borra los archivos físicos (por la API del asesor) y los datos propios
    for (const id of creados.props) {
      const fotos = await p.fotografia.findMany({ where: { propiedad_id: id } });
      for (const f of fotos) await p.fotografia.delete({ where: { id: f.id } }).catch(() => {});
      const fs = require('fs'), path = require('path');
      const raiz = process.env.UPLOADS_DIR ?? path.join(R, 'uploads');
      for (const f of fotos) fs.rmSync(path.join(raiz, 'fotos', path.basename(f.url)), { force: true });
      await p.cambio_estatus.deleteMany({ where: { propiedad_id: id } });
      await p.historial_edicion.deleteMany({ where: { propiedad_id: id } });
      await p.notificacion.deleteMany({ where: { mensaje: { contains: `${SUFIJO}` } } });
      await p.propiedad.delete({ where: { id } }).catch((e) => console.error('No se pudo borrar la propiedad', id, e.message));
    }
    await p.notificacion.deleteMany({ where: { usuario_id: { in: creados.usuarios } } });
    for (const id of creados.usuarios) { await p.cliente.deleteMany({ where: { usuario_id: id } }); await p.usuario.delete({ where: { id } }).catch(() => {}); }
    await p.$disconnect();
    console.log(fallos ? `\n${fallos} comprobación(es) fallaron.` : '\nTodas las comprobaciones pasaron.');
    process.exit(fallos ? 1 : 0);
  }
})();
