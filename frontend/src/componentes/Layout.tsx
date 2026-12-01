import { Suspense } from 'react'
import { Bell, CalendarDays, FileText, HandCoins, House, LogOut, Search, UserRound, Users, ClipboardCheck, BarChart3, Building2, Wallet, MapPinOff, type LucideIcon } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { NavLink, Outlet } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../useAuth'
import type { Notificacion } from '../tipos'
import { Cargando, Logo } from './ui'

type Enlace = { a: string; texto: string; icono: LucideIcon; permiso?: string }
const INICIO: Enlace = { a: '/', texto: 'Inicio', icono: House }

/** Todos los enlaces posibles. A cada persona se le muestran solo los de los permisos de su rol (tabla rol_permiso). */
const ENLACES: Enlace[] = [
  INICIO,
  { a: '/propiedades', texto: 'Mis propiedades', icono: Building2, permiso: 'propiedades.registrar' },
  { a: '/buscar', texto: 'Buscar', icono: Search, permiso: 'catalogo.consultar' },
  { a: '/actividad', texto: 'Mi actividad', icono: ClipboardCheck, permiso: 'catalogo.consultar' },
  { a: '/casos', texto: 'Mis casos', icono: Users, permiso: 'casos.atender' },
  { a: '/interesados', texto: 'Interesados', icono: UserRound, permiso: 'interesados.atender' },
  { a: '/ofertas', texto: 'Ofertas', icono: HandCoins, permiso: 'ofertas.gestionar' },
  { a: '/gerente', texto: 'Mi plaza', icono: Building2, permiso: 'plaza.administrar' },
  { a: '/solicitudes', texto: 'Solicitudes', icono: ClipboardCheck, permiso: 'solicitudes.confirmar' },
  { a: '/sin-plaza', texto: 'Sin plaza', icono: MapPinOff, permiso: 'plazas.resolver' },
  { a: '/agenda', texto: 'Agenda', icono: CalendarDays, permiso: 'agenda.gestionar' },
  { a: '/legal', texto: 'Revisión', icono: FileText, permiso: 'legal.revisar' },
  { a: '/contratos', texto: 'Contratos', icono: FileText, permiso: 'contratos.administrar' },
  { a: '/reportes', texto: 'Reportes', icono: BarChart3, permiso: 'reportes.ver' },
  { a: '/comisiones', texto: 'Comisiones', icono: Wallet, permiso: 'comisiones.consultar' },
]

const base = 'inline-flex min-h-11 shrink-0 items-center gap-3 whitespace-nowrap rounded-xl px-3 text-base font-medium transition-colors'
const clase = ({ isActive }: { isActive: boolean }) =>
  `${base} ${isActive ? 'bg-marca-700 text-white shadow-sm' : 'text-suave hover:bg-marca-50 hover:text-marca-800'}`

export function Layout() {
  const { usuario, salir, tiene } = useAuth()
  const { data } = useQuery({ queryKey: ['notificaciones'], queryFn: () => api<{ noLeidas: number; items: Notificacion[] }>('/notificaciones'), refetchInterval: 60_000 })
  if (!usuario) return null
  const enlaces = ENLACES.filter((e) => !e.permiso || tiene(e.permiso))
  const n = data?.noLeidas ?? 0
  const inicial = usuario.nombre.trim().charAt(0).toUpperCase()

  const campana = (
    <NavLink to="/notificaciones" className={clase}>
      <span className="relative"><Bell className="size-5" aria-hidden />
        {n > 0 && <span className="absolute -right-2 -top-2 grid min-w-5 place-items-center rounded-full bg-acento px-1 text-xs font-bold text-white"><span aria-hidden>{n > 9 ? '9+' : n}</span></span>}
      </span>
      <span className="hidden lg:inline">Avisos</span><span className="sr-only lg:hidden">Avisos</span>{n > 0 && <span className="sr-only">, {n} sin leer</span>}
    </NavLink>
  )

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_1fr]">
      {/* Barra lateral (escritorio) */}
      <aside className="hidden border-r border-borde bg-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:px-4 lg:py-6">
        <div className="px-2"><Logo /></div>
        <nav aria-label="Principal" className="mt-8 flex flex-1 flex-col gap-1">
          {enlaces.map((e) => <NavLink key={e.a} to={e.a} end={e.a === '/'} className={clase}><e.icono className="size-5" aria-hidden />{e.texto}</NavLink>)}
          {campana}
        </nav>
        <div className="rounded-2xl bg-marca-50 p-3">
          <div className="flex items-center gap-3">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-marca-700 font-bold text-white">{inicial}</span>
            <div className="min-w-0"><p className="truncate text-base font-semibold">{usuario.nombre}</p><p className="truncate text-sm text-suave">{usuario.rolNombre}</p></div>
          </div>
          <div className="mt-2 flex flex-col gap-1">
            <NavLink to="/cuenta" className={`${base} justify-start text-suave hover:bg-white`}><UserRound className="size-5" aria-hidden />Mi cuenta</NavLink>
            <button onClick={salir} className={`${base} justify-start text-suave hover:bg-white`}><LogOut className="size-5" aria-hidden />Salir</button>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Barra superior (celular y tableta) */}
        <header className="sticky top-0 z-10 border-b border-borde bg-white/90 backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2">
            <Logo />
            <div className="flex items-center gap-1">
              {campana}
              <NavLink to="/cuenta" className={clase}><UserRound className="size-5" aria-hidden /><span className="sr-only">Mi cuenta</span></NavLink>
              <button onClick={salir} className={`${base} text-suave hover:bg-marca-50`}><LogOut className="size-5" aria-hidden /><span className="sr-only">Salir</span></button>
            </div>
            <nav aria-label="Principal" className="flex w-full gap-1 overflow-x-auto pb-1">
              {enlaces.map((e) => <NavLink key={e.a} to={e.a} end={e.a === '/'} className={clase}><e.icono className="size-5" aria-hidden />{e.texto}</NavLink>)}
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8 pb-20 lg:px-10 lg:py-10"><Suspense fallback={<Cargando />}><Outlet /></Suspense></main>
      </div>
    </div>
  )
}
