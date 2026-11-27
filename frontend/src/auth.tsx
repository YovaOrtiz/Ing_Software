import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, fijarToken, renovarSesion } from './api'

export type Rol =
  | 'DUENO_CLIENTE' | 'ASESOR' | 'GERENTE_PLAZA' | 'SECRETARIA' | 'AREA_LEGAL'
  | 'GERENCIA_COMERCIAL' | 'GERENCIA_ADMIN_PROPIEDADES' | 'DIRECCION_GENERAL'

export interface Usuario { id: number; correo: string; rol: Rol; nombre: string }

interface Ctx {
  usuario: Usuario | null
  cargando: boolean
  entrar: (correo: string, contrasena: string) => Promise<void>
  registrar: (d: { nombre: string; correo: string; telefono: string; contrasena: string }) => Promise<void>
  salir: () => Promise<void>
}

const AuthCtx = createContext<Ctx | null>(null)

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
    entrar: (correo, contrasena) => abrir('/auth/login', { correo, contrasena }),
    registrar: (d) => abrir('/auth/registro', d),
    salir: async () => { await api('/auth/logout', { method: 'POST' }).catch(() => {}); fijarToken(null); marca.quitar(); setUsuario(null) },
  }
  return <AuthCtx.Provider value={valor}>{children}</AuthCtx.Provider>
}

export const useAuth = () => {
  const c = useContext(AuthCtx)
  if (!c) throw new Error('useAuth fuera de AuthProvider')
  return c
}

export const ETIQUETA_ROL: Record<Rol, string> = {
  DUENO_CLIENTE: 'Dueño / Cliente',
  ASESOR: 'Asesor inmobiliario',
  GERENTE_PLAZA: 'Gerente de plaza',
  SECRETARIA: 'Secretaria',
  AREA_LEGAL: 'Área Legal',
  GERENCIA_COMERCIAL: 'Gerencia Comercial',
  GERENCIA_ADMIN_PROPIEDADES: 'Gerencia de Administración de Propiedades',
  DIRECCION_GENERAL: 'Dirección General',
}
