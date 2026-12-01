import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, Phone } from 'lucide-react'
import { api } from '../api'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { EtiquetaOperacion } from '../componentes/EtiquetaOperacion'
import { TEXTO_OPERACION, TEXTO_VISITA, fechaLarga, hace } from '../estatus'
import type { Interesado } from '../tipos'

function Fila({ i }: { i: Interesado }) {
  const qc = useQueryClient()
  const m = useMutation({ mutationFn: () => api(`/asesor/interesados/${i.id}/atender`, { method: 'PATCH' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['interesados'] }) })
  return (
    <Tarjeta>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{i.cliente.nombre}</h2>
          <p className="text-base">{i.propiedad.direccion}</p>
          <p className="text-base text-suave">{[i.propiedad.colonia, i.propiedad.ciudad].filter(Boolean).join(', ')} · {TEXTO_OPERACION[i.propiedad.tipo_operacion]}</p>
          <p className="text-sm text-suave">Pidió contacto {hace(i.fecha)}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <EtiquetaOperacion tipo={i.propiedad.tipo_operacion} />
          <Insignia tono={i.estatus === 'NUEVA' ? 'aviso' : 'exito'}>{i.estatus === 'NUEVA' ? 'Por contactar' : 'Atendido'}</Insignia>
        </div>
      </div>
      {i.mensaje && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-base">“{i.mensaje}”</p>}
      <div className="mt-3 flex flex-wrap gap-x-5">
        <a href={`tel:${i.cliente.telefono}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Phone className="size-4" aria-hidden />{i.cliente.telefono}</a>
        <a href={`mailto:${i.cliente.correo}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Mail className="size-4" aria-hidden />{i.cliente.correo}</a>
      </div>
      {i.visita && <p className="mt-1 rounded-xl bg-marca-50 p-3 text-base"><strong>Visita agendada:</strong> <span className="capitalize">{fechaLarga(i.visita.fecha)}</span> a las {i.visita.hora} · {TEXTO_VISITA[i.visita.estatus]}</p>}
      {i.estatus === 'NUEVA' && <div className="mt-3"><Boton cargando={m.isPending} onClick={() => m.mutate()}>Ya lo contacté</Boton></div>}
      {m.isError && <div className="mt-3"><Alerta>{(m.error as Error).message}</Alerta></div>}
    </Tarjeta>
  )
}

export function Interesados() {
  const q = useQuery({ queryKey: ['interesados'], queryFn: () => api<Interesado[]>('/asesor/interesados'), refetchInterval: 60_000 })
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar los interesados.'}</Alerta>
  return (
    <>
      <h1 className="text-2xl font-bold">Clientes interesados</h1>
      <p className="mt-1 text-base text-suave">Personas que pidieron contacto por tus propiedades. Te llegan de inmediato; la Secretaria agenda su visita contigo.</p>
      <div className="mt-5 space-y-4">
        {q.data.length === 0 && <Vacio titulo="Sin interesados por ahora" texto="Cuando un cliente pida contacto por una de tus propiedades, te llegará un aviso y aparecerá aquí." />}
        {q.data.map((i) => <Fila key={i.id} i={i} />)}
      </div>
    </>
  )
}
