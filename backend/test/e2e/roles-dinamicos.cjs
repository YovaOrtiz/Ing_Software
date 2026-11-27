// Prueba que un ROL creado en la base de datos funciona SIN tocar el código ni reiniciar el servidor:
// crea un rol con un permiso, lo asigna a una cuenta, le agrega y le quita permisos, lo desactiva y lo borra.
// Los cambios se ven en segundos (caché de permisos de 5 s). Usa solo datos propios y los borra al terminar.
const R = process.env.SAGI_BACKEND ?? require('path').resolve(__dirname, '../..');
require(`${R}/node_modules/dotenv`).config({ path: `${R}/.env` });
const { PrismaClient } = require(`${R}/node_modules/@prisma/client`);
const jwt = require(`${R}/node_modules/jsonwebtoken`);
const BASE = process.env.BASE ?? 'http://localhost:3000/api';
const ESPERA = Number(process.env.ESPERA_MS ?? 5600);
const p = new PrismaClient();
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fallos++; };
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const CODIGO = `PRUEBA_${Date.now()}`;
const correo = `rol-dinamico-${Date.now()}@sagi.test`;

(async () => {
  let rol, usuario;
  try {
    const perm = async (c) => (await p.permiso.findUniqueOrThrow({ where: { codigo: c } })).id;
    rol = await p.rol.create({ data: { codigo: CODIGO, nombre: 'Rol de prueba', permisos: { create: [{ permiso_id: await perm('reportes.ver') }] } } });
    usuario = await p.usuario.create({ data: { correo, hash_contrasena: '$argon2id$prueba', rol_id: rol.id } });
    const token = jwt.sign({ sub: usuario.id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '5m' });
    const ir = async (ruta) => (await fetch(BASE + ruta, { headers: { Authorization: `Bearer ${token}` } })).status;

    ok((await ir('/reportes/resumen')) === 200, 'Rol nuevo con «reportes.ver»: entra a los reportes');
    ok((await ir('/legal/documentos')) === 403, 'Sin «legal.revisar»: la revisión legal le da 403');
    ok((await ir('/asesor/valoraciones')) === 403, 'Sin permisos de asesor: sus rutas le dan 403');

    await p.rol_permiso.create({ data: { rol_id: rol.id, permiso_id: await perm('legal.revisar') } });
    await pausa(ESPERA);
    ok((await ir('/legal/documentos')) === 200, 'INSERT en rol_permiso: gana «legal.revisar» sin reiniciar nada');

    await p.rol_permiso.deleteMany({ where: { rol_id: rol.id, permiso: { codigo: 'reportes.ver' } } });
    await pausa(ESPERA);
    ok((await ir('/reportes/resumen')) === 403, 'DELETE en rol_permiso: pierde «reportes.ver»');
    ok((await ir('/legal/documentos')) === 200, 'Conserva «legal.revisar»');

    const asesor = await p.rol.findUniqueOrThrow({ where: { codigo: 'SECRETARIA' } });
    await p.usuario.update({ where: { id: usuario.id }, data: { rol_id: asesor.id } });
    await pausa(ESPERA);
    ok((await ir('/legal/documentos')) === 403 && (await ir('/agenda/asesores')) === 200, 'Cambiar usuario.rol_id a SECRETARIA: cambia su acceso al instante');

    await p.usuario.update({ where: { id: usuario.id }, data: { rol_id: rol.id } });
    await p.rol.update({ where: { id: rol.id }, data: { activo: false } });
    await pausa(ESPERA);
    ok((await ir('/legal/documentos')) === 401, 'Rol desactivado: sus usuarios ya no pasan (401)');

    const yo = await p.usuario.findUnique({ where: { id: usuario.id }, include: { rol: true } });
    ok(yo.rol.codigo === CODIGO, 'El usuario sigue ligado a su rol');
    let rechazado = false;
    try { await p.rol.delete({ where: { id: rol.id } }); } catch { rechazado = true; }
    ok(rechazado, 'No se puede borrar un rol que aún tiene usuarios (la base lo impide)');
  } finally {
    if (usuario) await p.usuario.delete({ where: { id: usuario.id } }).catch(() => {});
    if (rol) await p.rol.delete({ where: { id: rol.id } }).catch(() => {});
    await p.$disconnect();
  }
  console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo en orden');
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
