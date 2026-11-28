import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, fijarToken, renovarSesion } from './api'
import { AuthCtx, type Ctx, type Usuario } from './useAuth'

/**
 * La cookie de sesión es httpOnly (el navegador no deja leerla), así que no se puede saber si hay sesión sin
 * preguntarle al servidor. Esta marca solo recuerda «hubo sesión» (no guarda ni token ni datos) para no pedir
 * una renovación —que responde 401— a cada visitante anónimo. Si el almacenamiento no está disponible,
 * se asume que sí y se intenta renovar como antes.
 */
const MARCA = 'sagi_sesion'
const marca = {
  hay: () => { try { return localStorage.getItem(MARCA) === '1' } catch { return true } },
  poner: () => { try { localStorage.setItem(MARCA, '1') } catch { /* sin almacenamiento: no pasa nada */ } },
  quitar: () => { try { localStorage.removeItem(MARCA) } catch { /* idem */ } },
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [cargando, setCargando] = useState(true)

  const cargarPerfil = useCallback(async () => setUsuario(await api<Usuario>('/auth/yo')), [])

  useEffect(() => {
    (async () => {
      if (marca.hay()) {
        if (await renovarSesion()) await cargarPerfil().catch(() => setUsuario(null))
        else marca.quitar()
      }
      setCargando(false)
    })()
  }, [cargarPerfil])

  const abrir = async (ruta: string, cuerpo: object) => {
    const r = await api<{ accessToken: string }>(ruta, { method: 'POST', body: JSON.stringify(cuerpo) })
    fijarToken(r.accessToken)
    marca.poner()
    await cargarPerfil()
  }

  const valor: Ctx = {
    usuario, cargando,
    tiene: (permiso) => !!usuario?.permisos.includes(permiso),
    entrar: (correo, contrasena) => abrir('/auth/login', { correo, contrasena }),
    registrar: (d) => abrir('/auth/registro', d),
    salir: async () => { await api('/auth/logout', { method: 'POST' }).catch(() => {}); fijarToken(null); marca.quitar(); setUsuario(null) },
  }
  return <AuthCtx.Provider value={valor}>{children}</AuthCtx.Provider>
}
