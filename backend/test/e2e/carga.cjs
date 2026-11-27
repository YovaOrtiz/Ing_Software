// Pruebas de carga (RNF-02, RNF-07). Requiere los datos sintéticos y el servidor de pruebas en :3001 (sin límite de tráfico).
const R = process.env.SAGI_BACKEND ?? require('path').resolve(__dirname, '../..');
require(`${R}/node_modules/dotenv`).config({ path: `${R}/.env` });
const { PrismaClient } = require(`${R}/node_modules/@prisma/client`);
const jwt = require(`${R}/node_modules/jsonwebtoken`);
const BASE = 'http://localhost:3001/api';
const tok = (uid, rol) => jwt.sign({ sub: uid, rol }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '10m' });
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };
const ms = (n) => `${n.toFixed(0)} ms`;
let fallos = 0; const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fallos++; };

async function carga(nombre, total, concurrencia, fabricar) {
  const lat = []; let errores = 0; const estados = {}; let i = 0;
  const t0 = performance.now();
  await Promise.all(Array.from({ length: concurrencia }, async () => {
    while (i < total) {
      const n = i++; const { url, token } = fabricar(n);
      const a = performance.now();
      try {
        const r = await fetch(BASE + url, { headers: { Authorization: `Bearer ${token}` } });
        await r.arrayBuffer();
        estados[r.status] = (estados[r.status] ?? 0) + 1;
        if (r.status !== 200) errores++;
      } catch { errores++; }
      lat.push(performance.now() - a);
    }
  }));
  const seg = (performance.now() - t0) / 1000;
  console.log(`  ${nombre}: ${total} peticiones, ${concurrencia} simultáneas → ${(total / seg).toFixed(0)} peticiones/s | p50 ${ms(pct(lat, 50))} · p95 ${ms(pct(lat, 95))} · p99 ${ms(pct(lat, 99))} · máx ${ms(Math.max(...lat))} | errores ${errores} ${JSON.stringify(estados)}`);
  return { p95: pct(lat, 95), errores };
}

(async () => {
  const p = new PrismaClient();
  const compradores = await p.usuario.findMany({ where: { correo: { startsWith: 'carga' } }, orderBy: { id: 'asc' } });
  const tokens = compradores.map((u) => tok(u.id, 'DUENO_CLIENTE'));
  const asesor = await p.usuario.findUnique({ where: { correo: 'asesor1@sagi.test' } });
  const tAsesor = tok(asesor.id, 'ASESOR');
  const props = (await p.propiedad.findMany({ where: { direccion: { startsWith: 'CARGA-PRUEBA' }, tipo_operacion: 'VENTA' }, orderBy: { id: 'asc' }, take: 6, select: { id: true } })).map((x) => x.id);

  // ---------- RNF-02: buscador ----------
  console.log('— Buscador del catálogo (5,010 propiedades publicadas) —');
  const ciudades = ['Culiacán', 'Mazatlán', 'Los Mochis'], tipos = ['CASA', 'DEPARTAMENTO', 'TERRENO', 'LOCAL', 'OFICINA', 'BODEGA'];
  const consultas = [
    (n) => '/catalogo',                                                                   // sin filtros: el caso más pesado
    (n) => `/catalogo?ciudad=${encodeURIComponent(ciudades[n % 3])}`,
    (n) => `/catalogo?operacion=VENTA&tipo=${tipos[n % 6]}&ciudad=${encodeURIComponent(ciudades[n % 3])}`,
    (n) => `/catalogo?operacion=VENTA&precioMin=1000000&precioMax=${2000000 + (n % 50) * 100000}`,
    (n) => `/catalogo?operacion=RENTA&precioMax=${10000 + (n % 20) * 1000}&administracion=true`,
    (n) => `/catalogo?pagina=${1 + (n % 400)}`,                                           // páginas profundas
    (n) => `/catalogo?ciudad=Atlantida&operacion=RENTA`,                                  // sin resultados → calcula sugerencias
  ];
  const A = await carga('mezcla de filtros', 3000, 50, (n) => ({ url: consultas[n % consultas.length](n), token: tokens[n % tokens.length] }));
  ok(A.errores === 0, 'Sin errores durante la carga del buscador');
  ok(A.p95 < 300, `p95 del buscador por debajo de 300 ms (objetivo propuesto): ${ms(A.p95)}`);
  const B = await carga('ficha de propiedad', 1500, 50, (n) => ({ url: `/catalogo/${props[n % props.length]}`, token: tokens[n % tokens.length] }));
  ok(B.errores === 0 && B.p95 < 300, `Ficha: sin errores y p95 < 300 ms: ${ms(B.p95)}`);

  // ---------- RNF-07: ofertas concurrentes ----------
  console.log('— Ofertas concurrentes sobre la MISMA propiedad —');
  const P = props[0];
  const ofertar = (t, propiedadId, monto) => { const f = new FormData(); f.append('propiedadId', String(propiedadId)); f.append('monto', String(monto)); return fetch(`${BASE}/ofertas`, { method: 'POST', headers: { Authorization: `Bearer ${t}` }, body: f }).then(async (r) => ({ s: r.status, j: await r.json().catch(() => ({})) })); };
  let t0 = performance.now();
  const resp = await Promise.all(tokens.map((t, i) => ofertar(t, P, 1000000 + i * 1000)));
  const dur = performance.now() - t0;
  ok(resp.every((r) => r.s === 201), `40 compradores ofertan a la vez: ${resp.filter((r) => r.s === 201).length}/40 guardadas en ${ms(dur)}`);
  const guardadas = await p.oferta.count({ where: { propiedad_id: P } });
  ok(guardadas === 40, `Ninguna oferta se perdió ni se duplicó en la base (${guardadas})`);
  const lat = [];
  for (let i = 0; i < 20; i++) { const a = performance.now(); const r = await fetch(`${BASE}/asesor/ofertas`, { headers: { Authorization: `Bearer ${tAsesor}` } }); const j = await r.json(); lat.push(performance.now() - a); if (i === 0) { const g = j.find((x) => x.propiedad.id === P); ok(g && g.ofertas.length === 40 && g.ofertas.every((o, k, a) => k === 0 || a[k - 1].monto >= o.monto), 'El asesor ve las 40 ofertas ordenadas de mayor a menor'); } }
  ok(pct(lat, 95) < 300, `Listado de ofertas del asesor con 40 ofertas: p95 ${ms(pct(lat, 95))}`);

  // Carreras: 8 ofertas distintas de la misma propiedad se aceptan a la vez; solo una puede ganar
  console.log('— Aceptaciones simultáneas (8 contendientes por propiedad) —');
  for (const prop of props.slice(1, 4)) {
    const ids = (await Promise.all(tokens.slice(0, 8).map((t, i) => ofertar(t, prop, 900000 + i * 1000)))).map((r) => r.j.id);
    const dec = await Promise.all(ids.map((id) => fetch(`${BASE}/asesor/ofertas/${id}/decision`, { method: 'POST', headers: { Authorization: `Bearer ${tAsesor}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'ACEPTAR' }) }).then((r) => r.status)));
    const gan = dec.filter((s) => s === 200).length, conf = dec.filter((s) => s === 409).length, mal = dec.filter((s) => s >= 500).length;
    const enBase = await p.oferta.count({ where: { propiedad_id: prop, estatus: 'ACEPTADA' } });
    ok(gan === 1 && conf === 7 && mal === 0 && enBase === 1, `Propiedad ${prop}: 1 aceptada, 7 rechazadas con 409, 0 errores de servidor (base: ${enBase} aceptada)`);
  }
  await p.$disconnect();
  console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo en orden');
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
