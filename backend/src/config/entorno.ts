/**
 * Verifica la configuración antes de arrancar. Un secreto de ejemplo o un origen CORS vacío no deben llegar
 * a producción: es preferible que el servidor no arranque a que arranque inseguro.
 */
const PLACEHOLDER = /cambia_?esto|changeme|secret$/i;

export function validarEntorno(env: NodeJS.ProcessEnv = process.env): void {
  const produccion = env.NODE_ENV === 'production';
  const errores: string[] = [];

  if (!env.DATABASE_URL) errores.push('Falta DATABASE_URL.');
  const secreto = env.JWT_SECRET ?? '';
  if (!secreto) errores.push('Falta JWT_SECRET.');
  else if (produccion && secreto.length < 32)
    errores.push('JWT_SECRET debe tener al menos 32 caracteres en producción.');
  else if (produccion && PLACEHOLDER.test(secreto))
    errores.push('JWT_SECRET sigue con el valor de ejemplo.');
  if (!env.APP_URL)
    errores.push(
      'Falta APP_URL: sin ella CORS aceptaría cualquier origen. Pon el dominio de la aplicación.',
    );
  else if (produccion && !/^https:\/\//.test(env.APP_URL))
    errores.push('APP_URL debe usar https:// en producción.');

  if (errores.length)
    throw new Error(`Configuración inválida:\n - ${errores.join('\n - ')}`);
}

/** TRUST_PROXY: cuántos proxies hay delante (ej. 1). Sin él, la IP del cliente sería la del proxy. */
export function confianzaProxy(valor?: string): number | boolean {
  if (!valor) return false;
  if (/^\d+$/.test(valor)) return Number(valor);
  return valor === 'true';
}
