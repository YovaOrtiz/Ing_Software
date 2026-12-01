import { useQuery } from '@tanstack/react-query'
import { api } from '../api'
import { Alerta, Cargando, Tarjeta } from '../componentes/ui'
import { TEXTO_ESTATUS_INTERNO, dinero, periodoTexto } from '../estatus'
import type { Estatus, ResumenReportes } from '../tipos'

const peso = (n: number) => dinero(n) ?? '$0'

function Dato({ titulo, valor, aviso }: { titulo: string; valor: string | number; aviso?: boolean }) {
  return (
    <div className={`relative overflow-hidden rounded-2xl border bg-white p-5 shadow-tarjeta ${aviso ? 'border-error/30' : 'border-borde'}`}>
      <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 ${aviso ? 'bg-error' : 'bg-marca-600'}`} />
      <dt className="text-sm font-medium text-suave">{titulo}</dt>
      <dd className={`mt-1 text-3xl font-extrabold tracking-tight ${aviso ? 'text-error' : 'text-marca-800'}`}>{valor}</dd>
    </div>
  )
}

/** Reportes básicos de solo lectura: se muestran cifras agregadas, nunca datos personales. */
export function Reportes() {
  const q = useQuery({ queryKey: ['reportes'], queryFn: () => api<ResumenReportes>('/reportes/resumen'), refetchInterval: 5 * 60_000 })
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar los reportes.'}</Alerta>
  const r = q.data
  const maxMes = Math.max(1, ...r.porMes.map((m) => m.credix + m.asesores))
  const totalOfertas = Object.values(r.ofertas).reduce((a, b) => a + b, 0)
  return (
    <>
      <h1 className="text-2xl font-bold">Reportes</h1>
      <p className="mt-1 text-base text-suave">Resumen al {new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${r.generado}T00:00:00Z`))}. Solo cifras generales.</p>

      <h2 className="mt-6 text-xl font-bold">Lo que requiere atención</h2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Dato titulo="Sin asesor asignado" valor={r.alertas.sinAsignar} aviso={r.alertas.sinAsignar > 0} />
        <Dato titulo="Clientes sin visita agendada (24+ h)" valor={r.alertas.solicitudesSinVisita} aviso={r.alertas.solicitudesSinVisita > 0} />
        <Dato titulo="Publicadas sin ofertas (60+ días)" valor={r.alertas.sinOfertas} aviso={r.alertas.sinOfertas > 0} />
        <Dato titulo="Pagos de renta atrasados" valor={`${r.rentas.pagosAtrasados} · ${peso(r.rentas.adeudo)}`} aviso={r.rentas.pagosAtrasados > 0} />
      </dl>

      <h2 className="mt-8 text-xl font-bold">Operaciones e ingresos</h2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Dato titulo="Ventas formalizadas" valor={r.operaciones.ventas} />
        <Dato titulo="Rentas formalizadas" valor={r.operaciones.rentas} />
        <Dato titulo="Comisiones de SAGI" valor={peso(r.comisiones.credix)} />
        <Dato titulo="Comisiones de asesores" valor={peso(r.comisiones.asesores)} />
      </dl>
      <p className="mt-2 text-sm text-suave">En proceso: {r.operaciones.enProceso} · Pospuestas: {r.operaciones.pospuestas} · Canceladas: {r.operaciones.canceladas}</p>

      <Tarjeta className="mt-5">
        <h3 className="text-lg font-semibold">Comisiones por mes (últimos {r.porMes.length})</h3>
        <ul className="mt-3 space-y-3">
          {r.porMes.map((m) => (
            <li key={m.mes}>
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-base">
                <span className="font-medium capitalize">{periodoTexto(m.mes)}</span>
                <span className="text-suave">{m.operaciones} {m.operaciones === 1 ? 'operación' : 'operaciones'} · SAGI {peso(m.credix)} · Asesores {peso(m.asesores)}</span>
              </div>
              {/* La barra es decorativa: la cifra exacta está en el texto de arriba. */}
              <div className="mt-1 flex h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                <div className="bg-marca-700" style={{ width: `${(m.credix / maxMes) * 100}%` }} />
                <div className="bg-marca-100" style={{ width: `${(m.asesores / maxMes) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex gap-4 text-sm text-suave"><span><span className="mr-1 inline-block size-3 rounded-sm bg-marca-700 align-middle" aria-hidden />SAGI</span><span><span className="mr-1 inline-block size-3 rounded-sm bg-marca-100 align-middle" aria-hidden />Asesores</span></p>
      </Tarjeta>

      <h2 className="mt-8 text-xl font-bold">Propiedades por plaza</h2>
      <div className="mt-3 overflow-x-auto rounded-2xl border border-borde bg-white" tabIndex={0} role="region" aria-label="Propiedades y carga por plaza (se desplaza horizontalmente)">
        <table className="w-full min-w-[34rem] text-left text-base">
          <caption className="sr-only">Propiedades y carga de asesores por plaza</caption>
          <thead><tr className="border-b border-borde text-sm text-suave">
            <th scope="col" className="p-3 font-medium">Plaza</th><th scope="col" className="p-3 font-medium">Total</th><th scope="col" className="p-3 font-medium">Publicadas</th>
            <th scope="col" className="p-3 font-medium">En negociación</th><th scope="col" className="p-3 font-medium">Cerradas</th><th scope="col" className="p-3 font-medium">Carga de asesores</th>
          </tr></thead>
          <tbody>
            {r.plazas.map((p) => (
              <tr key={p.plaza} className="border-b border-borde/60 last:border-0">
                <th scope="row" className="p-3 font-semibold">{p.plaza}</th><td className="p-3">{p.propiedades}</td><td className="p-3">{p.publicadas}</td><td className="p-3">{p.enNegociacion}</td><td className="p-3">{p.cerradas}</td>
                <td className="p-3">{p.cargaActual} de {p.cargaMaxima} ({p.asesores} {p.asesores === 1 ? 'asesor' : 'asesores'})</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        <Tarjeta>
          <h3 className="text-lg font-semibold">Propiedades por estatus</h3>
          <dl className="mt-3 space-y-1.5 text-base">
            {Object.entries(r.propiedadesPorEstatus).map(([e, n]) => <div key={e} className="flex justify-between gap-3"><dt>{TEXTO_ESTATUS_INTERNO[e as Estatus] ?? e}</dt><dd className="font-semibold">{n}</dd></div>)}
          </dl>
        </Tarjeta>
        <Tarjeta>
          <h3 className="text-lg font-semibold">Ofertas ({totalOfertas})</h3>
          <dl className="mt-3 space-y-1.5 text-base">
            {Object.entries(r.ofertas).map(([e, n]) => <div key={e} className="flex justify-between gap-3"><dt className="capitalize">{e.toLowerCase().replace('_', ' ')}</dt><dd className="font-semibold">{n}</dd></div>)}
          </dl>
        </Tarjeta>
      </div>
    </>
  )
}
