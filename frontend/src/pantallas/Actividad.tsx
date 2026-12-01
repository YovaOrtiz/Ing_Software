import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Bell, BellOff, Phone, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Alerta, Boton, Campo, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { TEXTO_ESTADO_SOLICITUD, TEXTO_INMUEBLE, TEXTO_OFERTA_CLIENTE, TEXTO_OPERACION, TEXTO_OPERACION_ESTATUS, TEXTO_VISITA, dinero, fechaLarga, hace } from '../estatus'
import type { BusquedaGuardada, MiOferta, MiSolicitud } from '../tipos'

function describir(b: BusquedaGuardada) {
  const partes = [
    b.tipo_operacion && (b.tipo_operacion === 'VENTA' ? 'Comprar' : 'Rentar'),
    b.tipo_inmueble && TEXTO_INMUEBLE[b.tipo_inmueble],
    b.ciudad,
    b.precio_min && `desde ${dinero(b.precio_min)}`,
    b.precio_max && `hasta ${dinero(b.precio_max)}`,
    b.con_administracion != null && (b.con_administracion ? 'administrada por SAGI' : 'sin administración'),
  ].filter(Boolean)
  return partes.join(' · ')
}

function Alertas() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['busquedas'], queryFn: () => api<BusquedaGuardada[]>('/busquedas') })
  const refrescar = () => qc.invalidateQueries({ queryKey: ['busquedas'] })
  const alerta = useMutation({ mutationFn: (v: { id: number; activa: boolean }) => api(`/busquedas/${v.id}`, { method: 'PATCH', body: JSON.stringify({ alerta_activa: v.activa }) }), onSuccess: refrescar })
  const borrar = useMutation({ mutationFn: (id: number) => api(`/busquedas/${id}`, { method: 'DELETE' }), onSuccess: refrescar })
  if (q.isLoading) return <Cargando />
  if (q.isError) return <Alerta>{(q.error as Error).message}</Alerta>
  if (!q.data?.length) return <Vacio titulo="Aún no guardas búsquedas" texto="En el catálogo, aplica filtros y toca «Avisarme de nuevas» para enterarte cuando se publique algo así." />
  return (
    <ul className="space-y-3">
      {q.data.map((b) => (
        <li key={b.id}>
          <Tarjeta className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-base font-semibold">{describir(b)}</p>
              <Insignia tono={b.alerta_activa ? 'exito' : 'neutro'}>{b.alerta_activa ? 'Avisos activados' : 'Avisos desactivados'}</Insignia>
            </div>
            <div className="flex gap-2">
              <button onClick={() => alerta.mutate({ id: b.id, activa: !b.alerta_activa })} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-base font-medium text-marca-700 hover:bg-marca-50">
                {b.alerta_activa ? <BellOff className="size-5" aria-hidden /> : <Bell className="size-5" aria-hidden />}{b.alerta_activa ? 'Desactivar avisos' : 'Activar avisos'}
              </button>
              <button onClick={() => { if (window.confirm('¿Borrar esta búsqueda?')) borrar.mutate(b.id) }} aria-label="Borrar búsqueda" className="grid size-11 place-items-center rounded-lg text-error hover:bg-error-fondo"><Trash2 className="size-5" aria-hidden /></button>
            </div>
          </Tarjeta>
        </li>
      ))}
    </ul>
  )
}

function Solicitudes() {
  const q = useQuery({ queryKey: ['solicitudes'], queryFn: () => api<MiSolicitud[]>('/solicitudes/mias') })
  if (q.isLoading) return <Cargando />
  if (q.isError) return <Alerta>{(q.error as Error).message}</Alerta>
  if (!q.data?.length) return <Vacio titulo="Todavía no has pedido contacto" texto="Cuando encuentres una propiedad que te guste, toca «Contactar al asesor»." accion={<Link to="/buscar" className="inline-flex min-h-12 items-center rounded-xl bg-marca-700 px-5 text-base font-semibold text-white">Buscar propiedades</Link>} />
  return (
    <ul className="space-y-3">
      {q.data.map((s) => (
        <li key={s.id}>
          <Tarjeta>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <Link to={`/buscar/${s.propiedad.id}`} className="text-lg font-semibold text-marca-700 underline">
                {TEXTO_INMUEBLE[s.propiedad.tipo_inmueble]} · {TEXTO_OPERACION[s.propiedad.tipo_operacion]} en {[s.propiedad.colonia, s.propiedad.ciudad].filter(Boolean).join(', ')}
              </Link>
              <Insignia tono="exito">{TEXTO_ESTADO_SOLICITUD[s.estado]}</Insignia>
            </div>
            <p className="text-sm text-suave">Enviada {hace(s.fecha)}</p>
            {s.asesor && (
              <a href={`tel:${s.asesor.telefono}`} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Phone className="size-4" aria-hidden />{s.asesor.nombre} · {s.asesor.telefono}</a>
            )}
            {s.visita && <p className="mt-2 rounded-xl bg-marca-50 p-3 text-base"><strong>Tu visita:</strong> <span className="capitalize">{fechaLarga(s.visita.fecha)}</span> a las {s.visita.hora} · {TEXTO_VISITA[s.visita.estatus]}</p>}
          </Tarjeta>
        </li>
      ))}
    </ul>
  )
}

function FilaOferta({ o }: { o: MiOferta }) {
  const qc = useQueryClient()
  const [mejorando, setMejorando] = useState(false)
  const [monto, setMonto] = useState('')
  const m = useMutation({
    mutationFn: (v: { accion: 'ACEPTAR' | 'MEJORAR' | 'DESISTIR'; monto?: number }) => api(`/ofertas/${o.id}/responder`, { method: 'POST', body: JSON.stringify(v) }),
    onSuccess: () => { setMejorando(false); qc.invalidateQueries({ queryKey: ['ofertas'] }) },
  })
  const tono = o.estatus === 'ACEPTADA' ? 'exito' : o.estatus === 'CONTRAOFERTA' ? 'aviso' : o.estatus === 'PENDIENTE' ? 'marca' : 'neutro'
  const etiqueta = o.tipo === 'VENTA' ? 'oferta' : 'solicitud de renta'
  return (
    <Tarjeta>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-lg font-semibold">{TEXTO_INMUEBLE[o.propiedad.tipo_inmueble]} · {TEXTO_OPERACION[o.propiedad.tipo_operacion]} en {[o.propiedad.colonia, o.propiedad.ciudad].filter(Boolean).join(', ')}</p>
          <p className="text-base">Tu {etiqueta}: <strong>{dinero(o.monto)}</strong>{o.estatus === 'CONTRAOFERTA' && o.monto_contraoferta != null && <> · El dueño propone <strong>{dinero(o.monto_contraoferta)}</strong></>}</p>
          <p className="text-sm text-suave">Enviada {hace(o.fecha)}</p>
        </div>
        <Insignia tono={tono}>{TEXTO_OFERTA_CLIENTE[o.estatus]}</Insignia>
      </div>
      {o.operacion && <p className="mt-2 text-base"><Insignia tono={o.operacion === 'FORMALIZADA' ? 'exito' : 'neutro'}>{TEXTO_OPERACION_ESTATUS[o.operacion]}</Insignia></p>}
      {o.acciones.length > 0 && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          {o.acciones.includes('ACEPTAR') && <Boton cargando={m.isPending && m.variables?.accion === 'ACEPTAR'} onClick={() => { if (window.confirm(`¿Aceptar la contraoferta de ${dinero(o.monto_contraoferta)}?`)) m.mutate({ accion: 'ACEPTAR' }) }}>Aceptar contraoferta</Boton>}
          {o.acciones.includes('MEJORAR') && <Boton variante="secundario" onClick={() => setMejorando(!mejorando)} aria-expanded={mejorando}>Mejorar mi oferta</Boton>}
          {o.acciones.includes('DESISTIR') && <Boton variante="secundario" cargando={m.isPending && m.variables?.accion === 'DESISTIR'}
            onClick={() => { if (window.confirm('¿Seguro que quieres desistir? Si la oferta ya estaba aceptada, la propiedad volverá a publicarse.')) m.mutate({ accion: 'DESISTIR' }) }}>Desistir</Boton>}
        </div>
      )}
      {mejorando && (
        <form className="mt-3 space-y-3 rounded-xl bg-marca-50 p-4" onSubmit={(e) => { e.preventDefault(); m.mutate({ accion: 'MEJORAR', monto: Number(monto) }) }}>
          <Campo etiqueta="Tu nuevo monto (MXN)" type="number" inputMode="decimal" min="1" step="0.01" required value={monto} onChange={(e) => setMonto(e.target.value)} />
          <Boton type="submit" cargando={m.isPending && m.variables?.accion === 'MEJORAR'} disabled={!Number(monto)}>Enviar nueva oferta</Boton>
        </form>
      )}
      {m.isError && <div className="mt-3"><Alerta>{(m.error as Error).message}</Alerta></div>}
    </Tarjeta>
  )
}

function Ofertas() {
  const q = useQuery({ queryKey: ['ofertas'], queryFn: () => api<MiOferta[]>('/ofertas/mias'), refetchInterval: 60_000 })
  if (q.isLoading) return <Cargando />
  if (q.isError) return <Alerta>{(q.error as Error).message}</Alerta>
  if (!q.data?.length) return <Vacio titulo="Aún no has hecho ofertas" texto="Cuando una propiedad te convenza, entra a su ficha y toca «Hacer una oferta»." />
  return <ul className="space-y-3">{q.data.map((o) => <li key={o.id}><FilaOferta o={o} /></li>)}</ul>
}

export function Actividad() {
  return (
    <>
      <h1 className="text-2xl font-bold">Mi actividad</h1>
      <h2 className="mt-6 text-xl font-bold">Mis ofertas</h2>
      <div className="mt-3"><Ofertas /></div>
      <h2 className="mt-8 text-xl font-bold">Mis solicitudes de contacto</h2>
      <div className="mt-3"><Solicitudes /></div>
      <h2 className="mt-8 text-xl font-bold">Mis búsquedas guardadas</h2>
      <div className="mt-3"><Alertas /></div>
    </>
  )
}
