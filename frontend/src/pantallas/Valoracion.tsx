import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CircleAlert, CircleCheck, Eye, ImagePlus, Trash2, Upload } from 'lucide-react'
import { api } from '../api'
import { Miniatura, Visor } from '../componentes/Visor'
import { Alerta, Boton, Campo, Cargando, Insignia, Tarjeta } from '../componentes/ui'
import { DOCS_PROPIEDAD, TEXTO_ESTATUS_INTERNO, TEXTO_INMUEBLE, TEXTO_OPERACION, dinero, fecha } from '../estatus'
import type { DocumentoFicha, EdicionHistorial, FichaValoracion } from '../tipos'

const EDITABLE = ['ASIGNADA', 'VALORADA', 'EN_PAUSA']

const areaClase = 'min-h-28 w-full rounded-xl border border-borde bg-white px-4 py-3 text-base'

function Seccion({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <Tarjeta className="mt-5">
      <h2 className="flex items-center gap-3 text-xl font-bold">
        <span className="grid size-8 place-items-center rounded-full bg-marca-700 text-base text-white" aria-hidden>{n}</span>{titulo}
      </h2>
      <div className="mt-4">{children}</div>
    </Tarjeta>
  )
}

function Valoracion({ f, onListo }: { f: FichaValoracion; onListo: () => void }) {
  const esVenta = f.tipo_operacion === 'VENTA'
  const [monto, setMonto] = useState(String((esVenta ? f.precio : f.monto_renta) ?? ''))
  const [descripcion, setDescripcion] = useState(f.descripcion ?? '')
  const [condiciones, setCondiciones] = useState(f.condiciones ?? '')
  const m = useMutation({
    mutationFn: () => api(`/asesor/propiedades/${f.id}/valoracion`, {
      method: 'PUT',
      body: JSON.stringify({ [esVenta ? 'precio' : 'monto_renta']: Number(monto), descripcion, condiciones }),
    }),
    onSuccess: onListo,
  })
  const enviar = (e: FormEvent) => { e.preventDefault(); m.mutate() }
  return (
    <form onSubmit={enviar} className="space-y-4">
      <Campo etiqueta={esVenta ? 'Precio de venta (MXN)' : 'Renta mensual (MXN)'} type="number" inputMode="decimal" min="1" step="0.01" required
        value={monto} onChange={(e) => { setMonto(e.target.value); m.reset() }} />
      <div>
        <label htmlFor="desc" className="mb-1.5 block text-base font-medium">Descripción para el catálogo</label>
        <textarea id="desc" className={areaClase} maxLength={4000} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
      </div>
      <div>
        <label htmlFor="cond" className="mb-1.5 block text-base font-medium">Condiciones {esVenta ? 'de la venta' : 'de la renta'}</label>
        <textarea id="cond" className={areaClase} maxLength={2000} value={condiciones} onChange={(e) => setCondiciones(e.target.value)} />
      </div>
      <Boton type="submit" cargando={m.isPending} disabled={!Number(monto)}>Guardar valoración</Boton>
      {m.isSuccess && <p role="status" className="flex items-center gap-2 text-base font-medium text-exito"><CircleCheck className="size-5" aria-hidden />Valoración guardada.</p>}
      {m.isError && <Alerta>{(m.error as Error).message}</Alerta>}
    </form>
  )
}

function Fotos({ f, onListo }: { f: FichaValoracion; onListo: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const subir = useMutation({
    mutationFn: async (archivos: File[]) => {
      for (const a of archivos) {
        const fd = new FormData()
        fd.append('archivo', a)
        await api(`/asesor/propiedades/${f.id}/fotos`, { method: 'POST', body: fd })
      }
    },
    onSettled: onListo,
  })
  const quitar = useMutation({
    mutationFn: (id: number) => api(`/asesor/propiedades/${f.id}/fotos/${id}`, { method: 'DELETE' }),
    onSuccess: onListo,
  })
  const error = (subir.error ?? quitar.error) as Error | null
  return (
    <>
      {f.fotos.length === 0 && <p className="mb-3 text-base text-suave">Aún no hay fotografías. Sube las mejores del inmueble (JPG, PNG o WEBP, hasta 5 MB cada una).</p>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {f.fotos.map((x, i) => (
          <li key={x.id} className="relative">
            <Miniatura ruta={`/fotos/${x.id}/archivo`} alt={x.descripcion ?? `Foto ${i + 1}`} />
            <button onClick={() => { if (window.confirm('¿Quitar esta foto?')) quitar.mutate(x.id) }} aria-label={`Quitar foto ${i + 1}`}
              className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-white/90 text-error shadow"><Trash2 className="size-5" aria-hidden /></button>
          </li>
        ))}
      </ul>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" aria-label="Elegir fotografías"
        onChange={(e) => { const a = [...(e.target.files ?? [])]; e.target.value = ''; if (a.length) subir.mutate(a) }} />
      <div className="mt-4"><Boton variante="secundario" cargando={subir.isPending} onClick={() => input.current?.click()}><ImagePlus className="size-5" aria-hidden />Agregar fotos</Boton></div>
      {error && <div className="mt-3"><Alerta>{error.message}</Alerta></div>}
    </>
  )
}

function FilaDocumento({ tipo, nombre, requerido, docs, f, onListo }: { tipo: string; nombre: string; requerido: boolean; docs: DocumentoFicha[]; f: FichaValoracion; onListo: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [viendo, setViendo] = useState<DocumentoFicha | null>(null)
  const vigente = docs.length ? docs.reduce((a, b) => (b.id > a.id ? b : a)) : null
  const subir = useMutation({
    mutationFn: (a: File) => {
      const fd = new FormData()
      fd.append('tipo', tipo)
      fd.append('archivo', a)
      return api(`/asesor/propiedades/${f.id}/documentos`, { method: 'POST', body: fd })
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
      {vigente?.estatus === 'RECHAZADO' && vigente.observaciones && (
        <p className="mt-2 rounded-lg bg-error-fondo p-3 text-base text-error"><strong>Observación del Área Legal:</strong> {vigente.observaciones}</p>
      )}
      {EDITABLE.includes(f.estatus) && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" aria-label={`Elegir archivo de ${nombre}`}
            onChange={(e) => { const a = e.target.files?.[0]; e.target.value = ''; if (a) subir.mutate(a) }} />
          <Boton variante="secundario" cargando={subir.isPending} onClick={() => input.current?.click()}>
            <Upload className="size-5" aria-hidden />{vigente ? (vigente.estatus === 'RECHAZADO' ? 'Subir versión corregida' : 'Reemplazar') : 'Subir archivo'}
          </Boton>
          {vigente && <Boton variante="secundario" onClick={() => setViendo(viendo ? null : vigente)}><Eye className="size-5" aria-hidden />{viendo ? 'Ocultar' : 'Ver'}</Boton>}
        </div>
      )}
      {viendo && <Visor ruta={`/documentos/${viendo.id}/archivo`} titulo={nombre} onCerrar={() => setViendo(null)} />}
      {subir.isError && <div className="mt-3"><Alerta>{(subir.error as Error).message}</Alerta></div>}
    </li>
  )
}

function Documentos({ f, onListo }: { f: FichaValoracion; onListo: () => void }) {
  return (
    <>
      <p className="mb-3 text-base text-suave">Sube cada documento en PDF, JPG o PNG (hasta 10 MB). El Área Legal los revisa antes de publicar.</p>
      <ul className="space-y-3">
        {DOCS_PROPIEDAD.map((d) => (
          <FilaDocumento key={d.tipo} {...d} docs={f.documentos.filter((x) => x.tipo === d.tipo)} f={f} onListo={onListo} />
        ))}
      </ul>
    </>
  )
}

function Publicar({ f, onListo }: { f: FichaValoracion; onListo: () => void }) {
  const m = useMutation({ mutationFn: () => api(`/asesor/propiedades/${f.id}/publicar`, { method: 'POST' }), onSuccess: onListo })
  const pausa = useMutation({
    mutationFn: (motivo: string) => api(`/asesor/propiedades/${f.id}/pausar`, { method: 'POST', body: JSON.stringify({ motivo }) }),
    onSuccess: onListo,
  })
  const [pausando, setPausando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const bloqueos = f.bloqueos
  return (
    <>
      {bloqueos.length > 0 ? (
        <div className="rounded-xl bg-amber-50 p-4 text-amber-900">
          <p className="flex items-center gap-2 text-base font-semibold"><CircleAlert className="size-5" aria-hidden />Todavía no se puede publicar</p>
          <ul className="mt-2 list-disc space-y-1 pl-6 text-base">{bloqueos.map((b) => <li key={b}>{b}</li>)}</ul>
        </div>
      ) : (
        <p className="flex items-center gap-2 text-base font-medium text-exito"><CircleCheck className="size-5" aria-hidden />Todo en orden: puedes publicarla.</p>
      )}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Boton disabled={bloqueos.length > 0} cargando={m.isPending}
          onClick={() => { if (window.confirm('Al publicar, la propiedad aparecerá en el catálogo. ¿Continuar?')) m.mutate() }}>Publicar propiedad</Boton>
        {f.tipo_operacion === 'RENTA' && f.estatus !== 'EN_PAUSA' && <Boton variante="secundario" onClick={() => setPausando(!pausando)} aria-expanded={pausando}>Pausar: no es habitable</Boton>}
      </div>
      {pausando && (
        <form className="mt-4 space-y-3 rounded-xl bg-marca-50 p-4" onSubmit={(e) => { e.preventDefault(); pausa.mutate(motivo) }}>
          <label htmlFor="motivo" className="block text-base font-medium">Motivo de la pausa (lo verá el dueño)</label>
          <textarea id="motivo" className={areaClase} value={motivo} minLength={5} maxLength={255} required onChange={(e) => setMotivo(e.target.value)} />
          <Boton type="submit" cargando={pausa.isPending} disabled={motivo.trim().length < 5}>Pausar propiedad</Boton>
        </form>
      )}
      {(m.isError || pausa.isError) && <div className="mt-3"><Alerta>{((m.error ?? pausa.error) as Error).message}</Alerta></div>}
    </>
  )
}

function EditarPublicada({ f, onListo }: { f: FichaValoracion; onListo: () => void }) {
  const esVenta = f.tipo_operacion === 'VENTA'
  const [monto, setMonto] = useState(String((esVenta ? f.precio : f.monto_renta) ?? ''))
  const [descripcion, setDescripcion] = useState(f.descripcion ?? '')
  const historial = useQuery({ queryKey: ['historial-edicion', f.id], queryFn: () => api<EdicionHistorial[]>(`/asesor/propiedades/${f.id}/historial-edicion`) })
  const m = useMutation({
    mutationFn: () => api<{ cambios: number }>(`/asesor/propiedades/${f.id}/ficha`, {
      method: 'PATCH', body: JSON.stringify({ [esVenta ? 'precio' : 'monto_renta']: Number(monto), descripcion }),
    }),
    onSuccess: () => { historial.refetch(); onListo() },
  })
  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); m.mutate() }} className="space-y-4">
        <Campo etiqueta={esVenta ? 'Precio de venta (MXN)' : 'Renta mensual (MXN)'} type="number" min="1" step="0.01" required value={monto} onChange={(e) => { setMonto(e.target.value); m.reset() }} />
        <div>
          <label htmlFor="d2" className="mb-1.5 block text-base font-medium">Descripción</label>
          <textarea id="d2" className={areaClase} maxLength={4000} value={descripcion} onChange={(e) => { setDescripcion(e.target.value); m.reset() }} />
        </div>
        <Boton type="submit" cargando={m.isPending} disabled={!Number(monto)}>Guardar cambios</Boton>
        {m.isSuccess && <p role="status" className="text-base font-medium text-exito">{m.data.cambios ? 'Cambios guardados y registrados.' : 'No hay cambios que guardar.'}</p>}
        {m.isError && <Alerta>{(m.error as Error).message}</Alerta>}
      </form>
      <h3 className="mt-6 text-lg font-semibold">Historial de cambios</h3>
      {historial.data?.length === 0 && <p className="mt-1 text-base text-suave">Todavía no se ha editado la ficha.</p>}
      <ul className="mt-2 space-y-2">
        {historial.data?.map((h) => (
          <li key={h.id} className="rounded-xl bg-slate-50 p-3 text-base">
            <span className="font-semibold capitalize">{h.campo}</span> · {fecha(h.fecha)}
            <br /><span className="text-suave">{h.campo === 'precio' || h.campo === 'renta' ? `${dinero(h.valor_anterior) ?? '—'} → ${dinero(h.valor_nuevo)}` : h.campo === 'descripcion' ? 'Descripción actualizada' : h.valor_nuevo}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

export function FichaPropiedad() {
  const { id } = useParams()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['ficha', id], queryFn: () => api<FichaValoracion>(`/asesor/propiedades/${id}`) })
  const refrescar = () => { qc.invalidateQueries({ queryKey: ['ficha', id] }); qc.invalidateQueries({ queryKey: ['valoraciones'] }); qc.invalidateQueries({ queryKey: ['casos'] }) }
  const reanudar = useMutation({ mutationFn: () => api(`/asesor/propiedades/${id}/reanudar`, { method: 'POST' }), onSuccess: refrescar })

  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar la propiedad.'}</Alerta>
  const f = q.data
  const publicada = f.estatus === 'PUBLICADA'
  return (
    <>
      <Link to="/casos" className="inline-flex min-h-11 items-center gap-1.5 text-base font-medium text-marca-700"><ArrowLeft className="size-5" aria-hidden />Mis casos</Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{f.direccion}</h1>
          <p className="text-base text-suave">{[f.colonia, f.ciudad].filter(Boolean).join(', ')} · {TEXTO_INMUEBLE[f.tipo_inmueble]} · {TEXTO_OPERACION[f.tipo_operacion]} · Dueño: {f.dueno}</p>
        </div>
        <Insignia tono={f.estatus === 'EN_PAUSA' ? 'aviso' : publicada ? 'exito' : 'marca'}>{TEXTO_ESTATUS_INTERNO[f.estatus]}</Insignia>
      </div>

      {f.estatus === 'EN_PAUSA' && (
        <div className="mt-4 rounded-xl bg-amber-50 p-4 text-amber-900">
          <p className="text-base font-semibold">Esta propiedad está en pausa</p>
          {f.motivoPausa && <p className="mt-1 text-base">{f.motivoPausa}</p>}
          <div className="mt-3"><Boton cargando={reanudar.isPending} onClick={() => reanudar.mutate()}>Ya lo resolví: reanudar</Boton></div>
          {reanudar.isError && <div className="mt-3"><Alerta>{(reanudar.error as Error).message}</Alerta></div>}
        </div>
      )}

      {EDITABLE.includes(f.estatus) && <Seccion n={1} titulo="Valoración"><Valoracion f={f} onListo={refrescar} /></Seccion>}
      <Seccion n={EDITABLE.includes(f.estatus) ? 2 : 1} titulo="Fotografías"><Fotos f={f} onListo={refrescar} /></Seccion>
      {EDITABLE.includes(f.estatus) && <Seccion n={3} titulo="Documentos legales"><Documentos f={f} onListo={refrescar} /></Seccion>}
      {f.estatus !== 'PUBLICADA' ? <Seccion n={4} titulo="Publicación"><Publicar f={f} onListo={refrescar} /></Seccion>
        : <Seccion n={2} titulo="Editar la ficha publicada"><EditarPublicada f={f} onListo={refrescar} /></Seccion>}
    </>
  )
}
