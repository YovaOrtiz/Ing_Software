import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarCheck, Phone } from 'lucide-react'
import { api } from '../api'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { HORAS_VISITA, TEXTO_INMUEBLE, TEXTO_OPERACION, TEXTO_VISITA, fechaLarga, hoyISO } from '../estatus'
import type { AsesorAgenda, PorAgendar, VisitaDia } from '../tipos'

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
      <p className="text-sm text-suave">Dueño: {p.cliente.nombre}</p>
      <div className="mt-4 space-y-3">
        <SelectorHorario id={`ag-${p.id}`} fecha={fecha} hora={hora} onFecha={(v) => { setFecha(v); m.reset() }} onHora={(v) => { setHora(v); m.reset() }} />
        <Boton onClick={() => m.mutate()} disabled={!fecha || !hora} cargando={m.isPending}><CalendarCheck className="size-5" aria-hidden />Agendar visita de valoración</Boton>
        {m.isError && <Alerta>{(m.error as Error).message}</Alerta>}
      </div>
    </Tarjeta>
  )
}

function FilaVisita({ v, dia, onCambio }: { v: VisitaDia; dia: string; onCambio: () => void }) {
  const [reprog, setReprog] = useState(false)
  const [fecha, setFecha] = useState(dia)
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
        </div>
        <Insignia tono={v.estatus === 'CONFIRMADA' ? 'exito' : 'aviso'}>{TEXTO_VISITA[v.estatus]}</Insignia>
      </div>
      <a href={`tel:${v.dueno.telefono}`} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline">
        <Phone className="size-4" aria-hidden />{v.dueno.nombre} · {v.dueno.telefono}
      </a>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        {v.estatus !== 'CONFIRMADA' && <Boton cargando={accion.isPending && accion.variables === 'confirmar'} onClick={() => accion.mutate('confirmar')}>Confirmar con el dueño</Boton>}
        <Boton variante="secundario" onClick={() => setReprog(!reprog)} aria-expanded={reprog}>Reprogramar</Boton>
        <Boton variante="secundario" cargando={accion.isPending && accion.variables === 'cancelar'}
          onClick={() => { if (window.confirm('¿Cancelar esta visita? Se avisará al dueño y al asesor.')) accion.mutate('cancelar') }}>Cancelar visita</Boton>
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
  const [asesorId, setAsesorId] = useState('')
  const [dia, setDia] = useState(hoyISO())
  const asesores = useQuery({ queryKey: ['agenda', 'asesores'], queryFn: () => api<AsesorAgenda[]>('/agenda/asesores') })
  const visitas = useQuery({
    queryKey: ['agenda', 'visitas', asesorId, dia], enabled: !!asesorId,
    queryFn: () => api<VisitaDia[]>(`/agenda/visitas?asesorId=${asesorId}&fecha=${dia}`),
  })
  const pendientes = useQuery({
    queryKey: ['agenda', 'por-agendar', asesorId], enabled: !!asesorId,
    queryFn: () => api<PorAgendar[]>(`/agenda/por-agendar?asesorId=${asesorId}`),
  })
  const refrescar = () => qc.invalidateQueries({ queryKey: ['agenda'] })

  if (asesores.isLoading) return <Cargando />
  if (asesores.isError) return <Alerta>{(asesores.error as Error).message}</Alerta>
  return (
    <>
      <h1 className="text-2xl font-bold">Agenda de asesores</h1>
      <p className="mt-1 text-base text-suave">Elige un asesor para ver su día y agendar las visitas de valoración. Si el horario se traslapa, te avisamos antes de guardar.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="asesor" className="mb-1.5 block text-base font-medium">Asesor</label>
          <select id="asesor" value={asesorId} onChange={(e) => setAsesorId(e.target.value)} className="min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base">
            <option value="">Elige un asesor…</option>
            {asesores.data?.map((a) => <option key={a.id} value={a.id}>{a.nombre} — {a.plaza.nombre}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="dia" className="mb-1.5 block text-base font-medium">Día a consultar</label>
          <input id="dia" type="date" value={dia} onChange={(e) => e.target.value && setDia(e.target.value)} className="min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base" />
        </div>
      </div>

      {!asesorId && <div className="mt-6"><Vacio titulo="Elige un asesor" texto="Aquí aparecerán sus visitas del día y las propiedades que esperan una cita." /></div>}

      {asesorId && (
        <>
          <h2 className="mt-8 text-xl font-bold capitalize">{fechaLarga(dia)}</h2>
          <div className="mt-3 space-y-4">
            {visitas.isLoading && <Cargando />}
            {visitas.isError && <Alerta>{(visitas.error as Error).message}</Alerta>}
            {visitas.data?.length === 0 && <Vacio titulo="Sin visitas este día" texto="El asesor tiene el día libre. Puedes agendar una abajo." />}
            {visitas.data?.map((v) => <FilaVisita key={v.id} v={v} dia={dia} onCambio={refrescar} />)}
          </div>

          <h2 className="mt-8 text-xl font-bold">Esperan una cita ({pendientes.data?.length ?? 0})</h2>
          <div className="mt-3 space-y-4">
            {pendientes.isLoading && <Cargando />}
            {pendientes.data?.length === 0 && <Vacio titulo="Todo agendado" texto="Este asesor no tiene propiedades recién asignadas sin cita." />}
            {pendientes.data?.map((p) => <Agendar key={p.id} p={p} dia={dia} onListo={refrescar} />)}
          </div>
        </>
      )}
    </>
  )
}
