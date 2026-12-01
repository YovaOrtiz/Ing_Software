import { Building2, CalendarDays, ClipboardCheck, FileCheck2, HandCoins, Home, MapPinOff, Search, UserCheck, Users, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../useAuth'
import { Tarjeta } from '../componentes/ui'

interface Opcion { icono: LucideIcon; titulo: string; texto: string; a: string; permiso: string; ocultaSi?: string }

/** Tarjetas del inicio. Cada una aparece si el rol de la persona tiene su permiso (tabla rol_permiso). */
const OPCIONES: Opcion[] = [
  { icono: Home, titulo: 'Vender o rentar mi propiedad', texto: 'Cuéntanos de tu propiedad y un asesor te acompañará en todo el proceso.', a: '/propiedades/nueva', permiso: 'propiedades.registrar' },
  { icono: ClipboardCheck, titulo: 'Ver cómo van mis propiedades', texto: 'Consulta en qué paso está cada una y quién es tu asesor.', a: '/propiedades', permiso: 'propiedades.registrar' },
  { icono: Search, titulo: 'Buscar una propiedad', texto: 'Explora casas y departamentos en venta o renta y contacta a un asesor.', a: '/buscar', permiso: 'catalogo.consultar' },
  { icono: Users, titulo: 'Mis casos', texto: 'Las propiedades que te asignaron y los datos de contacto de cada dueño.', a: '/casos', permiso: 'casos.atender' },
  { icono: HandCoins, titulo: 'Ofertas y formalización', texto: 'Transmite las ofertas al dueño, registra su respuesta y cierra la operación.', a: '/ofertas', permiso: 'ofertas.gestionar' },
  { icono: UserCheck, titulo: 'Clientes interesados', texto: 'Personas que pidieron contacto por tus propiedades.', a: '/interesados', permiso: 'interesados.atender' },
  { icono: CalendarDays, titulo: 'Mis próximas visitas', texto: 'Tus citas de valoración, sin traslapes, junto a tus casos.', a: '/casos', permiso: 'casos.atender' },
  { icono: ClipboardCheck, titulo: 'Solicitudes por asignar y avance de la plaza', texto: 'Asigna un asesor a cada solicitud y revisa el estatus de todas las propiedades.', a: '/gerente', permiso: 'plaza.administrar' },
  { icono: UserCheck, titulo: 'Solicitudes de clientes', texto: 'Supervisa a los clientes que piden contacto en tu plaza y reasigna al asesor si hace falta.', a: '/solicitudes', permiso: 'solicitudes.confirmar' },
  { icono: CalendarDays, titulo: 'Agenda de asesores', texto: 'Agenda las visitas de valoración y las de los clientes que piden conocer una propiedad.', a: '/agenda', permiso: 'agenda.gestionar' },
  { icono: FileCheck2, titulo: 'Revisión documental', texto: 'Aprueba o rechaza la documentación legal de las propiedades.', a: '/legal', permiso: 'legal.revisar' },
  { icono: Building2, titulo: 'Rentas con administración', texto: 'Contratos que SAGI administra, sus cobros mensuales y los pagos atrasados.', a: '/contratos', permiso: 'contratos.administrar' },
  { icono: MapPinOff, titulo: 'Solicitudes sin plaza', texto: 'Propiedades registradas en ciudades donde aún no tenemos oficina: recházalas con aviso al dueño o asígnalas a una plaza.', a: '/sin-plaza', permiso: 'plazas.resolver' },
  { icono: Building2, titulo: 'Reportes', texto: 'Propiedades, operaciones, ingresos y lo que requiere atención.', a: '/reportes', permiso: 'reportes.ver' },
  { icono: HandCoins, titulo: 'Porcentajes de comisión', texto: 'Define lo que gana el asesor y SAGI en cada operación.', a: '/comisiones', permiso: 'comisiones.definir' },
  { icono: HandCoins, titulo: 'Porcentajes de comisión', texto: 'Consulta los porcentajes vigentes y su historial.', a: '/comisiones', permiso: 'comisiones.consultar', ocultaSi: 'comisiones.definir' },
]

export function Panel() {
  const { usuario, tiene } = useAuth()
  if (!usuario) return null
  const opciones = OPCIONES.filter((o) => tiene(o.permiso) && !(o.ocultaSi && tiene(o.ocultaSi)))
  return (
    <>
      <section className="rounded-3xl bg-linear-to-br from-marca-800 to-marca-600 p-6 text-white shadow-elevada sm:p-8">
        <p className="text-base font-medium text-marca-100">{usuario.rolNombre}</p>
        <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Hola, {usuario.nombre.split(' ')[0]}</h1>
        <p className="mt-2 text-lg text-marca-100">{usuario.rolDescripcion ?? '¿Qué quieres hacer hoy?'}</p>
      </section>
      <h2 className="sr-only">Accesos</h2>
      {opciones.length === 0 && <p className="mt-6 text-base text-suave">Tu rol aún no tiene pantallas asignadas. Pide a un administrador que le agregue permisos.</p>}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {opciones.map(({ icono: Icono, titulo, texto, a }) => (
          <Link key={a + titulo} to={a} className="block rounded-2xl">
            <Tarjeta className="elevar h-full">
              <span className="grid size-12 place-items-center rounded-xl bg-marca-50 text-marca-700"><Icono className="size-6" aria-hidden /></span>
              <h3 className="mt-4 text-lg font-semibold">{titulo}</h3>
              <p className="mt-1 text-base text-suave">{texto}</p>
            </Tarjeta>
          </Link>
        ))}
      </div>
    </>
  )
}
