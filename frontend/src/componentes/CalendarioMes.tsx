import { ChevronLeft, ChevronRight, ClipboardCheck, UserRound } from 'lucide-react'
import { DIAS_SEMANA, diaCorto, diasCuadricula, lunesDe, mesDe, nombreMes, numeroDia, plural, sumarDias, sumarMes } from '../calendario'
import type { VisitaRango } from '../tipos'

interface Props {
  mes: string; dia: string; hoy: string
  visitas: VisitaRango[]
  /** Con «Todos los asesores» cada visita muestra el nombre de su asesor. */
  todos: boolean
  cargando?: boolean
  onMes: (mes: string) => void
  onDia: (dia: string) => void
}

const cuenta = (vs: VisitaRango[]) => ({
  val: vs.filter((v) => v.motivo === 'VALORACION').length,
  cli: vs.filter((v) => v.motivo === 'VISITA_CLIENTE').length,
})

/** Marca de un tipo de visita: color, ícono y número (y el texto completo para quien no ve el color). */
function Marca({ tipo, n, texto }: { tipo: 'val' | 'cli'; n: number; texto?: boolean }) {
  const val = tipo === 'val'
  const Icono = val ? ClipboardCheck : UserRound
  const nombre = val ? plural(n, 'valoración', 'valoraciones') : plural(n, 'visita de cliente', 'visitas de cliente')
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-bold ring-1 ring-inset ring-black/5 ${val ? 'bg-marca-50 text-marca-800' : 'bg-amber-100 text-amber-900'}`}>
      <Icono className="size-3.5" aria-hidden />
      {texto ? nombre : <><span aria-hidden>{n}</span><span className="sr-only">{nombre}</span></>}
    </span>
  )
}

function Leyenda() {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-suave" aria-label="Cómo leer el calendario">
      <li className="flex items-center gap-1.5"><span className="inline-flex items-center gap-1 rounded-md bg-marca-50 px-1.5 py-0.5 text-xs font-bold text-marca-800 ring-1 ring-inset ring-black/5"><ClipboardCheck className="size-3.5" aria-hidden />1</span>Valoración (con el dueño)</li>
      <li className="flex items-center gap-1.5"><span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-900 ring-1 ring-inset ring-black/5"><UserRound className="size-3.5" aria-hidden />1</span>Visita de cliente (a un interesado)</li>
    </ul>
  )
}

const BOTON_NAV = 'grid size-11 place-items-center rounded-xl bg-white text-marca-700 ring-1 ring-borde hover:bg-marca-50'

/**
 * Calendario de la Agenda. En pantallas medianas y grandes, la cuadrícula del mes (lunes a domingo). En el celular,
 * la lista de la semana, porque una cuadrícula de siete columnas no cabe.
 */
export function CalendarioMes({ mes, dia, hoy, visitas, todos, cargando, onMes, onDia }: Props) {
  const porDia = new Map<string, VisitaRango[]>()
  for (const v of visitas) porDia.set(v.fecha, [...(porDia.get(v.fecha) ?? []), v])
  const semana = Array.from({ length: 7 }, (_, i) => sumarDias(lunesDe(dia), i))
  const irMes = (n: number) => onMes(sumarMes(mes, n))

  return (
    <section aria-label="Calendario de visitas" className="mt-6">
      {/* Computadora / tableta: navegación por mes */}
      <div className="hidden items-center justify-between gap-2 sm:flex">
        <h2 className="text-xl font-bold" aria-live="polite">{nombreMes(mes)}</h2>
        <div className="flex items-center gap-2">
          <button type="button" className={BOTON_NAV} onClick={() => irMes(-1)} aria-label="Mes anterior"><ChevronLeft className="size-5" aria-hidden /></button>
          <button type="button" className="min-h-11 rounded-xl bg-white px-4 text-base font-semibold text-marca-700 ring-1 ring-borde hover:bg-marca-50" onClick={() => { onMes(mesDe(hoy)); onDia(hoy) }}>Hoy</button>
          <button type="button" className={BOTON_NAV} onClick={() => irMes(1)} aria-label="Mes siguiente"><ChevronRight className="size-5" aria-hidden /></button>
        </div>
      </div>
      {/* Celular: navegación por semana */}
      <div className="flex items-center justify-between gap-2 sm:hidden">
        <div>
          <h2 className="text-xl font-bold" aria-live="polite">{nombreMes(mesDe(dia))}</h2>
          <p className="text-sm text-suave">Semana del {diaCorto(semana[0])}</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className={BOTON_NAV} onClick={() => onDia(sumarDias(dia, -7))} aria-label="Semana anterior"><ChevronLeft className="size-5" aria-hidden /></button>
          <button type="button" className="min-h-11 rounded-xl bg-white px-3 text-base font-semibold text-marca-700 ring-1 ring-borde" onClick={() => onDia(hoy)}>Hoy</button>
          <button type="button" className={BOTON_NAV} onClick={() => onDia(sumarDias(dia, 7))} aria-label="Semana siguiente"><ChevronRight className="size-5" aria-hidden /></button>
        </div>
      </div>
      <Leyenda />
      {cargando && <p className="mt-2 text-sm text-suave" role="status">Cargando visitas…</p>}

      {/* Cuadrícula del mes */}
      <div className="mt-3 hidden sm:block">
        <div className="grid grid-cols-7 gap-1 text-center text-sm font-semibold uppercase text-suave" aria-hidden>
          {DIAS_SEMANA.map((d) => <div key={d}>{d}</div>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {diasCuadricula(mes).map((f) => {
            const vs = porDia.get(f) ?? []
            const { val, cli } = cuenta(vs)
            const delMes = mesDe(f) === mes, esHoy = f === hoy, elegido = f === dia, pasado = f < hoy
            const resumen = vs.length === 0 ? 'sin visitas' : [val ? plural(val, 'valoración', 'valoraciones') : '', cli ? plural(cli, 'visita de cliente', 'visitas de cliente') : ''].filter(Boolean).join(' y ')
            return (
              <button key={f} type="button" onClick={() => onDia(f)} aria-pressed={elegido} aria-current={esHoy ? 'date' : undefined}
                aria-label={`${diaCorto(f)}${esHoy ? ' (hoy)' : ''}${pasado ? ', día pasado' : ''}: ${resumen}`}
                className={`flex min-h-24 flex-col items-start gap-1 rounded-xl p-1.5 text-left ring-1 ring-inset transition lg:min-h-28 ${elegido ? 'bg-marca-700 text-white ring-marca-700' : delMes ? 'bg-white ring-borde hover:bg-marca-50' : 'bg-slate-50 text-suave ring-borde/60 hover:bg-marca-50'} ${pasado && !elegido ? 'opacity-75' : ''}`}>
                <span className={`grid size-7 place-items-center rounded-full text-sm font-bold ${esHoy ? (elegido ? 'bg-white text-marca-700' : 'bg-marca-700 text-white') : ''}`}>{numeroDia(f)}</span>
                {esHoy && <span className="sr-only">hoy</span>}
                <span className="flex flex-wrap gap-1">
                  {val > 0 && <Marca tipo="val" n={val} />}
                  {cli > 0 && <Marca tipo="cli" n={cli} />}
                </span>
                {todos && vs.length > 0 && (
                  <span className="hidden w-full space-y-0.5 text-xs lg:block" aria-hidden>
                    {vs.slice(0, 2).map((v) => (
                      <span key={v.id} className={`block truncate ${elegido ? 'text-white' : 'text-suave'}`}>{v.hora} · {v.asesor.nombre.split(' ')[0]} · {v.motivo === 'VISITA_CLIENTE' ? 'Cliente' : 'Valoración'}</span>
                    ))}
                    {vs.length > 2 && <span className="block font-semibold">+{vs.length - 2} más</span>}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Lista de la semana (celular) */}
      <ul className="mt-3 space-y-2 sm:hidden">
        {semana.map((f) => {
          const vs = porDia.get(f) ?? []
          const { val, cli } = cuenta(vs)
          const esHoy = f === hoy, elegido = f === dia
          return (
            <li key={f}>
              <button type="button" onClick={() => onDia(f)} aria-pressed={elegido} aria-current={esHoy ? 'date' : undefined}
                className={`flex min-h-14 w-full flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2 text-left ring-1 ring-inset ${elegido ? 'bg-marca-700 text-white ring-marca-700' : 'bg-white ring-borde'} ${f < hoy && !elegido ? 'opacity-75' : ''}`}>
                <span className="text-base font-semibold capitalize">{diaCorto(f)}{esHoy ? ' · hoy' : ''}</span>
                <span className="flex flex-wrap gap-1">
                  {vs.length === 0 && <span className={`text-sm ${elegido ? 'text-white' : 'text-suave'}`}>Libre</span>}
                  {val > 0 && <Marca tipo="val" n={val} texto />}
                  {cli > 0 && <Marca tipo="cli" n={cli} texto />}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
