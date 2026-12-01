import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarCheck, Phone, UserRound } from 'lucide-react'
import { api } from '../api'
import { CalendarioMes } from '../componentes/CalendarioMes'
import { EtiquetaOperacion } from '../componentes/EtiquetaOperacion'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { mesDe, rangoCuadricula } from '../calendario'
import { HORAS_VISITA, TEXTO_INMUEBLE, TEXTO_OPERACION, TEXTO_VISITA, fechaLarga, hoyISO, montoTexto } from '../estatus'
import type { AsesorAgenda, ClientePorAgendar, PorAgendar, VisitaRango } from '../tipos'

function SelectorHorario({ fecha, hora, onFecha, onHora, id }: { fecha: string; hora: string; onFecha: (v: string) => void; onHora: (v: string) => void; id: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label htmlFor={`${id}-f`} className="mb-1.5 block text-base font-medium">Fecha</label>
        <input id={`${id}-f`} type="date" min={hoyISO()} value={fecha} onChange={(e) => onFecha(e.target.value)} className="min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base" />
      </div>
      <div>
        <label htmlFor={`${id}-h`} className="mb-1.5 block text-base font-medium">Hora</label>
        <select id={`${id}-h`} value={hora} onChange={(e) => onHora(e.target.value)} className="min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base">
          <option value="">Elige una hora…</option>
          {HORAS_VISITA.map((h) => <option key={h} value={h}>{h}</option>)}
        </select>
      </div>
    </div>
  )
}

function Agendar({ p, dia, onListo }: { p: PorAgendar; dia: string; onListo: () => void }) {
  const [fecha, setFecha] = useState(dia)
  const [hora, setHora] = useState('')
  const m = useMutation({
    mutationFn: () => api('/visitas', { method: 'POST', body: JSON.stringify({ propiedadId: p.id, fecha, hora }) }),
    onSuccess: onListo,
  })
  return (
    <Tarjeta>
      <h3 className="text-lg font-semibold">{p.direccion}</h3>
      <p className="text-base text-suave">{[p.colonia, p.ciudad].filter(Boolean).join(', ')} · {TEXTO_INMUEBLE[p.tipo_inmueble]} · {TEXTO_OPERACION[p.tipo_operacion]}</p>
      <p className="text-sm text-suave">Dueño: {p.cliente.nombre}{p.asesor && <> · Asesor: <strong>{p.asesor.nombre}</strong></>}</p>
      <div className="mt-4 space-y-3">
        <SelectorHorario id={`ag-${p.id}`} fecha={fecha} hora={hora} onFecha={(v) => { setFecha(v); m.reset() }} onHora={(v) => { setHora(v); m.reset() }} />
        <Boton onClick={() => m.mutate()} disabled={!fecha || !hora} cargando={m.isPending}><CalendarCheck className="size-5" aria-hidden />Agendar visita de valoración</Boton>
        {m.isError && <Alerta>{(m.error as Error).message}</Alerta>}
      </div>
    </Tarjeta>
  )
}

/** Un cliente que pidió contacto y aún no tiene visita: la Secretaria le agenda con su asesor. */
function AgendarCliente({ c, dia, onListo }: { c: ClientePorAgendar; dia: string; onListo: () => void }) {
  const [fecha, setFecha] = useState(dia)
  const [hora, setHora] = useState('')
  const m = useMutation({
    mutationFn: () => api('/visitas/cliente', { method: 'POST', body: JSON.stringify({ solicitudId: c.id, fecha, hora }) }),
    onSuccess: onListo,
  })
  return (
    <Tarjeta>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">{c.cliente.nombre}</h3>
          <p className="text-base">{c.propiedad.direccion}</p>
          <p className="text-base text-suave">{[c.propiedad.colonia, c.propiedad.ciudad].filter(Boolean).join(', ')} · {TEXTO_INMUEBLE[c.propiedad.tipo_inmueble]} · {TEXTO_OPERACION[c.propiedad.tipo_operacion]}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <EtiquetaOperacion tipo={c.propiedad.tipo_operacion} />
          <Insignia tono={c.estatus === 'ATENDIDA' ? 'exito' : 'aviso'}>{c.estatus === 'ATENDIDA' ? 'Ya lo contactó el asesor' : 'Por contactar'}</Insignia>
        </div>
      </div>
      <p className="mt-2 text-base">Asesor: <strong>{c.asesor.nombre}</strong>{montoTexto(c.propiedad) && <> · {c.propiedad.tipo_operacion === 'RENTA' ? 'Renta publicada' : 'Precio publicado'}: {montoTexto(c.propiedad)}</>}</p>
      {c.mensaje && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-base">“{c.mensaje}”</p>}
      <a href={`tel:${c.cliente.telefono}`} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Phone className="size-4" aria-hidden />{c.cliente.telefono}</a>
      <div className="mt-3 space-y-3">
        <SelectorHorario id={`cl-${c.id}`} fecha={fecha} hora={hora} onFecha={(v) => { setFecha(v); m.reset() }} onHora={(v) => { setHora(v); m.reset() }} />
        <Boton onClick={() => m.mutate()} disabled={!fecha || !hora} cargando={m.isPending}><CalendarCheck className="size-5" aria-hidden />Agendar visita con el cliente</Boton>
        {m.isError && <Alerta>{(m.error as Error).message}</Alerta>}
      </div>
    </Tarjeta>
  )
}

function FilaVisita({ v, todos, onCambio }: { v: VisitaRango; todos: boolean; onCambio: () => void }) {
  const [reprog, setReprog] = useState(false)
  const [fecha, setFecha] = useState(v.fecha)
  const [hora, setHora] = useState('')
  const accion = useMutation({
    mutationFn: (a: 'confirmar' | 'cancelar') => api(`/visitas/${v.id}/${a}`, { method: 'PATCH' }),
    onSuccess: onCambio,
  })
  const re = useMutation({
    mutationFn: () => api(`/visitas/${v.id}/reprogramar`, { method: 'PATCH', body: JSON.stringify({ fecha, hora }) }),
    onSuccess: () => { setReprog(false); onCambio() },
  })
  const error = (accion.error ?? re.error) as Error | null
  return (
    <Tarjeta>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xl font-bold">{v.hora}</p>
          <p className="text-base font-semibold">{v.propiedad.direccion}</p>
          <p className="text-base text-suave">{[v.propiedad.colonia, v.propiedad.ciudad].filter(Boolean).join(', ')}</p>
          {todos && <p className="mt-1 text-base">Asesor: <strong>{v.asesor.nombre}</strong></p>}
        </div>
        <div className="flex flex-col items-end gap-1">
          <Insignia tono={v.estatus === 'CONFIRMADA' ? 'exito' : 'aviso'}>{TEXTO_VISITA[v.estatus]}</Insignia>
          <Insignia tono="marca">{v.motivo === 'VISITA_CLIENTE' ? <><UserRound className="size-4" aria-hidden />Visita de cliente</> : 'Valoración'}</Insignia>
        </div>
      </div>
      <a href={`tel:${v.contacto.telefono}`} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline">
        <Phone className="size-4" aria-hidden />{v.contacto.rol === 'cliente' ? 'Cliente' : 'Dueño'}: {v.contacto.nombre} · {v.contacto.telefono}
      </a>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        {v.estatus !== 'CONFIRMADA' && <Boton cargando={accion.isPending && accion.variables === 'confirmar'} onClick={() => accion.mutate('confirmar')}>Confirmar con {v.contacto.rol === 'cliente' ? 'el cliente' : 'el dueño'}</Boton>}
        <Boton variante="secundario" onClick={() => setReprog(!reprog)} aria-expanded={reprog}>Reprogramar</Boton>
        <Boton variante="secundario" cargando={accion.isPending && accion.variables === 'cancelar'}
          onClick={() => { if (window.confirm(`¿Cancelar esta visita? Se avisará ${v.contacto.rol === 'cliente' ? 'al cliente' : 'al dueño'} y al asesor.`)) accion.mutate('cancelar') }}>Cancelar visita</Boton>
      </div>
      {reprog && (
        <div className="mt-4 space-y-3 rounded-xl bg-marca-50 p-4">
          <SelectorHorario id={`re-${v.id}`} fecha={fecha} hora={hora} onFecha={setFecha} onHora={setHora} />
          <Boton onClick={() => re.mutate()} disabled={!hora} cargando={re.isPending}>Guardar nuevo horario</Boton>
        </div>
      )}
      {error && <div className="mt-3"><Alerta>{error.message}</Alerta></div>}
    </Tarjeta>
  )
}

export function Agenda() {
  const qc = useQueryClient()
  const hoy = hoyISO()
  const [params, setParams] = useSearchParams()
  // /agenda?asesor=N: el aviso «Cliente por agendar» abre la Agenda con el asesor de ese cliente ya elegido.
  const asesorId = /^\d+$/.test(params.get('asesor') ?? '') ? params.get('asesor')! : ''
  const elegirAsesor = (v: string) => setParams(v ? { asesor: v } : {}, { replace: true })
  const [dia, setDiaEstado] = useState(hoy)
  const [mes, setMes] = useState(mesDe(hoy))
  const setDia = (d: string) => { setDiaEstado(d); setMes(mesDe(d)) }
  const cambiarMes = (m: string) => { setMes(m); setDiaEstado(m === mesDe(hoy) ? hoy : `${m}-01`) }
  const { desde, hasta } = rangoCuadricula(mes)
  const todos = !asesorId
  const filtro = asesorId ? `&asesorId=${asesorId}` : ''

  const asesores = useQuery({ queryKey: ['agenda', 'asesores'], queryFn: () => api<AsesorAgenda[]>('/agenda/asesores') })
  const visitas = useQuery({
    queryKey: ['agenda', 'rango', desde, hasta, asesorId],
    queryFn: () => api<VisitaRango[]>(`/agenda/visitas-rango?desde=${desde}&hasta=${hasta}${filtro}`),
    placeholderData: (anterior) => anterior,
  })
  const pendientes = useQuery({
    queryKey: ['agenda', 'por-agendar', asesorId],
    queryFn: () => api<PorAgendar[]>(`/agenda/por-agendar${asesorId ? `?asesorId=${asesorId}` : ''}`),
  })
  const clientes = useQuery({
    queryKey: ['agenda', 'clientes-por-agendar', asesorId],
    queryFn: () => api<ClientePorAgendar[]>(`/agenda/clientes-por-agendar${asesorId ? `?asesorId=${asesorId}` : ''}`),
  })
  const refrescar = () => qc.invalidateQueries({ queryKey: ['agenda'] })

  if (asesores.isLoading) return <Cargando />
  if (asesores.isError) return <Alerta>{(asesores.error as Error).message}</Alerta>
  const delDia = (visitas.data ?? []).filter((v) => v.fecha === dia)
  const pasado = dia < hoy
  // Los días pasados se ven, pero no se agenda en ellos: los formularios proponen hoy.
  const diaParaAgendar = pasado ? hoy : dia
  return (
    <>
      <h1 className="text-2xl font-bold">Agenda de asesores</h1>
      <p className="mt-1 text-base text-suave">Mira el mes de un vistazo, toca un día para ver sus visitas y agenda las valoraciones y las visitas de los clientes. Si el horario se traslapa, te avisamos antes de guardar.</p>
      <div className="mt-5 max-w-md">
        <label htmlFor="asesor" className="mb-1.5 block text-base font-medium">Asesor</label>
        <select id="asesor" value={asesorId} onChange={(e) => elegirAsesor(e.target.value)} className="min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base">
          <option value="">Todos los asesores</option>
          {asesores.data?.map((a) => <option key={a.id} value={a.id}>{a.nombre} — {a.plaza.nombre}</option>)}
        </select>
      </div>

      <CalendarioMes mes={mes} dia={dia} hoy={hoy} visitas={visitas.data ?? []} todos={todos} cargando={visitas.isFetching} onMes={cambiarMes} onDia={setDia} />
      {visitas.isError && <div className="mt-3"><Alerta>{(visitas.error as Error).message}</Alerta></div>}

      <h2 className="mt-8 text-xl font-bold capitalize">{fechaLarga(dia)}{dia === hoy && ' · hoy'}</h2>
      {pasado && <p className="mt-1 text-base text-suave" role="status">Es un día pasado: puedes consultarlo, pero no agendar en él.</p>}
      <div className="mt-3 space-y-4">
        {visitas.isLoading && <Cargando />}
        {!visitas.isLoading && delDia.length === 0 && <Vacio titulo="Sin visitas este día" texto={pasado ? 'No hubo visitas agendadas este día.' : todos ? 'Ningún asesor tiene visitas este día. Puedes agendar una abajo.' : 'El asesor tiene el día libre. Puedes agendar una abajo.'} />}
        {delDia.map((v) => <FilaVisita key={v.id} v={v} todos={todos} onCambio={refrescar} />)}
      </div>

      <h2 className="mt-8 text-xl font-bold">Clientes por agendar ({clientes.data?.length ?? 0})</h2>
      <p className="mt-1 text-base text-suave">{todos ? 'Clientes de todos los asesores que esperan su visita.' : 'Clientes de este asesor que esperan su visita.'} Al agendar se usa el asesor de cada solicitud.</p>
      <div className="mt-3 space-y-4">
        {clientes.isLoading && <Cargando />}
        {clientes.isError && <Alerta>{(clientes.error as Error).message}</Alerta>}
        {clientes.data?.length === 0 && <Vacio titulo="Sin clientes por agendar" texto="Cuando un cliente pida contacto o presente una oferta o solicitud de renta, aparecerá aquí para agendar su visita." />}
        {clientes.data?.map((c) => <AgendarCliente key={`${c.id}-${diaParaAgendar}`} c={c} dia={diaParaAgendar} onListo={refrescar} />)}
      </div>

      <h2 className="mt-8 text-xl font-bold">Esperan una cita de valoración ({pendientes.data?.length ?? 0})</h2>
      <div className="mt-3 space-y-4">
        {pendientes.isLoading && <Cargando />}
        {pendientes.data?.length === 0 && <Vacio titulo="Todo agendado" texto="No hay propiedades recién asignadas sin cita." />}
        {pendientes.data?.map((p) => <Agendar key={`${p.id}-${diaParaAgendar}`} p={p} dia={diaParaAgendar} onListo={refrescar} />)}
      </div>
    </>
  )
}
