// Auditoría de accesibilidad: axe-core (WCAG 2.1 A y AA) en Chrome real, por rol, en escritorio y celular.
//
//   cd backend && npm i --no-save puppeteer-core axe-core        (no modifican package.json)
//   CHROME_PATH="/ruta/a/Chrome" node test/e2e/accesibilidad.cjs
//
// Requiere el frontend en :5173 (npm run dev) y el backend en :3000, con el seed. Inicia sesión por la interfaz
// con cada cuenta de prueba (9 logins: corre sola, ver el límite de intentos en README.md).
// Variables: SOLO_RUTA=/ruta       audita únicamente esa pantalla en todos los perfiles
//            CUENTA_NUEVA=1        audita una cuenta recién registrada: las pantallas del Dueño/Cliente en ESTADO VACÍO
// Importante: los hallazgos dependen de los datos. Un estado vacío o una lista con elementos sin leer pueden
// revelar defectos que una cuenta con datos no muestra; por eso existe CUENTA_NUEVA.
const R = process.env.SAGI_BACKEND ?? require('path').resolve(__dirname, '../..');
require(`${R}/node_modules/dotenv`).config({ path: `${R}/.env` });
const { PrismaClient } = require(`${R}/node_modules/@prisma/client`);
const puppeteer = require(require.resolve('puppeteer-core', { paths: [process.cwd(), R] }));
const axeSrc = require('fs').readFileSync(require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), R] }), 'utf8');
const WEB = 'http://localhost:5173';
const PASS = 'Sagi#Demo2026';
const CLAVES = require('../../prisma/cuentas-desarrollo.json');
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

(async () => {
  const p = new PrismaClient();
  const prop = await p.propiedad.findFirst({ where: { estatus: 'PUBLICADA' }, orderBy: { id: 'desc' } });
  const casoAsesor = await p.propiedad.findFirst({ where: { asesor_id: 1, estatus: 'PUBLICADA' }, orderBy: { id: 'desc' } });
  const op = await p.operacion.findFirst({ where: { tipo: 'VENTA', estatus: 'FORMALIZADA' }, orderBy: { id: 'desc' } });
  const opRenta = await p.operacion.findFirst({ where: { tipo: 'ARRENDAMIENTO', estatus: 'FORMALIZADA', operacion_arrendamiento: { con_administracion: true } }, orderBy: { id: 'desc' } });
  await p.$disconnect();

  const CUENTAS_BASE = {
    publicas: { correo: null, rutas: ['/entrar', '/registro'] },
    'cliente': { correo: 'cliente@sagi.test', rutas: ['/', '/propiedades', '/propiedades/nueva', '/buscar', `/buscar/${prop.id}`, '/actividad', '/notificaciones'] },
    'asesor1': { correo: 'asesor1@sagi.test', rutas: ['/', '/casos', `/casos/${casoAsesor.id}`, '/interesados', '/ofertas', `/operaciones/${op.id}`, `/operaciones/${opRenta.id}`] },
    'gerente.culiacan': { correo: 'gerente.culiacan@sagi.test', rutas: ['/', '/gerente', '/solicitudes'] },
    'secretaria': { correo: 'secretaria@sagi.test', rutas: ['/', '/agenda'] },
    'legal': { correo: 'legal@sagi.test', rutas: ['/', '/legal'] },
    'comercial': { correo: 'comercial@sagi.test', rutas: ['/', '/reportes', '/comisiones'] },
    'admin.propiedades': { correo: 'admin.propiedades@sagi.test', rutas: ['/', '/contratos'] },
    'direccion': { correo: 'direccion@sagi.test', rutas: ['/', '/reportes/direccion', '/comisiones/consulta'] },
  };
  const CUENTAS = Object.fromEntries(Object.entries(CUENTAS_BASE).map(([k, v]) => [k, v.correo ? { ...v, rutas: [...v.rutas, '/cuenta'] } : v]));
  if (process.env.SOLO_RUTA) for (const c of Object.values(CUENTAS)) c.rutas = c.correo ? [process.env.SOLO_RUTA] : [];
  if (process.env.CUENTA_NUEVA) {
    // Una cuenta recién creada: todas las pantallas del Dueño/Cliente en su ESTADO VACÍO.
    const correo = `vacia${Date.now()}@sagi.test`;
    const r = await fetch(`${WEB}/api/auth/registro`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre: 'Cuenta Vacia', correo, telefono: '6671234567', contrasena: PASS }) });
    if (r.status !== 201) throw new Error(`no se pudo registrar: ${r.status}`);
    for (const k of Object.keys(CUENTAS)) delete CUENTAS[k];
    CUENTAS['cuenta vacía'] = { correo, rutas: ['/', '/propiedades', '/propiedades/nueva', '/buscar', '/actividad', '/notificaciones', '/cuenta'] };
  }
  const VISTAS = [{ nombre: 'escritorio', w: 1280, h: 800 }, { nombre: 'celular', w: 390, h: 844 }];
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const hallazgos = new Map(); let pantallas = 0; const sinCargar = [];

  for (const [cuenta, def] of Object.entries(CUENTAS)) {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    if (def.correo) {
      await page.setViewport({ width: 1280, height: 800 });
      await page.goto(`${WEB}/entrar`, { waitUntil: 'networkidle0' });
      await page.type('input[type=email]', def.correo);
      await page.type('input[type=password]', CLAVES[cuenta] ?? PASS);
      await Promise.all([page.waitForFunction(() => !location.pathname.startsWith('/entrar'), { timeout: 15000 }), page.keyboard.press('Enter')]);
    }
    for (const vista of VISTAS) {
      await page.setViewport({ width: vista.w, height: vista.h });
      for (const ruta of def.rutas) {
        await page.goto(WEB + ruta, { waitUntil: 'networkidle0' });
        await new Promise((r) => setTimeout(r, 400));
        if (ruta === '/contratos') { const b = await page.$('button[aria-expanded="false"]'); if (b) { await b.click(); await new Promise((r) => setTimeout(r, 700)); } }
        const url = new URL(page.url());
        if (def.correo && url.pathname.startsWith('/entrar')) { sinCargar.push(`${cuenta} ${ruta}`); continue; }
        await page.evaluate(axeSrc);
        const res = await page.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }));
        pantallas++;
        for (const v of res.violations) {
          const k = `${v.id}|${v.impact}`;
          const e = hallazgos.get(k) ?? { id: v.id, impacto: v.impact, ayuda: v.help, regla: v.helpUrl, donde: new Map() };
          const clave = `${ruta.replace(/\/\d+/g, '/:id')} (${vista.nombre})`;
          const prev = e.donde.get(clave) ?? { n: 0, ejemplo: '' };
          prev.n += v.nodes.length; prev.ejemplo ||= `${v.nodes[0].target.join(' ')} → ${v.nodes[0].html.slice(0, 110)}`;
          e.donde.set(clave, prev); hallazgos.set(k, e);
        }
      }
    }
    await ctx.close();
  }
  await browser.close();
  const out = [...hallazgos.values()].map((h) => ({ regla: h.id, impacto: h.impacto, ayuda: h.ayuda, pantallas: [...h.donde].map(([k, v]) => `${k}: ${v.n} elemento(s)`), ejemplo: [...h.donde.values()][0].ejemplo }));
  console.log(JSON.stringify({ pantallasAuditadas: pantallas, sinCargar, hallazgos: out }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(2); });
