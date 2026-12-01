import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarCheck, CircleAlert, CircleCheck, Clock } from 'lucide-react'
import { api } from '../api'
import { EtiquetaOperacion } from '../componentes/EtiquetaOperacion'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { TEXTO_OPERACION, TEXTO_VISITA, fechaLarga, hace } from '../estatus'
import type { AsesorPlaza, PanelSolicitudes, SolicitudGerente } from '../tipos'

function Semaforo({ v }: { v: NonNullable<SolicitudGerente['semaforo']> }) {
  if (v === 'ROJO') return <Insignia tono="error"><CircleAlert className="size-4" aria-hidden />Sin visita: más de 24 h</Insignia>
  if (v === 'AMARILLO') return <Insignia tono="aviso"><Clock className="size-4" aria-hidden />Sin visita: atender pronto</Insignia>
  return <Insignia tono="exito"><CircleCheck className="size-4" aria-hidden />Sin visita: en tiempo</Insignia>
}

/** Cómo va la solicitud: esperando su visita (con semáforo), con visita agendada, atendida o cerrada. */
function Estado({ s }: { s: SolicitudGerente }) {
  if (s.semaforo) return <Semaforo v={s.semaforo} />
  if (s.visita) return <Insignia tono="marca"><CalendarCheck className="size-4" aria-hidden />Visita {TEXTO_VISITA[s.visita.estatus].toLowerCase()}</Insignia>
  return <Insignia tono={s.estatus === 'CERRADA' ? 'neutro' : 'exito'}>{s.estatus === 'CERRADA' ? 'Cerrada' : 'Atendida por el asesor'}</Insignia>
}

function Reasignar({ s, asesores }: { s: SolicitudGerente; asesores: AsesorPlaza[] }) {
  const qc = useQueryClient()
  const [asesorId, setAsesorId] = useState('')
  const elegido = asesores.find((a) => String(a.id) === asesorId)
  const m = useMutation({
    mutationFn: () => api(`/gerente/solicitudes/${s.id}/reasignar`, { method: 'POST', body: JSON.stringify({ asesorId: Number(asesorId) }) }),
    onSuccess: () => { setAsesorId(''); qc.invalidateQueries({ queryKey: ['solicitudes-gerente'] }) },
  })
  if (!s.puedeReasignar) return s.noReasignable ? <p className="mt-3 text-sm text-suave">No se puede reasignar: {s.noReasignable}</p> : null
  return (
    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="flex-1">
        <label htmlFor={`as-${s.id}`} className="mb-1.5 block text-base font-medium">Reasignar a otro asesor (opcional)</label>
        <select id={`as-${s.id}`} value={asesorId} onChange={(e) => { setAsesorId(e.target.value); m.reset() }} className="min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base">
          <option value="">Dejar con {s.asesor.nombre}</option>
          {asesores.filter((a) => a.id !== s.asesor.id).map((a) => <option key={a.id} value={a.id}>{a.nombre} — {a.carga_actual} de {a.carga_maxima} casos</option>)}
        </select>
      </div>
      <Boton variante="secundario" onClick={() => m.mutate()} disabled={!asesorId} cargando={m.isPending}>{elegido ? `Reasignar a ${elegido.nombre.split(' ')[0]}` : 'Reasignar'}</Boton>
      {m.isError && <div className="sm:basis-full"><Alerta>{(m.error as Error).message}</Alerta></div>}
    </div>
  )
}

function Fila({ s, asesores }: { s: SolicitudGerente; asesores: AsesorPlaza[] }) {
  return (
    <Tarjeta>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{s.cliente.nombre}</h2>
          <p className="text-base">{s.propiedad.direccion}</p>
          <p className="text-base text-suave">{[s.propiedad.colonia, s.propiedad.ciudad].filter(Boolean).join(', ')} · {TEXTO_OPERACION[s.propiedad.tipo_operacion]}</p>
          <p className="text-sm text-suave">Solicitó {hace(s.fecha)} · Lo atiende <strong>{s.asesor.nombre}</strong></p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <EtiquetaOperacion tipo={s.propiedad.tipo_operacion} />
          <Estado s={s} />
        </div>
      </div>
      {s.mensaje && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-base">“{s.mensaje}”</p>}
      {s.visita && <p className="mt-3 text-base"><strong>Visita:</strong> <span className="capitalize">{fechaLarga(s.visita.fecha)}</span> a las {s.visita.hora}</p>}
      <Reasignar s={s} asesores={asesores} />
    </Tarjeta>
  )
}

const FILTROS = [
  { id: 'todas', texto: 'Todas', coincide: () => true },
  { id: 'esperan', texto: 'Sin visita agendada', coincide: (s: SolicitudGerente) => s.semaforo !== null },
  { id: 'visita', texto: 'Con visita', coincide: (s: SolicitudGerente) => s.visita !== null },
  { id: 'atendidas', texto: 'Atendidas o cerradas', coincide: (s: SolicitudGerente) => s.estatus !== 'NUEVA' },
] as const

/** El Gerente ya no confirma: supervisa a los clientes de su plaza y puede reasignar al asesor. */
export function SolicitudesGerente() {
  const q = useQuery({ queryKey: ['solicitudes-gerente'], queryFn: () => api<PanelSolicitudes>('/gerente/solicitudes'), refetchInterval: 60_000 })
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]['id']>('todas')
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar las solicitudes.'}</Alerta>
  const { solicitudes, asesores } = q.data
  const f = FILTROS.find((x) => x.id === filtro)!
  const lista = solicitudes.filter(f.coincide)
  const esperan = solicitudes.filter((s) => s.semaforo !== null).length
  return (
    <>
      <h1 className="text-2xl font-bold">Solicitudes de clientes</h1>
      <p className="mt-1 text-base text-suave">Los clientes contactan directo al asesor de la propiedad. Aquí supervisas a los de tu plaza y puedes reasignar al asesor si hace falta.</p>
      {esperan > 0 && <p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-base text-amber-900"><strong>{esperan}</strong> {esperan === 1 ? 'cliente espera' : 'clientes esperan'} que se agende su visita.</p>}
      <div role="tablist" aria-label="Filtrar solicitudes" className="mt-4 flex flex-wrap gap-2">
        {FILTROS.map((x) => (
          <button key={x.id} role="tab" aria-selected={filtro === x.id} onClick={() => setFiltro(x.id)}
            className={`min-h-11 rounded-xl px-4 text-base font-semibold ${filtro === x.id ? 'bg-marca-700 text-white' : 'bg-white text-suave ring-1 ring-borde'}`}>{x.texto}</button>
        ))}
      </div>
      <p className="mt-3 text-sm text-suave" aria-live="polite">{lista.length} de {solicitudes.length} solicitudes</p>
      <div className="mt-3 space-y-4">
        {solicitudes.length === 0 && <Vacio titulo="Sin solicitudes" texto="Cuando un cliente pida contacto por una propiedad de tu plaza, aparecerá aquí." />}
        {solicitudes.length > 0 && lista.length === 0 && <Vacio titulo="Nada en este filtro" texto="Prueba con otro filtro." />}
        {lista.map((s) => <Fila key={s.id} s={s} asesores={asesores} />)}
      </div>
    </>
  )
}
