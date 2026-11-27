/** Cliente de la API. El access token vive solo en memoria; el refresh va en cookie httpOnly. */
let accessToken: string | null = null
let renovando: Promise<boolean> | null = null

export const fijarToken = (t: string | null) => { accessToken = t }

export class ErrorApi extends Error {
  estado: number
  constructor(estado: number, mensaje: string) { super(mensaje); this.estado = estado }
}

const mensaje = (cuerpo: unknown, estado: number) => {
  const m = (cuerpo as { message?: string | string[] } | null)?.message
  if (Array.isArray(m)) return m[0]
  if (m) return m
  if (estado >= 500) return 'Algo salió mal de nuestro lado. Inténtalo de nuevo en un momento.'
  return 'No pudimos completar la acción. Inténtalo de nuevo.'
}

async function pedir(ruta: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  // Con FormData el navegador pone el Content-Type (con su boundary); forzar JSON rompería la subida.
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  try {
    return await fetch(`/api${ruta}`, { ...init, headers, credentials: 'include' })
  } catch {
    throw new ErrorApi(0, 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.')
  }
}

export async function renovarSesion(): Promise<boolean> {
  renovando ??= (async () => {
    try {
      const r = await pedir('/auth/refresh', { method: 'POST' })
      if (!r.ok) { fijarToken(null); return false }
      fijarToken((await r.json()).accessToken)
      return true
    } catch { return false } finally { renovando = null }
  })()
  return renovando
}

export async function api<T = unknown>(ruta: string, init: RequestInit = {}): Promise<T> {
  let r = await pedir(ruta, init)
  if (r.status === 401 && !ruta.startsWith('/auth/') && (await renovarSesion())) r = await pedir(ruta, init)
  if (r.status === 204) return undefined as T
  const cuerpo = await r.json().catch(() => null)
  if (!r.ok) throw new ErrorApi(r.status, mensaje(cuerpo, r.status))
  return cuerpo as T
}

/** Descarga un archivo protegido (el token va en el encabezado, no en la URL) y devuelve una URL temporal para mostrarlo. */
export async function archivoProtegido(ruta: string): Promise<{ url: string; tipo: string }> {
  let r = await pedir(ruta)
  if (r.status === 401 && (await renovarSesion())) r = await pedir(ruta)
  if (!r.ok) throw new ErrorApi(r.status, 'No pudimos abrir el archivo.')
  const blob = await r.blob()
  return { url: URL.createObjectURL(blob), tipo: blob.type }
}
