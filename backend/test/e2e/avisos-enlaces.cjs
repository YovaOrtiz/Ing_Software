// Cada aviso debe llevar a una pantalla, y esa pantalla debe ser una que SU DESTINATARIO pueda abrir.
// Revisa los avisos creados en los últimos MINUTOS (por defecto 180): ninguno sin enlace, y cada enlace dentro
// de las rutas que permiten los permisos del rol de quien lo recibe (las mismas reglas de App.tsx).
// Úsalo DESPUÉS de correr los flujos (fases 2 a 5, etc.): cuantos más tipos de aviso existan, más cubre.
//   MINUTOS=240 node test/e2e/avisos-enlaces.cjs
const R = process.env.SAGI_BACKEND ?? require('path').resolve(__dirname, '../..');
require(`${R}/node_modules/dotenv`).config({ path: `${R}/.env` });
const { PrismaClient } = require(`${R}/node_modules/@prisma/client`);
const p = new PrismaClient();
const MINUTOS = Number(process.env.MINUTOS ?? 180);
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fallos++; };

// Qué rutas abre cada permiso (App.tsx). Todos pueden abrir «/», los avisos y su cuenta.
const RUTAS = {
  'propiedades.registrar': [/^\/propiedades$/, /^\/propiedades\/nueva$/],
  'catalogo.consultar': [/^\/buscar$/, /^\/buscar\/\d+$/, /^\/actividad$/],
  'casos.atender': [/^\/casos$/],
  'valoracion.gestionar': [/^\/casos\/\d+$/],
  'interesados.atender': [/^\/interesados$/],
  'ofertas.gestionar': [/^\/ofertas$/],
  'operaciones.gestionar': [/^\/operaciones\/\d+$/],
  'plaza.administrar': [/^\/gerente$/, /^\/gerente\/propiedades\/\d+$/, /^\/gerente\/asesores\/\d+$/],
  'solicitudes.confirmar': [/^\/solicitudes$/],
  'agenda.gestionar': [/^\/agenda(\?asesor=\d+)?$/],
  'legal.revisar': [/^\/legal(\?propiedad=\d+)?$/],
  'contratos.administrar': [/^\/contratos$/],
  'reportes.ver': [/^\/reportes$/],
  'comisiones.consultar': [/^\/comisiones(\/consulta)?$/],
  'plazas.resolver': [/^\/sin-plaza$/],
};
const SIEMPRE = [/^\/$/, /^\/notificaciones$/, /^\/cuenta$/];

(async () => {
  try {
    const desde = new Date(Date.now() - MINUTOS * 60000);
    const avisos = await p.notificacion.findMany({
      where: { fecha: { gte: desde } },
      include: { usuario: { select: { correo: true, rol: { select: { codigo: true, permisos: { select: { permiso: { select: { codigo: true } } } } } } } } },
    });
    console.log(`Avisos revisados (últimos ${MINUTOS} min): ${avisos.length}`);
    if (!avisos.length) { console.log('✘ No hay avisos que revisar: corre antes los flujos (fases 2 a 5).'); process.exit(2); }

    const sin = avisos.filter((a) => !a.enlace);
    ok(sin.length === 0, `Ningún aviso sin enlace${sin.length ? ': ' + [...new Set(sin.map((a) => a.asunto))].join(' | ') : ''}`);

    const malos = [];
    for (const a of avisos.filter((x) => x.enlace)) {
      const permisos = a.usuario.rol.permisos.map((x) => x.permiso.codigo);
      const patrones = [...SIEMPRE, ...permisos.flatMap((c) => RUTAS[c] ?? [])];
      if (!patrones.some((r) => r.test(a.enlace))) malos.push(`${a.usuario.rol.codigo} recibió «${a.asunto}» → ${a.enlace}`);
    }
    ok(malos.length === 0, `Cada enlace lleva a una pantalla que su destinatario puede abrir${malos.length ? ':\n   ' + [...new Set(malos)].join('\n   ') : ''}`);

    // Resumen: qué tipos de aviso se revisaron y adónde lleva cada uno
    const resumen = new Map();
    for (const a of avisos) { const k = `${a.usuario.rol.codigo} · ${a.asunto}`; if (!resumen.has(k)) resumen.set(k, new Set()); resumen.get(k).add((a.enlace ?? '(sin enlace)').replace(/\d+/g, 'N')); }
    console.log(`\nTipos de aviso cubiertos: ${resumen.size}`);
    for (const [k, v] of [...resumen.entries()].sort()) console.log(`   ${k}  →  ${[...v].join(', ')}`);
  } catch (e) { console.error('✘ Error inesperado:', e); fallos++; }
  finally { await p.$disconnect(); console.log(fallos ? `\n${fallos} comprobación(es) fallaron.` : '\nTodas las comprobaciones pasaron.'); process.exit(fallos ? 1 : 0); }
})();
