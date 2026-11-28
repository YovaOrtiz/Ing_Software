import { createContext, useContext } from 'react'

/** El rol y sus permisos vienen de la base de datos (tablas rol, permiso, rol_permiso): el menú y las pantallas se arman con ellos. */
export interface Usuario {
  id: number; correo: string; nombre: string
  rol: string; rolNombre: string; rolDescripcion: string | null
  permisos: string[]
}

export interface Ctx {
  usuario: Usuario | null
  cargando: boolean
  entrar: (correo: string, contrasena: string) => Promise<void>
  registrar: (d: { nombre: string; correo: string; telefono: string; contrasena: string }) => Promise<void>
  salir: () => Promise<void>
  /** ¿El rol de esta persona tiene este permiso? */
  tiene: (permiso: string) => boolean
}

/** Contexto y hook de la sesión. El proveedor (AuthProvider) está en auth.tsx. */
export const AuthCtx = createContext<Ctx | null>(null)

export const useAuth = () => {
  const c = useContext(AuthCtx)
  if (!c) throw new Error('useAuth fuera de AuthProvider')
  return c
}
