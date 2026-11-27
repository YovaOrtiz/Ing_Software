// Enumera TODAS las rutas del backend y prueba cada una con cada rol, sin sesión y con tokens falsos.
// Los permisos de cada rol se leen de la BASE DE DATOS (tablas rol, permiso, rol_permiso), igual que el backend.
const R = process.env.SAGI_BACKEND ?? require('path').resolve(__dirname, '../..');
require(`${R}/node_modules/dotenv`).config({ path: `${R}/.env` });
const { NestFactory, ModulesContainer } = require(`${R}/node_modules/@nestjs/core`);
const { AppModule } = require(`${R}/dist/src/app.module`);
const { PrismaService } = require(`${R}/dist/src/prisma/prisma.service`);
const jwt = require(`${R}/node_modules/jsonwebtoken`);
const BASE = process.env.BASE ?? 'http://localhost:3001/api';
const METODOS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];
const ROLES = ['DUENO_CLIENTE', 'ASESOR', 'GERENTE_PLAZA', 'SECRETARIA', 'AREA_LEGAL', 'GERENCIA_COMERCIAL', 'GERENCIA_ADMIN_PROPIEDADES', 'DIRECCION_GENERAL'];

(async () => {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  const prisma = app.get(PrismaService);
  const usuarios = {};
  const permisosDe = {};
  for (const rol of ROLES) {
    usuarios[rol] = (await prisma.usuario.findFirst({ where: { rol: { codigo: rol }, activo: true }, orderBy: { id: 'asc' } })).id;
    const fila = await prisma.rol.findUniqueOrThrow({ where: { codigo: rol }, include: { permisos: { include: { permiso: true } } } });
    permisosDe[rol] = new Set(fila.permisos.map((p) => p.permiso.codigo));
  }

  // --- enumerar rutas ---
  const rutas = [];
  for (const [, mod] of app.get(ModulesContainer)) {
    for (const [, w] of mod.controllers) {
      const cls = w.metatype;
      if (!cls) continue;
      const pref = Reflect.getMetadata('path', cls) ?? '';
      const guardsClase = Reflect.getMetadata('__guards__', cls) ?? [];
      const rolesClase = Reflect.getMetadata('permiso', cls);
      for (const nombre of Object.getOwnPropertyNames(cls.prototype)) {
        const fn = cls.prototype[nombre];
        if (typeof fn !== 'function' || nombre === 'constructor') continue;
        const metodo = Reflect.getMetadata('method', fn);
        if (metodo === undefined) continue;
        const ruta = Reflect.getMetadata('path', fn) ?? '';
        const guards = [...guardsClase, ...(Reflect.getMetadata('__guards__', fn) ?? [])];
        const roles = Reflect.getMetadata('permiso', fn) ?? rolesClase; // código de permiso que pide la ruta
        const url = ('/' + [pref, ruta].filter((x) => x && x !== '/').join('/')).replace(/\/+/g, '/').replace(/:[A-Za-z]+/g, '999999');
        rutas.push({ metodo: METODOS[metodo], url, protegida: guards.length > 0, roles: roles ?? null, id: `${cls.name}.${nombre}` });
      }
    }
  }
  await app.close();

  const tokenDe = (rol) => jwt.sign({ sub: usuarios[rol], rol }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '5m' });
  const tokens = Object.fromEntries(ROLES.map((r) => [r, tokenDe(r)]));
  const llamar = async (r, token) => {
    const h = { 'Content-Type': 'application/json' };
    if (token) h.Authorization = `Bearer ${token}`;
    const res = await fetch(BASE + r.url, { method: r.metodo, headers: h, body: ['GET', 'DELETE'].includes(r.metodo) ? undefined : '{}' });
    return res.status;
  };

  let pruebas = 0; const fallos = []; const publicas = []; const cualquiera = [];
  const falsos = {
    'sin token': null,
    'token basura': 'abc.def.ghi',
    'firma ajena': jwt.sign({ sub: 1, rol: 'DIRECCION_GENERAL' }, 'otra-clave-que-no-es', { algorithm: 'HS256' }),
    'expirado': jwt.sign({ sub: 1, rol: 'DIRECCION_GENERAL', exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET, { algorithm: 'HS256' }),
    'algoritmo none': Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url') + '.' + Buffer.from(JSON.stringify({ sub: 1, rol: 'DIRECCION_GENERAL' })).toString('base64url') + '.',
  };
  for (const r of rutas) {
    if (!r.protegida) { publicas.push(`${r.metodo} ${r.url}`); continue; }
    for (const [nombre, tok] of Object.entries(falsos)) {
      pruebas++; const s = await llamar(r, tok);
      if (s !== 401) fallos.push(`${r.metodo} ${r.url} con ${nombre}: esperaba 401 y dio ${s}`);
    }
    if (!r.roles) cualquiera.push(`${r.metodo} ${r.url}`);
    for (const rol of ROLES) {
      pruebas++; const s = await llamar(r, tokens[rol]);
      const permitido = !r.roles || permisosDe[rol].has(r.roles);
      if (!permitido && s !== 403) fallos.push(`${r.metodo} ${r.url} con ${rol}: debía dar 403 y dio ${s}`);
      if (permitido && (s === 401 || s === 403)) fallos.push(`${r.metodo} ${r.url} con ${rol}: debía pasar el control de acceso y dio ${s}`);
      if (s >= 500) fallos.push(`${r.metodo} ${r.url} con ${rol}: error del servidor ${s}`);
    }
  }
  const protegidas = rutas.filter((r) => r.protegida);
  console.log(JSON.stringify({ rutas: rutas.length, protegidas: protegidas.length, pruebas, publicas, sinPermisoRequerido: cualquiera, fallos }, null, 2));
  process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
