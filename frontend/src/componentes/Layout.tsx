import { Bell, CalendarDays, FileText, HandCoins, House, LogOut, Search, UserRound, Users, ClipboardCheck, BarChart3, Building2, Wallet, type LucideIcon } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { NavLink, Outlet } from 'react-router-dom'
import { api } from '../api'
import { ETIQUETA_ROL, useAuth, type Rol } from '../auth'
import type { Notificacion } from '../tipos'
import { Logo } from './ui'

type Enlace = { a: string; texto: string; icono: LucideIcon }
const INICIO: Enlace = { a: '/', texto: 'Inicio', icono: House }
const AVISOS: Enlace = { a: '/notificaciones', texto: 'Avisos', icono: Bell }

const ENLACES: Partial<Record<Rol, Enlace[]>> = {
  DUENO_CLIENTE: [INICIO, { a: '/propiedades', texto: 'Mis propiedades', icono: Building2 }, { a: '/buscar', texto: 'Buscar', icono: Search }, { a: '/actividad', texto: 'Mi actividad', icono: ClipboardCheck }],
  ASESOR: [INICIO, { a: '/casos', texto: 'Mis casos', icono: Users }, { a: '/interesados', texto: 'Interesados', icono: UserRound }, { a: '/ofertas', texto: 'Ofertas', icono: HandCoins }],
  GERENTE_PLAZA: [INICIO, { a: '/gerente', texto: 'Mi plaza', icono: Building2 }, { a: '/solicitudes', texto: 'Solicitudes', icono: ClipboardCheck }],
  SECRETARIA: [INICIO, { a: '/agenda', texto: 'Agenda', icono: CalendarDays }],
  AREA_LEGAL: [INICIO, { a: '/legal', texto: 'Revisión', icono: FileText }],
  GERENCIA_ADMIN_PROPIEDADES: [INICIO, { a: '/contratos', texto: 'Contratos', icono: FileText }, AVISOS],
  GERENCIA_COMERCIAL: [INICIO, { a: '/reportes', texto: 'Reportes', icono: BarChart3 }, { a: '/comisiones', texto: 'Comisiones', icono: Wallet }, AVISOS],
  DIRECCION_GENERAL: [INICIO, { a: '/reportes/direccion', texto: 'Reportes', icono: BarChart3 }, { a: '/comisiones/consulta', texto: 'Comisiones', icono: Wallet }],
}

const base = 'inline-flex min-h-11 shrink-0 items-center gap-3 whitespace-nowrap rounded-xl px-3 text-base font-medium transition-colors'
const clase = ({ isActive }: { isActive: boolean }) =>
  `${base} ${isActive ? 'bg-marca-700 text-white shadow-sm' : 'text-suave hover:bg-marca-50 hover:text-marca-800'}`

export function Layout() {
  const { usuario, salir } = useAuth()
  const { data } = useQuery({ queryKey: ['notificaciones'], queryFn: () => api<{ noLeidas: number; items: Notificacion[] }>('/notificaciones'), refetchInterval: 60_000 })
  if (!usuario) return null
  const enlaces = ENLACES[usuario.rol] ?? [INICIO]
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
  const tienenAvisos = enlaces.some((e) => e.a === '/notificaciones')

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_1fr]">
      {/* Barra lateral (escritorio) */}
      <aside className="hidden border-r border-borde bg-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:px-4 lg:py-6">
        <div className="px-2"><Logo /></div>
        <nav aria-label="Principal" className="mt-8 flex flex-1 flex-col gap-1">
          {enlaces.map((e) => <NavLink key={e.a} to={e.a} end={e.a === '/'} className={clase}><e.icono className="size-5" aria-hidden />{e.texto}</NavLink>)}
          {!tienenAvisos && campana}
        </nav>
        <div className="rounded-2xl bg-marca-50 p-3">
          <div className="flex items-center gap-3">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-marca-700 font-bold text-white">{inicial}</span>
            <div className="min-w-0"><p className="truncate text-base font-semibold">{usuario.nombre}</p><p className="truncate text-sm text-suave">{ETIQUETA_ROL[usuario.rol]}</p></div>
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
              {!tienenAvisos && campana}
              <NavLink to="/cuenta" className={clase}><UserRound className="size-5" aria-hidden /><span className="sr-only">Mi cuenta</span></NavLink>
              <button onClick={salir} className={`${base} text-suave hover:bg-marca-50`}><LogOut className="size-5" aria-hidden /><span className="sr-only">Salir</span></button>
            </div>
            <nav aria-label="Principal" className="flex w-full gap-1 overflow-x-auto pb-1">
              {enlaces.map((e) => <NavLink key={e.a} to={e.a} end={e.a === '/'} className={clase}><e.icono className="size-5" aria-hidden />{e.texto}</NavLink>)}
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8 pb-20 lg:px-10 lg:py-10"><Outlet /></main>
      </div>
    </div>
  )
}
