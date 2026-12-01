/** Fechas del calendario de la Agenda. Todo en AAAA-MM-DD (sin zona horaria) para que nunca se corra un día. */
const pad = (n: number) => String(n).padStart(2, '0')
const aDate = (f: string) => new Date(`${f}T00:00:00Z`)
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`

export const sumarDias = (f: string, n: number) => {
  const d = aDate(f)
  d.setUTCDate(d.getUTCDate() + n)
  return iso(d)
}
/** «2026-12-05» → «2026-12». */
export const mesDe = (f: string) => f.slice(0, 7)
export const sumarMes = (mes: string, n: number) => {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(Date.UTC(a, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`
}
/** 0 = lunes … 6 = domingo. */
export const diaSemana = (f: string) => (aDate(f).getUTCDay() + 6) % 7
export const lunesDe = (f: string) => sumarDias(f, -diaSemana(f))

/** Los días de la cuadrícula del mes: semanas completas de lunes a domingo (incluye días del mes vecino). */
export function diasCuadricula(mes: string): string[] {
  const [a, m] = mes.split('-').map(Number)
  const primero = `${mes}-01`
  const total = new Date(Date.UTC(a, m, 0)).getUTCDate()
  const semanas = Math.ceil((diaSemana(primero) + total) / 7)
  const inicio = lunesDe(primero)
  return Array.from({ length: semanas * 7 }, (_, i) => sumarDias(inicio, i))
}
export const rangoCuadricula = (mes: string) => {
  const d = diasCuadricula(mes)
  return { desde: d[0], hasta: d[d.length - 1] }
}

export const nombreMes = (mes: string) => {
  const t = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(aDate(`${mes}-01`))
  return t.charAt(0).toUpperCase() + t.slice(1)
}
export const diaCorto = (f: string) => new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(aDate(f))
export const numeroDia = (f: string) => Number(f.slice(8))
export const DIAS_SEMANA = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
