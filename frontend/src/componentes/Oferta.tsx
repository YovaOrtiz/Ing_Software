import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { CircleAlert, FileCheck2, HandCoins } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Alerta, Boton, Campo, Insignia, Tarjeta } from './ui'
import { DOCS_OFERTA, TEXTO_OFERTA_CLIENTE, dinero } from '../estatus'
import type { FichaCatalogo } from '../tipos'

/** IU-05 (DI-09): oferta de compra o solicitud de renta. El botón explica qué falta antes de enviar (RNF-03). */
export function Oferta({ f, onListo }: { f: FichaCatalogo; onListo: () => void }) {
  const esVenta = f.tipo_operacion === 'VENTA'
  const [abierto, setAbierto] = useState(false)
  const [monto, setMonto] = useState(String((esVenta ? f.precio : f.monto_renta) ?? ''))
  const [archivos, setArchivos] = useState<Record<string, File>>({})
  const m = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('propiedadId', String(f.id))
      fd.append('monto', monto)
      for (const [tipo, a] of Object.entries(archivos)) fd.append(tipo, a)
      return api('/ofertas', { method: 'POST', body: fd })
    },
    onSuccess: onListo,
  })
  const faltan = f.documentosOferta.requeridos.filter((t) => !archivos[t])
  const motivo = !Number(monto) ? 'Escribe el monto de tu oferta.' : faltan.length ? `Faltan: ${faltan.map((t) => DOCS_OFERTA[t]).join(', ')}.` : null
  const titulo = esVenta ? 'Hacer una oferta' : 'Solicitar la renta'

  if (f.esMia) return null
  if (f.oferta)
    return (
      <Tarjeta className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><HandCoins className="size-5 text-marca-700" aria-hidden />Tu oferta</h2>
          <Insignia tono={f.oferta.estatus === 'CONTRAOFERTA' ? 'aviso' : 'marca'}>{TEXTO_OFERTA_CLIENTE[f.oferta.estatus]}</Insignia>
        </div>
        <p className="mt-2 text-base">Ofreciste <strong>{dinero(f.oferta.monto)}</strong>{f.oferta.monto_contraoferta != null && <> · El dueño propone <strong>{dinero(f.oferta.monto_contraoferta)}</strong></>}.</p>
        <Link to="/actividad" className="mt-3 inline-flex min-h-11 items-center text-base font-semibold text-marca-700 underline">Ver y responder en Mi actividad</Link>
      </Tarjeta>
    )
  if (!abierto)
    return <div className="mt-5"><Boton variante="secundario" onClick={() => setAbierto(true)}><HandCoins className="size-5" aria-hidden />{titulo}</Boton></div>
  return (
    <Tarjeta className="mt-5">
      <h2 className="text-lg font-semibold">{titulo}</h2>
      <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
        <Campo etiqueta={esVenta ? 'Tu oferta (MXN)' : 'Renta mensual que propones (MXN)'} type="number" inputMode="decimal" min="1" step="0.01" required
          value={monto} onChange={(e) => { setMonto(e.target.value); m.reset() }}
          ayuda={`El dueño pide ${dinero(esVenta ? f.precio : f.monto_renta)}${esVenta ? '' : ' al mes'}.`} />
        <fieldset>
          <legend className="mb-2 text-base font-medium">{f.documentosOferta.requeridos.length ? 'Documentos para tu solicitud' : 'Documentos (opcionales)'}</legend>
          {f.documentosOferta.requeridos.length > 0 && <p className="mb-3 text-sm text-suave">Para solicitar una renta necesitamos tus documentos. PDF, JPG o PNG, hasta 10 MB cada uno.</p>}
          <ul className="space-y-3">
            {f.documentosOferta.permitidos.map((t) => {
              const req = f.documentosOferta.requeridos.includes(t)
              return (
                <li key={t} className="rounded-xl border border-borde p-3">
                  <label htmlFor={`doc-${t}`} className="flex flex-wrap items-center justify-between gap-2 text-base font-medium">
                    <span>{DOCS_OFERTA[t]}{req && <span className="text-error"> *</span>}</span>
                    {archivos[t] && <span className="inline-flex items-center gap-1 text-sm font-medium text-exito"><FileCheck2 className="size-4" aria-hidden />{archivos[t].name}</span>}
                  </label>
                  <input id={`doc-${t}`} type="file" accept="application/pdf,image/jpeg,image/png" className="mt-2 block w-full text-base"
                    onChange={(e) => { const a = e.target.files?.[0]; setArchivos((p) => { const n = { ...p }; if (a) n[t] = a; else delete n[t]; return n }); m.reset() }} />
                </li>
              )
            })}
          </ul>
        </fieldset>
        {motivo && <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-base text-amber-900"><CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{motivo}</p>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Boton type="submit" cargando={m.isPending} disabled={!!motivo}>{esVenta ? 'Enviar mi oferta' : 'Enviar mi solicitud'}</Boton>
          <Boton type="button" variante="secundario" onClick={() => setAbierto(false)}>Cancelar</Boton>
        </div>
        {m.isError && <Alerta>{(m.error as Error).message}</Alerta>}
      </form>
    </Tarjeta>
  )
}
