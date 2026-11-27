const B = process.env.BASE ?? 'http://localhost:3000';
const ORIGEN = 'http://localhost:5173';
let fallos = 0; const ok = (c, m, extra = '') => { console.log(`${c ? '✔' : '✘'} ${m}${extra ? ' ' + extra : ''}`); if (!c) fallos++; };
const json = (b) => ({ 'Content-Type': 'application/json' });

// 1. Cabeceras de seguridad
let r = await fetch(`${B}/api/catalogo`, { headers: { Origin: ORIGEN } });
const h = (n) => r.headers.get(n);
ok(h('x-content-type-options') === 'nosniff', 'X-Content-Type-Options: nosniff');
ok(!!h('strict-transport-security'), 'Strict-Transport-Security presente');
ok(!!h('content-security-policy'), 'Content-Security-Policy presente');
ok(!!h('x-frame-options') || /frame-ancestors/.test(h('content-security-policy') ?? ''), 'Protección contra clickjacking');
ok(!h('x-powered-by'), 'No revela X-Powered-By');
ok(h('referrer-policy') === 'no-referrer', 'Referrer-Policy: no-referrer');

// 2. CORS
ok(h('access-control-allow-origin') === ORIGEN && h('access-control-allow-credentials') === 'true', 'CORS acepta solo el origen de la aplicación');
r = await fetch(`${B}/api/catalogo`, { headers: { Origin: 'https://sitio-malicioso.example' } });
ok(r.headers.get('access-control-allow-origin') !== 'https://sitio-malicioso.example' && r.headers.get('access-control-allow-origin') === ORIGEN, 'CORS NO acepta un origen ajeno (responde con el origen fijo de la app, que el navegador ajeno no puede usar)');
r = await fetch(`${B}/api/catalogo`, { method: 'OPTIONS', headers: { Origin: 'https://sitio-malicioso.example', 'Access-Control-Request-Method': 'GET' } });
ok(r.headers.get('access-control-allow-origin') !== 'https://sitio-malicioso.example', 'Preflight de origen ajeno no se autoriza');

// 3. Errores sin fuga de información interna
r = await fetch(`${B}/api/auth/login`, { method: 'POST', headers: json(), body: '{"correo": ' });
let t = await r.text();
ok(r.status === 400 && !/at |node_modules|\/Users\//.test(t), `JSON mal formado → 400 sin rastro interno`);
r = await fetch(`${B}/api/ruta/que/no/existe`);
t = await r.text();
ok(r.status === 404 && !/at |node_modules|\/Users\//.test(t), `Ruta inexistente → 404 sin rastro interno`);
r = await fetch(`${B}/api/auth/login`, { method: 'POST', headers: json(), body: JSON.stringify({ correo: 'x'.repeat(200000) }) });
ok(r.status === 413, `Cuerpo de 200 KB rechazado (${r.status})`);
r = await fetch(`${B}/api/catalogo/abc`, { headers: { Authorization: 'Bearer x' } });
ok(r.status === 401, `Parámetro no numérico sin sesión → 401 (${r.status})`);

// Cuenta desechable (no toca las cuentas de demostración)
const correo = `seguridad${Date.now()}@sagi.test`;
r = await fetch(`${B}/api/auth/registro`, { method: 'POST', headers: json(), body: JSON.stringify({ nombre: 'Prueba Seguridad', correo, telefono: '6670000000', contrasena: 'Sagi#Demo2026' }) });
const reg = await r.json();
const cookie = r.headers.getSetCookie().find((c) => c.startsWith('sagi_refresh='));
ok(r.status === 201 && !!reg.accessToken, 'Registro de una cuenta desechable');
ok(/HttpOnly/i.test(cookie) && /SameSite=Strict/i.test(cookie) && /Path=\/api\/auth/i.test(cookie), 'Cookie de sesión: HttpOnly, SameSite=Strict y ruta limitada');
ok(!/Secure/i.test(cookie), 'Secure solo en producción (esperado en desarrollo)', '— se activa con NODE_ENV=production');
ok(!JSON.stringify(reg).includes('argon2') && !('hash_contrasena' in reg), 'La respuesta no incluye hashes');
const A = { Authorization: `Bearer ${reg.accessToken}` };

// 4. Inyección y entradas hostiles en filtros
for (const q of ["ciudad=' OR 1=1 --", 'ciudad=%27%3B%20DROP%20TABLE%20propiedad%3B--', 'ciudad=%00', 'tipo=CASA%27', 'precioMin=1e999', 'pagina=-1', 'pagina=99999999999999999999']) {
  r = await fetch(`${B}/api/catalogo?${q}`, { headers: A });
  ok([200, 400].includes(r.status), `Filtro hostil «${decodeURIComponent(q).slice(0, 36)}» → ${r.status}`);
}
r = await fetch(`${B}/api/catalogo`, { headers: A });
ok(r.status === 200, 'El catálogo sigue funcionando tras los intentos de inyección');

// 5. Rotación del refresh token y detección de reutilización
const ck = (c) => c.split(';')[0];
r = await fetch(`${B}/api/auth/refresh`, { method: 'POST', headers: { Cookie: ck(cookie) } });
const rot = await r.json(); const cookie2 = r.headers.getSetCookie().find((c) => c.startsWith('sagi_refresh='));
ok(r.status === 200 && !!rot.accessToken && ck(cookie2) !== ck(cookie), 'El refresh token rota en cada uso');
r = await fetch(`${B}/api/auth/refresh`, { method: 'POST', headers: { Cookie: ck(cookie) } });
ok(r.status === 401, `Reusar el token viejo se rechaza (${r.status})`);
r = await fetch(`${B}/api/auth/refresh`, { method: 'POST', headers: { Cookie: ck(cookie2) } });
ok(r.status === 401, `…y además cierra TODAS las sesiones del usuario (${r.status})`);
r = await fetch(`${B}/api/auth/refresh`, { method: 'POST' });
ok(r.status === 401, 'Sin cookie no hay sesión');

// 6. Tiempo de respuesta del login: ¿se puede saber si una cuenta existe?
async function medir(correo) {
  const ts = [];
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    const r = await fetch(`${B}/api/auth/login`, { method: 'POST', headers: json(), body: JSON.stringify({ correo, contrasena: 'incorrecta-123' }) });
    // Un 429 (límite de tráfico) responde en ~1 ms y NO mide el login: la medición no sería válida.
    if (r.status !== 401) throw new Error(`Medición no concluyente: el login respondió ${r.status} en vez de 401 (¿cupo de intentos agotado? espera un minuto y repite).`);
    ts.push(performance.now() - t0);
  }
  return ts.reduce((a, b) => a + b) / ts.length;
}
const existe = await medir(correo), noExiste = await medir(`no-existe-${Date.now()}@sagi.test`);
const dif = Math.abs(existe - noExiste);
ok(dif < 40, `Login: misma duración con cuenta existente (${existe.toFixed(0)} ms) y sin ella (${noExiste.toFixed(0)} ms)`);
r = await fetch(`${B}/api/auth/login`, { method: 'POST', headers: json(), body: JSON.stringify({ correo, contrasena: 'incorrecta-123' }) });
const msg1 = (await r.json()).message;
r = await fetch(`${B}/api/auth/login`, { method: 'POST', headers: json(), body: JSON.stringify({ correo: 'otro@sagi.test', contrasena: 'incorrecta-123' }) });
ok(msg1 === (await r.json()).message, 'El mensaje de error es el mismo exista o no la cuenta');

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo en orden');
console.log(JSON.stringify({ cuentaDesechable: correo }));
process.exit(fallos ? 1 : 0);
