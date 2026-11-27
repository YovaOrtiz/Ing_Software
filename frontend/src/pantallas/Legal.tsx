import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, CircleX, Eye } from 'lucide-react'
import { api } from '../api'
import { Visor } from '../componentes/Visor'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { TEXTO_OPERACION } from '../estatus'
import type { DocumentoLegal } from '../tipos'

function Revision({ d, onListo }: { d: DocumentoLegal; onListo: () => void }) {
  const [viendo, setViendo] = useState(false)
  const [rechazando, setRechazando] = useState(false)
  const [obs, setObs] = useState('')
  const m = useMutation({
    mutationFn: (v: { decision: 'APROBADO' | 'RECHAZADO'; observaciones?: string }) =>
      api(`/legal/documentos/${d.id}`, { method: 'PATCH', body: JSON.stringify(v) }),
    onSuccess: onListo,
  })
  return (
    <Tarjeta>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{d.nombre}</h2>
          <p className="text-base">{d.propiedad.direccion}</p>
          <p className="text-base text-suave">{[d.propiedad.colonia, d.propiedad.ciudad].filter(Boolean).join(', ')} · {TEXTO_OPERACION[d.propiedad.tipo_operacion]}</p>
          {d.propiedad.asesor && <p className="text-sm text-suave">Asesor: {d.propiedad.asesor.nombre}</p>}
        </div>
        <div className="flex flex-col items-end gap-1">
          <Insignia tono="aviso">Por revisar</Insignia>
          {d.origen === 'EXPEDIENTE' && <Insignia tono="marca">Expediente de operación</Insignia>}
        </div>
      </div>

      <div className="mt-4"><Boton variante="secundario" onClick={() => setViendo(!viendo)} aria-expanded={viendo}><Eye className="size-5" aria-hidden />{viendo ? 'Ocultar documento' : 'Ver documento'}</Boton></div>
      {viendo && <Visor ruta={`/documentos/${d.id}/archivo`} titulo={d.nombre} onCerrar={() => setViendo(false)} />}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Boton cargando={m.isPending && m.variables?.decision === 'APROBADO'} disabled={rechazando}
          onClick={() => m.mutate({ decision: 'APROBADO' })}><CircleCheck className="size-5" aria-hidden />Aprobar</Boton>
        <Boton variante="secundario" onClick={() => setRechazando(!rechazando)} aria-expanded={rechazando}><CircleX className="size-5" aria-hidden />Rechazar…</Boton>
      </div>

      {rechazando && (
        <form className="mt-4 space-y-3 rounded-xl bg-error-fondo p-4"
          onSubmit={(e) => { e.preventDefault(); m.mutate({ decision: 'RECHAZADO', observaciones: obs.trim() }) }}>
          <label htmlFor={`obs-${d.id}`} className="block text-base font-medium">¿Qué debe corregir el Asesor?</label>
          <textarea id={`obs-${d.id}`} value={obs} onChange={(e) => setObs(e.target.value)} maxLength={500} required
            placeholder="Ejemplo: el predial está vencido; sube el del año en curso."
            className="min-h-24 w-full rounded-xl border border-borde bg-white px-4 py-3 text-base" />
          <p className="text-sm text-suave">{d.origen === 'EXPEDIENTE' ? 'El Asesor recibirá este mensaje para subir una versión corregida.' : 'La propiedad quedará en pausa y el Asesor recibirá este mensaje.'}</p>
          <Boton type="submit" cargando={m.isPending && m.variables?.decision === 'RECHAZADO'} disabled={obs.trim().length < 3}>Confirmar rechazo</Boton>
        </form>
      )}
      {m.isError && <div className="mt-3"><Alerta>{(m.error as Error).message}</Alerta></div>}
    </Tarjeta>
  )
}

export function Legal() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['legal'], queryFn: () => api<DocumentoLegal[]>('/legal/documentos'), refetchInterval: 60_000 })
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar los documentos.'}</Alerta>
  return (
    <>
      <h1 className="text-2xl font-bold">Revisión documental</h1>
      <p className="mt-1 text-base text-suave">{q.data.length} {q.data.length === 1 ? 'documento espera' : 'documentos esperan'} tu revisión. Los más antiguos aparecen primero.</p>
      <div className="mt-5 space-y-4">
        {q.data.length === 0 && <Vacio titulo="Todo al día" texto="No hay documentos pendientes. Te avisaremos cuando un Asesor suba uno nuevo." />}
        {q.data.map((d) => <Revision key={d.id} d={d} onListo={() => qc.invalidateQueries({ queryKey: ['legal'] })} />)}
      </div>
    </>
  )
}
