import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CircleAlert, CircleCheck, Eye, Upload } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { Cobros } from '../componentes/Cobros'
import { Credito } from '../componentes/Credito'
import { Visor } from '../componentes/Visor'
import { Alerta, Boton, Campo, Cargando, Insignia, Tarjeta } from '../componentes/ui'
import { TEXTO_OPERACION_ESTATUS, dinero, fecha, hoyISO } from '../estatus'
import type { DocumentoFicha, FichaOperacion } from '../tipos'

const TIPOS_EXPEDIENTE = [
  { tipo: 'CONTRATO', nombre: 'Contrato', requerido: true },
  { tipo: 'IDENTIFICACION', nombre: 'Identificación de las partes', requerido: true },
  { tipo: 'OTRO', nombre: 'Otro documento', requerido: false },
]
const areaClase = 'min-h-24 w-full rounded-xl border border-borde bg-white px-4 py-3 text-base'

function FilaDocumento({ tipo, nombre, requerido, docs, f, onListo }: { tipo: string; nombre: string; requerido: boolean; docs: DocumentoFicha[]; f: FichaOperacion; onListo: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [viendo, setViendo] = useState(false)
  const vigente = docs.length ? docs.reduce((a, b) => (b.id > a.id ? b : a)) : null
  const subir = useMutation({
    mutationFn: (a: File) => {
      const fd = new FormData()
      fd.append('tipo', tipo)
      fd.append('archivo', a)
      return api(`/asesor/operaciones/${f.id}/documentos`, { method: 'POST', body: fd })
    },
    onSettled: onListo,
  })
  const tono = !vigente ? 'neutro' : vigente.estatus === 'APROBADO' ? 'exito' : vigente.estatus === 'RECHAZADO' ? 'error' : 'aviso'
  const texto = !vigente ? (requerido ? 'Falta subir' : 'Opcional') : vigente.estatus === 'APROBADO' ? 'Aprobado' : vigente.estatus === 'RECHAZADO' ? 'Rechazado' : 'En revisión'
  return (
    <li className="rounded-xl border border-borde p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-base font-semibold">{nombre}</p>
        <Insignia tono={tono}>{texto}</Insignia>
      </div>
      {vigente?.estatus === 'RECHAZADO' && vigente.observaciones && <p className="mt-2 rounded-lg bg-error-fondo p-3 text-base text-error"><strong>Observación del Área Legal:</strong> {vigente.observaciones}</p>}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        {f.estatus === 'EN_PROCESO' && (
          <>
            <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" aria-label={`Elegir archivo de ${nombre}`}
              onChange={(e) => { const a = e.target.files?.[0]; e.target.value = ''; if (a) subir.mutate(a) }} />
            <Boton variante="secundario" cargando={subir.isPending} onClick={() => input.current?.click()}>
              <Upload className="size-5" aria-hidden />{vigente ? (vigente.estatus === 'RECHAZADO' ? 'Subir versión corregida' : 'Reemplazar') : 'Subir archivo'}
            </Boton>
          </>
        )}
        {vigente && <Boton variante="secundario" onClick={() => setViendo(!viendo)} aria-expanded={viendo}><Eye className="size-5" aria-hidden />{viendo ? 'Ocultar' : 'Ver'}</Boton>}
      </div>
      {viendo && vigente && <Visor ruta={`/documentos/${vigente.id}/archivo`} titulo={nombre} onCerrar={() => setViendo(false)} />}
      {subir.isError && <div className="mt-3"><Alerta>{(subir.error as Error).message}</Alerta></div>}
    </li>
  )
}

function Formalizar({ f, onListo }: { f: FichaOperacion; onListo: () => void }) {
  const [firma, setFirma] = useState(hoyISO())
  const m = useMutation({ mutationFn: () => api(`/asesor/operaciones/${f.id}/formalizar`, { method: 'POST', body: JSON.stringify({ fecha_firma: firma }) }), onSuccess: onListo })
  return (
    <>
      {f.bloqueos.length > 0 ? (
        <div className="rounded-xl bg-amber-50 p-4 text-amber-900">
          <p className="flex items-center gap-2 text-base font-semibold"><CircleAlert className="size-5" aria-hidden />Todavía no se puede formalizar</p>
          <ul className="mt-2 list-disc space-y-1 pl-6 text-base">{f.bloqueos.map((b) => <li key={b}>{b}</li>)}</ul>
        </div>
      ) : <p className="flex items-center gap-2 text-base font-medium text-exito"><CircleCheck className="size-5" aria-hidden />El expediente está aprobado: puedes formalizar.</p>}
      <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); if (window.confirm(`Se registrará la firma del ${fecha(firma)}, se calcularán las comisiones y la propiedad quedará ${f.tipo === 'VENTA' ? 'vendida' : 'rentada'}. ¿Continuar?`)) m.mutate() }}>
        <Campo etiqueta="Fecha de firma ante el notario" type="date" required value={firma} onChange={(e) => { setFirma(e.target.value); m.reset() }} />
        <Boton type="submit" cargando={m.isPending} disabled={f.bloqueos.length > 0 || !firma}>Formalizar ante notario</Boton>
        {m.isError && <Alerta>{(m.error as Error).message}</Alerta>}
      </form>
    </>
  )
}

function Motivo({ f, accion, titulo, boton, onListo }: { f: FichaOperacion; accion: 'posponer' | 'cancelar'; titulo: string; boton: string; onListo: () => void }) {
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const m = useMutation({ mutationFn: () => api(`/asesor/operaciones/${f.id}/${accion}`, { method: 'POST', body: JSON.stringify({ motivo: motivo.trim() }) }), onSuccess: () => { setAbierto(false); setMotivo(''); onListo() } })
  if (!abierto) return <Boton variante="secundario" onClick={() => setAbierto(true)}>{titulo}</Boton>
  return (
    <form className="space-y-3 rounded-xl bg-marca-50 p-4" onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
      <label htmlFor={`m-${accion}`} className="block text-base font-medium">Motivo (queda registrado)</label>
      <textarea id={`m-${accion}`} className={areaClase} value={motivo} minLength={5} maxLength={255} required onChange={(e) => setMotivo(e.target.value)} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Boton type="submit" cargando={m.isPending} disabled={motivo.trim().length < 5}>{boton}</Boton>
        <Boton type="button" variante="secundario" onClick={() => setAbierto(false)}>Volver</Boton>
      </div>
      {m.isError && <Alerta>{(m.error as Error).message}</Alerta>}
    </form>
  )
}

export function Operacion() {
  const { id } = useParams()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['operacion', id], queryFn: () => api<FichaOperacion>(`/asesor/operaciones/${id}`) })
  const refrescar = () => { qc.invalidateQueries({ queryKey: ['operacion', id] }); qc.invalidateQueries({ queryKey: ['ofertas-asesor'] }); qc.invalidateQueries({ queryKey: ['legal'] }) }
  const reanudar = useMutation({ mutationFn: () => api(`/asesor/operaciones/${id}/reanudar`, { method: 'POST' }), onSuccess: refrescar })

  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar la operación.'}</Alerta>
  const f = q.data
  const abierta = f.estatus === 'EN_PROCESO' || f.estatus === 'POSPUESTA'
  return (
    <>
      <Link to="/ofertas" className="inline-flex min-h-11 items-center gap-1.5 text-base font-medium text-marca-700"><ArrowLeft className="size-5" aria-hidden />Ofertas</Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{f.tipo === 'VENTA' ? 'Venta' : 'Arrendamiento'} · {f.propiedad.direccion}</h1>
          <p className="text-base text-suave">{[f.propiedad.colonia, f.propiedad.ciudad].filter(Boolean).join(', ')}</p>
        </div>
        <Insignia tono={f.estatus === 'FORMALIZADA' ? 'exito' : f.estatus === 'CANCELADA' ? 'error' : f.estatus === 'POSPUESTA' ? 'aviso' : 'marca'}>{TEXTO_OPERACION_ESTATUS[f.estatus]}</Insignia>
      </div>

      <Tarjeta className="mt-5">
        <dl className="grid gap-x-6 gap-y-3 text-base sm:grid-cols-2">
          <div><dt className="text-sm text-suave">{f.tipo === 'VENTA' ? 'Precio pactado' : 'Renta mensual'}</dt><dd className="text-xl font-bold">{dinero(f.monto)}</dd></div>
          <div><dt className="text-sm text-suave">Notario</dt><dd className="font-semibold">{f.notario.nombre}{f.notario.telefono && ` · ${f.notario.telefono}`}</dd></div>
          <div><dt className="text-sm text-suave">Dueño</dt><dd className="font-semibold">{f.dueno.nombre} · {f.dueno.telefono}</dd></div>
          <div><dt className="text-sm text-suave">{f.tipo === 'VENTA' ? 'Comprador' : 'Inquilino'}</dt><dd className="font-semibold">{f.cliente.nombre} · {f.cliente.telefono}</dd></div>
          {f.arrendamiento && <>
            <div><dt className="text-sm text-suave">Inicio y plazo</dt><dd className="font-semibold">{fecha(f.arrendamiento.fecha_inicio)} · {f.arrendamiento.plazo_meses} meses</dd></div>
            <div><dt className="text-sm text-suave">Depósito</dt><dd className="font-semibold">{dinero(f.arrendamiento.deposito) ?? 'Sin depósito'}{f.arrendamiento.con_administracion && ' · Con administración de SAGI'}</dd></div>
          </>}
          {f.fecha_firma && <div><dt className="text-sm text-suave">Firma ante notario</dt><dd className="font-semibold">{fecha(f.fecha_firma)}</dd></div>}
        </dl>
      </Tarjeta>

      {f.estatus === 'POSPUESTA' && (
        <div className="mt-4 rounded-xl bg-amber-50 p-4 text-amber-900">
          <p className="text-base font-semibold">El cierre está pospuesto</p>
          {f.motivo_posposicion && <p className="mt-1 text-base">{f.motivo_posposicion}</p>}
          <div className="mt-3"><Boton cargando={reanudar.isPending} onClick={() => reanudar.mutate()}>Reanudar el cierre</Boton></div>
          {reanudar.isError && <div className="mt-3"><Alerta>{(reanudar.error as Error).message}</Alerta></div>}
        </div>
      )}
      {f.estatus === 'CANCELADA' && <div className="mt-4"><Alerta>Operación cancelada{f.motivo_cancelacion ? `: ${f.motivo_cancelacion}` : '.'} La propiedad volvió a estar publicada.</Alerta></div>}

      {f.estatus === 'FORMALIZADA' && (
        <Tarjeta className="mt-5">
          <h2 className="text-xl font-bold">Comisiones</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {f.comisiones.map((c) => (
              <li key={c.beneficiario} className="rounded-xl bg-marca-50 p-4">
                <p className="text-sm text-suave">{c.beneficiario === 'ASESOR' ? 'Comisión del asesor' : 'SAGI'} · {c.porcentaje} %</p>
                <p className="text-2xl font-bold">{dinero(c.monto)}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex items-center gap-2 text-base font-medium text-exito"><CircleCheck className="size-5" aria-hidden />Expediente cerrado. La propiedad quedó {f.tipo === 'VENTA' ? 'vendida' : 'rentada'}.</p>
        </Tarjeta>
      )}

      {f.estatus !== 'CANCELADA' && (
        <Tarjeta className="mt-5">
          <h2 className="text-xl font-bold">Expediente legal</h2>
          <p className="mt-1 text-base text-suave">Sube el contrato y la identificación de las partes (PDF, JPG o PNG, hasta 10 MB). El Área Legal los revisa antes de formalizar.</p>
          <ul className="mt-4 space-y-3">
            {TIPOS_EXPEDIENTE.map((t) => <FilaDocumento key={t.tipo} {...t} docs={f.documentos.filter((d) => d.tipo === t.tipo)} f={f} onListo={refrescar} />)}
          </ul>
        </Tarjeta>
      )}

      {f.tipo === 'VENTA' && (f.estatus === 'EN_PROCESO' || f.estatus === 'POSPUESTA' || f.creditos.length > 0) && <Credito f={f} onListo={refrescar} />}

      {f.pagos.length > 0 && (
        <Tarjeta className="mt-5">
          <h2 className="text-xl font-bold">Cobros de la renta</h2>
          <p className="mt-1 mb-3 text-base text-suave">SAGI administra esta renta: los pagos los registra Gerencia de Administración de Propiedades.</p>
          <Cobros pagos={f.pagos} />
        </Tarjeta>
      )}

      {f.estatus !== 'CANCELADA' && f.estatus !== 'FORMALIZADA' && <Tarjeta className="mt-5"><h2 className="mb-3 text-xl font-bold">Formalización</h2><Formalizar f={f} onListo={refrescar} /></Tarjeta>}

      {abierta && (
        <div className="mt-5 space-y-3">
          {f.estatus === 'EN_PROCESO' && <Motivo f={f} accion="posponer" titulo="Posponer el cierre" boton="Posponer cierre" onListo={refrescar} />}
          <Motivo f={f} accion="cancelar" titulo="Cancelar la operación" boton="Cancelar operación" onListo={refrescar} />
        </div>
      )}
    </>
  )
}
