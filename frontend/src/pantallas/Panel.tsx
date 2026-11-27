import { Building2, CalendarDays, ClipboardCheck, FileCheck2, HandCoins, Home, Search, UserCheck, Users, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ETIQUETA_ROL, useAuth, type Rol } from '../auth'
import { Insignia, Tarjeta } from '../componentes/ui'

interface Opcion { icono: LucideIcon; titulo: string; texto: string; a?: string }

const PANELES: Record<Rol, { saludo: string; opciones: Opcion[] }> = {
  DUENO_CLIENTE: { saludo: '¿Qué quieres hacer hoy?', opciones: [
    { icono: Home, titulo: 'Vender o rentar mi propiedad', texto: 'Cuéntanos de tu propiedad y un asesor te acompañará en todo el proceso.', a: '/propiedades/nueva' },
    { icono: ClipboardCheck, titulo: 'Ver cómo van mis propiedades', texto: 'Consulta en qué paso está cada una y quién es tu asesor.', a: '/propiedades' },
    { icono: Search, titulo: 'Buscar una propiedad', texto: 'Explora casas y departamentos en venta o renta y contacta a un asesor.', a: '/buscar' },
  ] },
  ASESOR: { saludo: 'Esto es lo que sigue', opciones: [
    { icono: Users, titulo: 'Mis casos', texto: 'Las propiedades que te asignaron y los datos de contacto de cada dueño.', a: '/casos' },
    { icono: HandCoins, titulo: 'Ofertas y formalización', texto: 'Transmite las ofertas al dueño, registra su respuesta y cierra la operación.', a: '/ofertas' },
    { icono: UserCheck, titulo: 'Clientes interesados', texto: 'Personas que pidieron contacto por tus propiedades.', a: '/interesados' },
    { icono: CalendarDays, titulo: 'Mis próximas visitas', texto: 'Tus citas de valoración, sin traslapes, junto a tus casos.', a: '/casos' },
  ] },
  GERENTE_PLAZA: { saludo: 'Tu plaza', opciones: [
    { icono: ClipboardCheck, titulo: 'Solicitudes por asignar y avance de la plaza', texto: 'Asigna un asesor a cada solicitud y revisa el estatus de todas las propiedades.', a: '/gerente' },
    { icono: UserCheck, titulo: 'Solicitudes de clientes', texto: 'Confirma qué asesor atiende a cada cliente interesado.', a: '/solicitudes' },
  ] },
  SECRETARIA: { saludo: 'Tu agenda', opciones: [{ icono: CalendarDays, titulo: 'Agenda de asesores', texto: 'Agenda visitas y confirma con los clientes.', a: '/agenda' }] },
  AREA_LEGAL: { saludo: 'Documentos por revisar', opciones: [{ icono: FileCheck2, titulo: 'Revisión documental', texto: 'Aprueba o rechaza la documentación legal de las propiedades.', a: '/legal' }] },
  GERENCIA_COMERCIAL: { saludo: 'Avisos', opciones: [{ icono: Building2, titulo: 'Escalamientos', texto: 'Los casos que requieren tu decisión llegan a tus avisos.', a: '/notificaciones' },
    { icono: Building2, titulo: 'Reportes', texto: 'Propiedades, operaciones, ingresos y lo que requiere atención.', a: '/reportes' },
    { icono: HandCoins, titulo: 'Porcentajes de comisión', texto: 'Define lo que gana el asesor y SAGI en cada operación.', a: '/comisiones' }] },
  GERENCIA_ADMIN_PROPIEDADES: { saludo: 'Avisos', opciones: [{ icono: Building2, titulo: 'Rentas con administración', texto: 'Contratos que SAGI administra, sus cobros mensuales y los pagos atrasados.', a: '/contratos' }] },
  DIRECCION_GENERAL: { saludo: 'Resumen', opciones: [{ icono: Building2, titulo: 'Reportes', texto: 'Propiedades, operaciones, ingresos y lo que requiere atención.', a: '/reportes/direccion' },
    { icono: HandCoins, titulo: 'Porcentajes de comisión', texto: 'Consulta los porcentajes vigentes y su historial.', a: '/comisiones/consulta' }] },
}

export function Panel() {
  const { usuario } = useAuth()
  if (!usuario) return null
  const panel = PANELES[usuario.rol]
  return (
    <>
      <section className="rounded-3xl bg-linear-to-br from-marca-800 to-marca-600 p-6 text-white shadow-elevada sm:p-8">
        <p className="text-base font-medium text-marca-100">{ETIQUETA_ROL[usuario.rol]}</p>
        <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Hola, {usuario.nombre.split(' ')[0]}</h1>
        <p className="mt-2 text-lg text-marca-100">{panel.saludo}</p>
      </section>
      <h2 className="sr-only">Accesos</h2>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {panel.opciones.map(({ icono: Icono, titulo, texto, a }) => {
          const cuerpo = (
            <Tarjeta className={`h-full ${a ? 'elevar' : ''}`}>
              <span className="grid size-12 place-items-center rounded-xl bg-marca-50 text-marca-700"><Icono className="size-6" aria-hidden /></span>
              <h3 className="mt-4 text-lg font-semibold">{titulo}</h3>
              <p className="mt-1 text-base text-suave">{texto}</p>
              {!a && <div className="mt-3"><Insignia tono="marca">Disponible próximamente</Insignia></div>}
            </Tarjeta>
          )
          return a ? <Link key={titulo} to={a} className="block rounded-2xl">{cuerpo}</Link> : <div key={titulo}>{cuerpo}</div>
        })}
      </div>
    </>
  )
}
