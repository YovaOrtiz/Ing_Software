import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CircleCheck, Clock } from 'lucide-react'
import { api } from '../api'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { TEXTO_OPERACION, hace } from '../estatus'
import type { AsesorPlaza, PanelSolicitudes, SolicitudGerente } from '../tipos'

function Semaforo({ v }: { v: SolicitudGerente['semaforo'] }) {
  if (v === 'ROJO') return <Insignia tono="error"><CircleAlert className="size-4" aria-hidden />Urgente: más de 24 h</Insignia>
  if (v === 'AMARILLO') return <Insignia tono="aviso"><Clock className="size-4" aria-hidden />Atender pronto</Insignia>
  return <Insignia tono="exito"><CircleCheck className="size-4" aria-hidden />En tiempo</Insignia>
}

function Fila({ s, asesores }: { s: SolicitudGerente; asesores: AsesorPlaza[] }) {
  const qc = useQueryClient()
  const [asesorId, setAsesorId] = useState(String(s.asesor.id))
  const cambia = Number(asesorId) !== s.asesor.id
  const elegido = asesores.find((a) => String(a.id) === asesorId)
  const m = useMutation({
    mutationFn: () => api(`/gerente/solicitudes/${s.id}/confirmar`, { method: 'POST', body: JSON.stringify(cambia ? { asesorId: Number(asesorId) } : {}) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['solicitudes-gerente'] }),
  })
  return (
    <Tarjeta>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{s.cliente.nombre}</h2>
          <p className="text-base">{s.propiedad.direccion}</p>
          <p className="text-base text-suave">{[s.propiedad.colonia, s.propiedad.ciudad].filter(Boolean).join(', ')} · {TEXTO_OPERACION[s.propiedad.tipo_operacion]}</p>
          <p className="text-sm text-suave">Solicitó {hace(s.fecha)}</p>
        </div>
        <Semaforo v={s.semaforo} />
      </div>
      {s.mensaje && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-base">“{s.mensaje}”</p>}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor={`as-${s.id}`} className="mb-1.5 block text-base font-medium">Asesor que lo atenderá</label>
          <select id={`as-${s.id}`} value={asesorId} onChange={(e) => { setAsesorId(e.target.value); m.reset() }} className="min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base">
            {asesores.map((a) => <option key={a.id} value={a.id}>{a.nombre} — {a.carga_actual} de {a.carga_maxima} casos{a.id === s.asesor.id ? ' (asesor de la propiedad)' : ''}</option>)}
          </select>
        </div>
        <Boton onClick={() => m.mutate()} cargando={m.isPending}>{cambia ? `Reasignar a ${elegido?.nombre.split(' ')[0]}` : 'Confirmar asesor'}</Boton>
      </div>
      {m.isError && <div className="mt-3"><Alerta>{(m.error as Error).message}</Alerta></div>}
    </Tarjeta>
  )
}

export function SolicitudesGerente() {
  const q = useQuery({ queryKey: ['solicitudes-gerente'], queryFn: () => api<PanelSolicitudes>('/gerente/solicitudes'), refetchInterval: 60_000 })
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar las solicitudes.'}</Alerta>
  const { solicitudes, asesores } = q.data
  return (
    <>
      <h1 className="text-2xl font-bold">Solicitudes de clientes</h1>
      <p className="mt-1 text-base text-suave">Confirma al asesor o elige otro. El asesor se entera hasta que tú confirmas.</p>
      <div className="mt-5 space-y-4">
        {solicitudes.length === 0 && <Vacio titulo="Sin solicitudes pendientes" texto="Cuando un cliente pida contacto por una propiedad de tu plaza, aparecerá aquí." />}
        {solicitudes.map((s) => <Fila key={s.id} s={s} asesores={asesores} />)}
      </div>
    </>
  )
}
