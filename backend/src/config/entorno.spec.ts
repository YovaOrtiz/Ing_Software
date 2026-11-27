import { confianzaProxy, validarEntorno } from './entorno';

const base = {
  DATABASE_URL: 'mysql://x',
  JWT_SECRET: 'a'.repeat(40),
  APP_URL: 'https://sagi.credix.mx',
};

describe('validarEntorno', () => {
  it('acepta una configuración completa de producción', () => {
    expect(() =>
      validarEntorno({ ...base, NODE_ENV: 'production' }),
    ).not.toThrow();
  });
  it('en desarrollo permite http y secretos cortos', () => {
    expect(() =>
      validarEntorno({
        ...base,
        JWT_SECRET: 'corto',
        APP_URL: 'http://localhost:5173',
      }),
    ).not.toThrow();
  });
  it('exige APP_URL: sin ella CORS quedaría abierto', () => {
    expect(() => validarEntorno({ ...base, APP_URL: '' })).toThrow(/APP_URL/);
  });
  it('en producción rechaza secretos cortos o de ejemplo', () => {
    expect(() =>
      validarEntorno({ ...base, NODE_ENV: 'production', JWT_SECRET: 'corto' }),
    ).toThrow(/32 caracteres/);
    expect(() =>
      validarEntorno({
        ...base,
        NODE_ENV: 'production',
        JWT_SECRET: 'cambia_esto'.padEnd(40, 'x'),
      }),
    ).toThrow(/ejemplo/);
  });
  it('en producción exige https', () => {
    expect(() =>
      validarEntorno({
        ...base,
        NODE_ENV: 'production',
        APP_URL: 'http://sagi.mx',
      }),
    ).toThrow(/https/);
  });
  it('exige base de datos y secreto JWT', () => {
    expect(() => validarEntorno({ APP_URL: 'http://x' })).toThrow(
      /DATABASE_URL[\s\S]*JWT_SECRET/,
    );
  });
  it('junta todos los errores en un solo mensaje', () => {
    expect(() => validarEntorno({})).toThrow(
      /DATABASE_URL[\s\S]*JWT_SECRET[\s\S]*APP_URL/,
    );
  });
});

describe('confianzaProxy', () => {
  it('sin valor no confía en ningún proxy', () =>
    expect(confianzaProxy()).toBe(false));
  it('un número indica cuántos proxies hay', () =>
    expect(confianzaProxy('1')).toBe(1));
  it('"true" confía en todos', () => expect(confianzaProxy('true')).toBe(true));
  it('cualquier otro texto no confía', () =>
    expect(confianzaProxy('loquesea')).toBe(false));
});
