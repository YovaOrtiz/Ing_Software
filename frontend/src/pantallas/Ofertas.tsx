import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, FileSignature, Mail, Phone } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { Visor } from '../componentes/Visor'
import { Alerta, Boton, Campo, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { TEXTO_ESTATUS_INTERNO, TEXTO_OPERACION, TEXTO_OPERACION_ESTATUS, dinero, hace } from '../estatus'
import type { GrupoOfertas, Notario, OfertaAsesor } from '../tipos'

const select = 'min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base'

function IniciarOperacion({ o, renta, onCerrar }: { o: OfertaAsesor; renta: boolean; onCerrar: () => void }) {
  const nav = useNavigate()
  const notarios = useQuery({ queryKey: ['notarios'], queryFn: () => api<Notario[]>('/notarios'), staleTime: 5 * 60_000 })
  const [notarioId, setNotarioId] = useState('')
  const [nombreNuevo, setNombreNuevo] = useState('')
  const [telNuevo, setTelNuevo] = useState('')
  const [inicio, setInicio] = useState('')
  const [plazo, setPlazo] = useState('12')
  const [deposito, setDeposito] = useState('')
  const otro = notarioId === 'otro'
  const m = useMutation({
    mutationFn: () => api<{ id: number }>(`/asesor/ofertas/${o.id}/operacion`, {
      method: 'POST',
      body: JSON.stringify({
        ...(otro ? { notarioNuevo: { nombre: nombreNuevo.trim(), telefono: telNuevo.trim() || undefined } } : { notarioId: Number(notarioId) }),
        ...(renta ? { fecha_inicio: inicio, plazo_meses: Number(plazo), deposito: deposito ? Number(deposito) : undefined } : {}),
      }),
    }),
    onSuccess: (r) => nav(`/operaciones/${r.id}`),
  })
  const listo = (otro ? nombreNuevo.trim().length >= 3 : !!notarioId) && (!renta || (!!inicio && Number(plazo) > 0))
  return (
    <form className="mt-4 space-y-4 rounded-xl bg-marca-50 p-4" onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
      <div>
        <label htmlFor={`not-${o.id}`} className="mb-1.5 block text-base font-medium">Notario que formalizará</label>
        <select id={`not-${o.id}`} value={notarioId} onChange={(e) => setNotarioId(e.target.value)} className={select}>
          <option value="">Elige un notario…</option>
          {notarios.data?.map((n) => <option key={n.id} value={n.id}>{n.nombre}{n.tipo === 'APORTADO' ? ' (aportado)' : ''}</option>)}
          <option value="otro">Otro notario aportado por las partes…</option>
        </select>
      </div>
      {otro && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Nombre del notario" value={nombreNuevo} onChange={(e) => setNombreNuevo(e.target.value)} maxLength={120} />
          <Campo etiqueta="Teléfono (opcional)" type="tel" inputMode="tel" value={telNuevo} onChange={(e) => setTelNuevo(e.target.value)} maxLength={20} />
        </div>
      )}
      {renta && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo etiqueta="Inicio del contrato" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
          <Campo etiqueta="Plazo (meses)" type="number" inputMode="numeric" min="1" max="120" value={plazo} onChange={(e) => setPlazo(e.target.value)} />
          <Campo etiqueta="Depósito (MXN)" type="number" inputMode="decimal" min="0" step="0.01" value={deposito} onChange={(e) => setDeposito(e.target.value)} />
        </div>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Boton type="submit" cargando={m.isPending} disabled={!listo}>Iniciar formalización</Boton>
        <Boton type="button" variante="secundario" onClick={onCerrar}>Cancelar</Boton>
      </div>
      {m.isError && <Alerta>{(m.error as Error).message}</Alerta>}
    </form>
  )
}

function FilaOferta({ o, renta, propiedadEnNegociacion }: { o: OfertaAsesor; renta: boolean; propiedadEnNegociacion: boolean }) {
  const qc = useQueryClient()
  const [contra, setContra] = useState(false)
  const [monto, setMonto] = useState('')
  const [viendo, setViendo] = useState<number | null>(null)
  const [iniciando, setIniciando] = useState(false)
  const m = useMutation({
    mutationFn: (v: { decision: 'ACEPTAR' | 'RECHAZAR' | 'CONTRAOFERTA'; monto_contraoferta?: number }) => api(`/asesor/ofertas/${o.id}/decision`, { method: 'POST', body: JSON.stringify(v) }),
    onSuccess: () => { setContra(false); qc.invalidateQueries({ queryKey: ['ofertas-asesor'] }) },
  })
  const bloqueaAceptar = o.estatus === 'PENDIENTE' && propiedadEnNegociacion
  return (
    <Tarjeta>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-2xl font-bold">{dinero(o.monto)}{renta && <span className="text-base font-medium text-suave"> al mes</span>}</p>
          {o.monto_contraoferta != null && <p className="text-base">Contraoferta enviada: <strong>{dinero(o.monto_contraoferta)}</strong></p>}
          <p className="text-sm text-suave">Presentada {hace(o.fecha)}</p>
        </div>
        <Insignia tono={o.estatus === 'ACEPTADA' ? 'exito' : o.estatus === 'CONTRAOFERTA' ? 'aviso' : 'marca'}>
          {o.estatus === 'PENDIENTE' ? 'Por transmitir al dueño' : o.estatus === 'CONTRAOFERTA' ? 'Esperando al cliente' : 'Aceptada'}
        </Insignia>
      </div>
      <div className="mt-3 rounded-xl bg-marca-50 p-4">
        <p className="text-base font-semibold">{o.cliente.nombre}</p>
        <div className="mt-1 flex flex-wrap gap-x-5">
          <a href={`tel:${o.cliente.telefono}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Phone className="size-4" aria-hidden />{o.cliente.telefono}</a>
          <a href={`mailto:${o.cliente.correo}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Mail className="size-4" aria-hidden />{o.cliente.correo}</a>
        </div>
      </div>
      {o.documentos.length > 0 && (
        <div className="mt-3">
          <p className="text-base font-medium">Documentos del cliente</p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {o.documentos.map((d) => (
              <li key={d.id}><button onClick={() => setViendo(viendo === d.id ? null : d.id)} aria-expanded={viendo === d.id}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-borde px-3 text-base font-medium hover:bg-marca-50"><Eye className="size-4" aria-hidden />{d.nombre}</button></li>
            ))}
          </ul>
          {viendo && <Visor ruta={`/documentos/${viendo}/archivo`} titulo={o.documentos.find((d) => d.id === viendo)?.nombre ?? 'Documento'} onCerrar={() => setViendo(null)} />}
        </div>
      )}

      {o.decisiones.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-sm text-suave">Registra la respuesta del dueño:</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            {o.decisiones.includes('ACEPTAR') && <Boton disabled={bloqueaAceptar} cargando={m.isPending && m.variables?.decision === 'ACEPTAR'}
              onClick={() => { if (window.confirm(`¿El dueño acepta ${dinero(o.monto)}? La propiedad pasará a negociación.`)) m.mutate({ decision: 'ACEPTAR' }) }}>El dueño acepta</Boton>}
            {o.decisiones.includes('CONTRAOFERTA') && <Boton variante="secundario" onClick={() => setContra(!contra)} aria-expanded={contra}>Contraoferta</Boton>}
            {o.decisiones.includes('RECHAZAR') && <Boton variante="secundario" cargando={m.isPending && m.variables?.decision === 'RECHAZAR'}
              onClick={() => { if (window.confirm('¿El dueño rechaza esta oferta? Se avisará al cliente.')) m.mutate({ decision: 'RECHAZAR' }) }}>El dueño rechaza</Boton>}
          </div>
          {bloqueaAceptar && <p className="mt-2 text-sm text-amber-800">No se puede aceptar: la propiedad ya tiene otra oferta aceptada.</p>}
        </div>
      )}
      {contra && (
        <form className="mt-3 space-y-3 rounded-xl bg-marca-50 p-4" onSubmit={(e) => { e.preventDefault(); m.mutate({ decision: 'CONTRAOFERTA', monto_contraoferta: Number(monto) }) }}>
          <Campo etiqueta="Monto que propone el dueño (MXN)" type="number" inputMode="decimal" min="1" step="0.01" required value={monto} onChange={(e) => setMonto(e.target.value)} />
          <Boton type="submit" cargando={m.isPending && m.variables?.decision === 'CONTRAOFERTA'} disabled={!Number(monto)}>Enviar contraoferta</Boton>
        </form>
      )}

      {o.estatus === 'ACEPTADA' && (
        o.operacion ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Insignia tono={o.operacion.estatus === 'FORMALIZADA' ? 'exito' : 'neutro'}>{TEXTO_OPERACION_ESTATUS[o.operacion.estatus]}</Insignia>
            <Link to={`/operaciones/${o.operacion.id}`} className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-marca-700 underline"><FileSignature className="size-5" aria-hidden />Abrir formalización</Link>
          </div>
        ) : iniciando ? <IniciarOperacion o={o} renta={renta} onCerrar={() => setIniciando(false)} />
          : <div className="mt-4"><Boton onClick={() => setIniciando(true)}><FileSignature className="size-5" aria-hidden />Iniciar formalización</Boton></div>
      )}
      {m.isError && <div className="mt-3"><Alerta>{(m.error as Error).message}</Alerta></div>}
    </Tarjeta>
  )
}

export function Ofertas() {
  const q = useQuery({ queryKey: ['ofertas-asesor'], queryFn: () => api<GrupoOfertas[]>('/asesor/ofertas'), refetchInterval: 60_000 })
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar las ofertas.'}</Alerta>
  return (
    <>
      <h1 className="text-2xl font-bold">Ofertas y negociación</h1>
      <p className="mt-1 text-base text-suave">Transmite cada oferta al dueño y registra su respuesta. Las ofertas aparecen de mayor a menor monto.</p>
      <div className="mt-5 space-y-8">
        {q.data.length === 0 && <Vacio titulo="Sin ofertas por ahora" texto="Cuando un cliente presente una oferta por una de tus propiedades, te llegará un aviso y aparecerá aquí." />}
        {q.data.map((g) => (
          <section key={g.propiedad.id} aria-labelledby={`g-${g.propiedad.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id={`g-${g.propiedad.id}`} className="text-xl font-bold">{g.propiedad.direccion}</h2>
                <p className="text-base text-suave">{[g.propiedad.colonia, g.propiedad.ciudad].filter(Boolean).join(', ')} · {TEXTO_OPERACION[g.propiedad.tipo_operacion]} · Pide {dinero(g.propiedad.tipo_operacion === 'VENTA' ? g.propiedad.precio : g.propiedad.monto_renta)}</p>
              </div>
              <Insignia tono={g.propiedad.estatus === 'PUBLICADA' ? 'exito' : 'marca'}>{TEXTO_ESTATUS_INTERNO[g.propiedad.estatus]}</Insignia>
            </div>
            <div className="mt-3 space-y-4">
              {g.ofertas.map((o) => <FilaOferta key={o.id} o={o} renta={g.propiedad.tipo_operacion === 'RENTA'} propiedadEnNegociacion={g.propiedad.estatus !== 'PUBLICADA'} />)}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}
