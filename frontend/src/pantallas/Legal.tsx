import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, CircleX, Eye } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Visor } from '../componentes/Visor'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { TEXTO_OPERACION } from '../estatus'
import type { DocumentoLegal } from '../tipos'

/** Un documento por revisar dentro de la tarjeta de su propiedad. */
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
    <li className="border-t border-borde py-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">{d.nombre}</h3>
        <Insignia tono="aviso">Por revisar</Insignia>
      </div>

      <div className="mt-3"><Boton variante="secundario" onClick={() => setViendo(!viendo)} aria-expanded={viendo}><Eye className="size-5" aria-hidden />{viendo ? 'Ocultar documento' : 'Ver documento'}</Boton></div>
      {viendo && <Visor ruta={`/documentos/${d.id}/archivo`} titulo={d.nombre} onCerrar={() => setViendo(false)} />}

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Boton cargando={m.isPending && m.variables?.decision === 'APROBADO'} disabled={rechazando}
          onClick={() => m.mutate({ decision: 'APROBADO' })}><CircleCheck className="size-5" aria-hidden />Aprobar</Boton>
        <Boton variante="secundario" onClick={() => setRechazando(!rechazando)} aria-expanded={rechazando}><CircleX className="size-5" aria-hidden />Rechazar…</Boton>
      </div>

      {rechazando && (
        <form className="mt-3 space-y-3 rounded-xl bg-error-fondo p-4"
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
    </li>
  )
}

/** Todo lo que espera revisión de UNA propiedad: sus documentos y, si ya hay operación, los de su expediente. */
function GrupoPropiedad({ docs, destacada, onListo }: { docs: DocumentoLegal[]; destacada: boolean; onListo: () => void }) {
  const p = docs[0].propiedad
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (destacada) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, [destacada])
  const deLaPropiedad = docs.filter((d) => d.origen === 'PROPIEDAD')
  const delExpediente = docs.filter((d) => d.origen === 'EXPEDIENTE')
  const seccion = (titulo: string, lista: DocumentoLegal[]) => lista.length > 0 && (
    <section aria-label={titulo} className="mt-4">
      <h4 className="mb-2 text-sm font-semibold uppercase tracking-wide text-suave">{titulo}</h4>
      <ul>{lista.map((d) => <Revision key={d.id} d={d} onListo={onListo} />)}</ul>
    </section>
  )
  return (
    <div ref={ref} id={`propiedad-${p.id}`} className="scroll-mt-4">
      <Tarjeta className={destacada ? 'ring-2 ring-marca-600' : ''}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">{p.direccion}</h2>
            <p className="text-base text-suave">{[p.colonia, p.ciudad].filter(Boolean).join(', ')} · {TEXTO_OPERACION[p.tipo_operacion]}</p>
            {p.asesor && <p className="text-sm text-suave">Asesor: {p.asesor.nombre}</p>}
          </div>
          <Insignia tono="aviso">{docs.length} {docs.length === 1 ? 'documento por revisar' : 'documentos por revisar'}</Insignia>
        </div>
        {seccion('Documentos de la propiedad', deLaPropiedad)}
        {seccion('Expediente de la operación', delExpediente)}
      </Tarjeta>
    </div>
  )
}

export function Legal() {
  const qc = useQueryClient()
  const [params] = useSearchParams()
  const destacar = Number(params.get('propiedad')) || null
  const q = useQuery({ queryKey: ['legal'], queryFn: () => api<DocumentoLegal[]>('/legal/documentos'), refetchInterval: 60_000 })
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar los documentos.'}</Alerta>

  // Una tarjeta por propiedad, en el orden en que llegó lo más antiguo (la lista ya viene del más antiguo al más nuevo).
  const grupos = new Map<number, DocumentoLegal[]>()
  for (const d of q.data) grupos.set(d.propiedad.id, [...(grupos.get(d.propiedad.id) ?? []), d])
  const listo = () => qc.invalidateQueries({ queryKey: ['legal'] })
  return (
    <>
      <h1 className="text-2xl font-bold">Revisión documental</h1>
      <p className="mt-1 text-base text-suave">
        {grupos.size} {grupos.size === 1 ? 'propiedad espera' : 'propiedades esperan'} tu revisión ({q.data.length} {q.data.length === 1 ? 'documento' : 'documentos'}). Las más antiguas aparecen primero.
      </p>
      {destacar && !grupos.has(destacar) && q.data.length > 0 && (
        <p role="status" className="mt-4 rounded-xl bg-marca-50 p-3 text-base">Esa propiedad ya no tiene documentos por revisar.</p>
      )}
      <div className="mt-5 space-y-4">
        {q.data.length === 0 && <Vacio titulo="Todo al día" texto="No hay documentos pendientes. Te avisaremos cuando un Asesor suba uno nuevo." />}
        {[...grupos.entries()].map(([id, docs]) => <GrupoPropiedad key={id} docs={docs} destacada={id === destacar} onListo={listo} />)}
      </div>
    </>
  )
}
