import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, Mail, MapPinned, Phone, Send } from 'lucide-react'
import { api } from '../api'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { TEXTO_INMUEBLE, TEXTO_OPERACION, hace } from '../estatus'
import type { SolicitudSinPlaza, PanelSinPlaza } from '../tipos'

const area = 'w-full rounded-xl border border-borde bg-white p-3 text-base'

function Solicitud({ s }: { s: SolicitudSinPlaza }) {
  const qc = useQueryClient()
  const [modo, setModo] = useState<'rechazar' | null>(null)
  const [nota, setNota] = useState('')
  const listo = () => { setModo(null); qc.invalidateQueries({ queryKey: ['sin-plaza'] }); qc.invalidateQueries({ queryKey: ['notificaciones'] }) }
  const rechazar = useMutation({ mutationFn: () => api(`/comercial/sin-plaza/${s.id}/rechazar`, { method: 'POST', body: JSON.stringify({ nota: nota.trim() || undefined }) }), onSuccess: listo })
  const error = rechazar.error as Error | null
  return (
    <Tarjeta>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{s.direccion}</h2>
          <p className="text-base text-suave">{[s.colonia, s.ciudad].filter(Boolean).join(', ')} · {TEXTO_INMUEBLE[s.tipo_inmueble]} · {TEXTO_OPERACION[s.tipo_operacion]}</p>
          <p className="text-sm text-suave">Registrada {hace(s.fecha_registro)}</p>
        </div>
        <Insignia tono="aviso"><MapPinned className="size-4" aria-hidden />Ciudad escrita: {s.ciudad}</Insignia>
      </div>
      <div className="mt-4 rounded-xl bg-marca-50 p-4">
        <p className="text-base font-semibold">Dueño: {s.dueno.nombre}</p>
        <div className="mt-1 flex flex-wrap gap-x-5">
          <a href={`tel:${s.dueno.telefono}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Phone className="size-4" aria-hidden />{s.dueno.telefono}</a>
          <a href={`mailto:${s.dueno.correo}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Mail className="size-4" aria-hidden />{s.dueno.correo}</a>
        </div>
      </div>

      {!modo && (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Boton onClick={() => setModo('rechazar')}><Ban className="size-5" aria-hidden />Rechazar: no tenemos plaza</Boton>
        </div>
      )}

      {modo === 'rechazar' && (
        <div className="mt-4 space-y-3 rounded-xl border border-borde p-4">
          <p className="text-base font-semibold">Esto es lo que recibirá el dueño:</p>
          <p className="rounded-xl bg-slate-50 p-3 text-base">{s.mensaje}</p>
          <div>
            <label htmlFor={`nota-${s.id}`} className="mb-1.5 block text-base font-medium">Nota para el dueño (opcional)</label>
            <textarea id={`nota-${s.id}`} rows={2} maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} className={area} placeholder="Ej. Pronto abriremos en tu ciudad." />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Boton cargando={rechazar.isPending} onClick={() => rechazar.mutate()}><Send className="size-5" aria-hidden />Enviar rechazo</Boton>
            <Boton variante="secundario" onClick={() => { setModo(null); rechazar.reset() }}>Cancelar</Boton>
          </div>
        </div>
      )}

      {error && <div className="mt-3"><Alerta>{error.message}</Alerta></div>}
    </Tarjeta>
  )
}

/** Gerencia Comercial: propiedades registradas en ciudades donde SAGI no tiene plaza. */
export function SinPlaza() {
  const q = useQuery({ queryKey: ['sin-plaza'], queryFn: () => api<PanelSinPlaza>('/comercial/sin-plaza'), refetchInterval: 60_000 })
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar las solicitudes.'}</Alerta>
  const { solicitudes, cobertura } = q.data
  return (
    <>
      <h1 className="text-2xl font-bold">Solicitudes sin plaza</h1>
      <p className="mt-1 text-base text-suave">Propiedades que un dueño registró en una ciudad donde SAGI no tiene oficina. Puedes rechazarlas y el dueño recibe un aviso con las plazas que tenemos y sus rangos de precio.</p>
      <p className="mt-3 rounded-xl bg-marca-50 p-3 text-base"><strong>Hoy tenemos plaza en:</strong> {cobertura}.</p>
      <div className="mt-5 space-y-4">
        {solicitudes.length === 0
          ? <Vacio titulo="No hay solicitudes sin plaza" texto="Cuando un dueño registre una propiedad en una ciudad sin oficina de SAGI, aparecerá aquí." />
          : solicitudes.map((s) => <Solicitud key={s.id} s={s} />)}
      </div>
    </>
  )
}
