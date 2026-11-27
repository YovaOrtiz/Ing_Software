import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Landmark, RefreshCw } from 'lucide-react'
import { api } from '../api'
import { Alerta, Boton, Campo, Insignia, Tarjeta } from './ui'
import { TEXTO_CREDITO, dinero, fechaCorta } from '../estatus'
import type { FichaOperacion, Institucion } from '../tipos'

const select = 'min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base'
const EN_TRAMITE = ['ENVIADA', 'EN_EVALUACION']

/** DI-12 en IU-11: solicitud de crédito hipotecario por el adaptador de la financiera y seguimiento de su estatus. */
export function Credito({ f, onListo }: { f: FichaOperacion; onListo: () => void }) {
  const qc = useQueryClient()
  const instituciones = useQuery({ queryKey: ['instituciones'], queryFn: () => api<Institucion[]>('/instituciones'), staleTime: 10 * 60_000 })
  const [nuevo, setNuevo] = useState(false)
  const [institucion, setInstitucion] = useState('')
  const [monto, setMonto] = useState('')
  const ultima = f.creditos[0]
  const enTramite = !!ultima && EN_TRAMITE.includes(ultima.estatus)
  const aprobado = ultima?.estatus === 'APROBADA'
  const rechazado = ultima?.estatus === 'RECHAZADA' && !f.pago_contado
  const abierta = f.estatus === 'EN_PROCESO'

  const refrescar = () => { onListo(); qc.invalidateQueries({ queryKey: ['operacion'] }) }
  const solicitar = useMutation({
    mutationFn: () => api(`/asesor/operaciones/${f.id}/creditos`, { method: 'POST', body: JSON.stringify({ institucionId: Number(institucion), monto: Number(monto) }) }),
    onSuccess: () => { setNuevo(false); setMonto(''); refrescar() },
  })
  const actualizar = useMutation({
    mutationFn: (id: number) => api(`/asesor/operaciones/${f.id}/creditos/${id}/actualizar`, { method: 'POST' }),
    onSuccess: refrescar,
  })
  const contado = useMutation({ mutationFn: () => api(`/asesor/operaciones/${f.id}/pago-contado`, { method: 'POST' }), onSuccess: refrescar })
  const error = (solicitar.error ?? actualizar.error ?? contado.error) as Error | null
  const mostrarForm = abierta && !aprobado && !enTramite && nuevo

  return (
    <Tarjeta className="mt-5">
      <h2 className="flex items-center gap-2 text-xl font-bold"><Landmark className="size-6 text-marca-700" aria-hidden />Crédito hipotecario</h2>
      <p className="mt-1 text-base text-suave">Opcional. Si el comprador no tiene el capital completo, Credix (la financiera) puede otorgarle el crédito: la venta se formaliza cuando lo apruebe o si deciden pagar de contado.</p>

      {f.pago_contado && <p className="mt-3"><Insignia tono="exito">Se pagará de contado</Insignia></p>}

      {f.creditos.length > 0 && (
        <ul className="mt-4 space-y-3">
          {f.creditos.map((c) => (
            <li key={c.id} className="rounded-xl border border-borde p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-base font-semibold">{c.institucion}</p>
                  <p className="text-base">{dinero(c.monto)}{c.folio && <span className="text-suave"> · Folio {c.folio}</span>}</p>
                  <p className="text-sm text-suave">Enviada el {fechaCorta(c.fecha_envio.slice(0, 10))}</p>
                </div>
                <Insignia tono={c.estatus === 'APROBADA' ? 'exito' : c.estatus === 'RECHAZADA' ? 'error' : 'aviso'}>{TEXTO_CREDITO[c.estatus]}</Insignia>
              </div>
              {c.requiere_coacreditado && <p className="mt-2 rounded-lg bg-amber-50 p-3 text-base text-amber-900">La institución pide un coacreditado para este monto.</p>}
              {EN_TRAMITE.includes(c.estatus) && abierta && (
                <div className="mt-3"><Boton variante="secundario" cargando={actualizar.isPending && actualizar.variables === c.id} onClick={() => actualizar.mutate(c.id)}><RefreshCw className="size-5" aria-hidden />Consultar estatus con la financiera</Boton></div>
              )}
            </li>
          ))}
        </ul>
      )}

      {rechazado && abierta && (
        <div className="mt-4 rounded-xl bg-amber-50 p-4 text-amber-900">
          <p className="text-base font-semibold">El crédito fue rechazado. ¿Qué hacen?</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Boton variante="secundario" onClick={() => setNuevo(true)}>Hacer una nueva solicitud</Boton>
            <Boton variante="secundario" cargando={contado.isPending} onClick={() => { if (window.confirm('¿Confirmas que la compra se pagará de contado?')) contado.mutate() }}>Pagar de contado</Boton>
          </div>
          <p className="mt-2 text-sm">También puedes cancelar la operación más abajo.</p>
        </div>
      )}

      {abierta && !ultima && !nuevo && <div className="mt-4"><Boton variante="secundario" onClick={() => setNuevo(true)}>Solicitar crédito hipotecario</Boton></div>}
      {mostrarForm && (
        <form className="mt-4 space-y-4 rounded-xl bg-marca-50 p-4" onSubmit={(e) => { e.preventDefault(); solicitar.mutate() }}>
          <div>
            <label htmlFor="inst" className="mb-1.5 block text-base font-medium">Institución</label>
            <select id="inst" className={select} value={institucion} onChange={(e) => { setInstitucion(e.target.value); solicitar.reset() }} required>
              <option value="">Elige una institución…</option>
              {instituciones.data?.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
            </select>
          </div>
          <Campo etiqueta="Monto del crédito (MXN)" type="number" inputMode="decimal" min="1" step="0.01" required value={monto}
            onChange={(e) => { setMonto(e.target.value); solicitar.reset() }} ayuda={`No puede pasar del precio pactado (${dinero(f.monto)}).`} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Boton type="submit" cargando={solicitar.isPending} disabled={!institucion || !Number(monto)}>Enviar solicitud</Boton>
            <Boton type="button" variante="secundario" onClick={() => setNuevo(false)}>Cancelar</Boton>
          </div>
        </form>
      )}
      {error && <div className="mt-3"><Alerta>{error.message}</Alerta></div>}
    </Tarjeta>
  )
}
