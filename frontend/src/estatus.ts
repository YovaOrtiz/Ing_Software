import type { Estatus, TipoInmueble, TipoOperacion } from './tipos'

/** Lo que ve la persona (Dueño/Cliente): sin términos internos. */
export const TEXTO_ESTATUS: Record<Estatus, string> = {
  REGISTRADA: 'Recibimos tu propiedad',
  ASIGNADA: 'Ya tienes asesor',
  VALORADA: 'Valoración lista',
  EN_PAUSA: 'En pausa',
  PUBLICADA: 'Publicada',
  EN_NEGOCIACION: 'En negociación',
  VENDIDA: 'Vendida',
  RENTADA: 'Rentada',
  CANCELADA: 'Cancelada',
  RECHAZADA: 'Rechazada',
}

/** Lo que ve el personal de SAGI. */
export const TEXTO_ESTATUS_INTERNO: Record<Estatus, string> = {
  REGISTRADA: 'Por asignar', ASIGNADA: 'Asignada', VALORADA: 'Valorada', EN_PAUSA: 'En pausa', PUBLICADA: 'Publicada',
  EN_NEGOCIACION: 'En negociación', VENDIDA: 'Vendida', RENTADA: 'Rentada', CANCELADA: 'Cancelada', RECHAZADA: 'Rechazada',
}

export const PASOS: { clave: Estatus[]; titulo: string }[] = [
  { clave: ['REGISTRADA'], titulo: 'Recibida' },
  { clave: ['ASIGNADA'], titulo: 'Con asesor' },
  { clave: ['VALORADA'], titulo: 'Valorada' },
  { clave: ['PUBLICADA'], titulo: 'Publicada' },
  { clave: ['EN_NEGOCIACION'], titulo: 'Negociación' },
  { clave: ['VENDIDA', 'RENTADA'], titulo: 'Concluida' },
]

/** Paso actual de la línea de tiempo; si está en pausa, se usa el estatus previo a la pausa. */
export function pasoActual(estatus: Estatus, historial: { estatus_anterior: string | null; estatus_nuevo: string }[]): number {
  let e: string = estatus
  if (e === 'EN_PAUSA') e = [...historial].reverse().find((h) => h.estatus_nuevo === 'EN_PAUSA')?.estatus_anterior ?? 'REGISTRADA'
  return Math.max(0, PASOS.findIndex((p) => p.clave.includes(e as Estatus)))
}

export const TEXTO_INMUEBLE: Record<TipoInmueble, string> = {
  CASA: 'Casa', DEPARTAMENTO: 'Departamento', TERRENO: 'Terreno', LOCAL: 'Local comercial', OFICINA: 'Oficina', BODEGA: 'Bodega',
}
export const TEXTO_OPERACION: Record<TipoOperacion, string> = { VENTA: 'En venta', RENTA: 'En renta' }

/** Por qué el Gerente cambia de asesor una propiedad (información interna: no la ve el dueño). */
export const MOTIVOS_REASIGNACION: Record<string, string> = {
  VACACIONES: 'Vacaciones', INCAPACIDAD: 'Incapacidad', PERMISO: 'Permiso o ausencia',
  CARGA_TRABAJO: 'Exceso de carga de trabajo', BAJA: 'Baja o salida del asesor', OTRO: 'Otro motivo',
}

export const dinero = (v: string | number | null) =>
  v == null ? null : new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(Number(v))

export const fecha = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso))

export function hace(iso: string): string {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 36e5)
  if (h < 1) return 'hace unos minutos'
  if (h < 24) return `hace ${h} h`
  const d = Math.floor(h / 24)
  return `hace ${d} ${d === 1 ? 'día' : 'días'}`
}

export const DOCS_PROPIEDAD: { tipo: string; nombre: string; requerido: boolean }[] = [
  { tipo: 'ESCRITURA', nombre: 'Escritura', requerido: true },
  { tipo: 'PREDIAL', nombre: 'Predial al corriente', requerido: true },
  { tipo: 'CERTIFICADO_GRAVAMEN', nombre: 'Certificado de libertad de gravamen', requerido: true },
  { tipo: 'OTRO', nombre: 'Otro documento', requerido: false },
]

export const TEXTO_VISITA: Record<string, string> = {
  PROGRAMADA: 'Por confirmar', CONFIRMADA: 'Confirmada', REPROGRAMADA: 'Reprogramada', REALIZADA: 'Realizada', CANCELADA: 'Cancelada',
}

/** Bloques de 30 minutos de 8:00 a 19:00 (RF-14). */
export const HORAS_VISITA = Array.from({ length: 23 }, (_, i) => {
  const m = 8 * 60 + i * 30
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 === 0 ? '00' : '30'}`
})

/** Fecha de hoy en formato AAAA-MM-DD, en la zona del navegador. */
export const hoyISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const fechaLarga = (f: string) =>
  new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${f}T00:00:00Z`))

export const TEXTO_ESTADO_SOLICITUD: Record<string, string> = {
  EN_REVISION: 'En revisión',
  ASESOR_ASIGNADO: 'Un asesor te va a contactar',
  ATENDIDA: 'Tu asesor ya te contactó',
  CERRADA: 'Cerrada',
}

/** Monto principal de la tarjeta: precio si se vende, renta mensual si se renta. */
export const montoTexto = (p: { tipo_operacion: TipoOperacion; precio: number | null; monto_renta: number | null }) =>
  p.tipo_operacion === 'VENTA' ? dinero(p.precio) : p.monto_renta != null ? `${dinero(p.monto_renta)} al mes` : null

export const TEXTO_OFERTA_CLIENTE: Record<string, string> = {
  PENDIENTE: 'Esperando respuesta del dueño',
  CONTRAOFERTA: 'El dueño te hizo una contraoferta',
  ACEPTADA: 'Oferta aceptada',
  RECHAZADA: 'No fue aceptada',
  DESISTIDA: 'Desististe',
}
export const TEXTO_OPERACION_ESTATUS: Record<string, string> = {
  EN_PROCESO: 'Formalización en proceso', FORMALIZADA: 'Formalizada', CANCELADA: 'Cancelada', POSPUESTA: 'Cierre pospuesto',
}
export const DOCS_OFERTA: Record<string, string> = {
  IDENTIFICACION: 'Identificación oficial',
  COMPROBANTE_INGRESOS: 'Comprobante de ingresos',
  REFERENCIA: 'Referencia',
  AVAL: 'Aval (opcional)',
  OTRO: 'Otro documento (opcional)',
}

export const TEXTO_CREDITO: Record<string, string> = {
  ENVIADA: 'Enviada', EN_EVALUACION: 'En evaluación', APROBADA: 'Aprobada', RECHAZADA: 'Rechazada',
}
export const TEXTO_PAGO: Record<string, string> = { PENDIENTE: 'Pendiente', PAGADO: 'Pagado', ATRASADO: 'Atrasado' }

/** AAAA-MM → «nov 2026» */
export const periodoTexto = (p: string) =>
  new Intl.DateTimeFormat('es-MX', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${p}-01T00:00:00Z`))
export const fechaCorta = (f: string) =>
  new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${f}T00:00:00Z`))
