import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, CircleAlert, CircleCheck, Clock, Eye } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { MOTIVOS_REASIGNACION, TEXTO_ESTATUS_INTERNO, TEXTO_INMUEBLE, TEXTO_OPERACION, fecha, hace } from '../estatus'
import type { AsesorPlaza, Estatus, PanelGerente } from '../tipos'

const ESTATUS_REASIGNABLES = ['REGISTRADA', 'ASIGNADA', 'VALORADA', 'EN_PAUSA']
const ESTATUS_ORDEN = Object.keys(TEXTO_ESTATUS_INTERNO) as Estatus[]

const verSolicitud = (id: number) => (
  <Link to={`/gerente/propiedades/${id}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Eye className="size-4" aria-hidden />Ver solicitud completa</Link>
)

function Semaforo({ valor }: { valor?: 'VERDE' | 'AMARILLO' | 'ROJO' }) {
  if (valor === 'ROJO') return <Insignia tono="error"><CircleAlert className="size-4" aria-hidden />Urgente: más de 24 h</Insignia>
  if (valor === 'AMARILLO') return <Insignia tono="aviso"><Clock className="size-4" aria-hidden />Atender pronto</Insignia>
  return <Insignia tono="exito"><CircleCheck className="size-4" aria-hidden />En tiempo</Insignia>
}

export function Asignar({ p, asesores, etiqueta }: { p: { id: number; asesor: { id: number } | null }; asesores: AsesorPlaza[]; etiqueta: string }) {
  const qc = useQueryClient()
  const [id, setId] = useState('')
  const [forzar, setForzar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [detalle, setDetalle] = useState('')
  const elegido = asesores.find((a) => String(a.id) === id)
  const reasigna = !!p.asesor
  const m = useMutation({
    mutationFn: () => api(`/propiedades/${p.id}/asignar`, { method: 'POST', body: JSON.stringify({ asesorId: Number(id), forzar, ...(reasigna ? { motivo, detalle: detalle.trim() || undefined } : {}) }) }),
    onSuccess: () => { setId(''); setForzar(false); setMotivo(''); setDetalle(''); qc.invalidateQueries({ queryKey: ['gerente'] }); qc.invalidateQueries({ queryKey: ['gerente-propiedad'] }); qc.invalidateQueries({ queryKey: ['gerente-asesor'] }) },
  })
  const opciones = asesores.filter((a) => a.id !== p.asesor?.id)
  const motivoFalta = reasigna && (!motivo || (motivo === 'OTRO' && detalle.trim().length < 3))
  const bloqueado = !id || (!!elegido?.saturado && !forzar) || motivoFalta
  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor={`as-${p.id}`} className="mb-1.5 block text-base font-medium">{etiqueta}</label>
          <select id={`as-${p.id}`} value={id} onChange={(e) => { setId(e.target.value); setForzar(false); m.reset() }}
            className="min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base">
            <option value="">Elige un asesor…</option>
            {opciones.map((a) => <option key={a.id} value={a.id}>{a.nombre} — {a.carga_actual} de {a.carga_maxima} casos{a.saturado ? ' (carga máxima)' : ''}</option>)}
          </select>
        </div>
        <Boton onClick={() => m.mutate()} disabled={bloqueado} cargando={m.isPending}>{p.asesor ? 'Reasignar' : 'Asignar'}</Boton>
      </div>
      {reasigna && !!id && (
        <div className="space-y-3 rounded-xl bg-marca-50 p-4">
          <div>
            <label htmlFor={`mo-${p.id}`} className="mb-1.5 block text-base font-medium">¿Por qué cambias de asesor?</label>
            <select id={`mo-${p.id}`} value={motivo} onChange={(e) => setMotivo(e.target.value)} className="min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base">
              <option value="">Elige un motivo…</option>
              {Object.entries(MOTIVOS_REASIGNACION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`de-${p.id}`} className="mb-1.5 block text-base font-medium">Detalle {motivo === 'OTRO' ? '(obligatorio)' : '(opcional)'}</label>
            <input id={`de-${p.id}`} value={detalle} maxLength={150} onChange={(e) => setDetalle(e.target.value)} placeholder="Ej. del 1 al 15 de diciembre"
              className="min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base" />
          </div>
          <p className="text-sm text-suave">El motivo queda en el historial de la propiedad. Solo lo ve el personal de SAGI; el dueño no.</p>
        </div>
      )}
      {elegido?.saturado && (
        <label className="flex min-h-11 items-start gap-3 rounded-xl bg-amber-50 p-3 text-base text-amber-900">
          <input type="checkbox" checked={forzar} onChange={(e) => setForzar(e.target.checked)} className="mt-1 size-5" />
          <span>{elegido.nombre} ya tiene su carga máxima. Marca esta casilla para asignarle el caso de todos modos.</span>
        </label>
      )}
      {m.isError && <Alerta>{(m.error as Error).message}</Alerta>}
    </div>
  )
}

export function Gerente() {
  const q = useQuery({ queryKey: ['gerente'], queryFn: () => api<PanelGerente>('/gerente/plaza'), refetchInterval: 60_000 })
  const [vista, setVista] = useState<'asignar' | 'plaza'>('asignar')
  const [fEstatus, setFEstatus] = useState('')
  const [fAsesor, setFAsesor] = useState('')
  const [busca, setBusca] = useState('')
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar tu plaza.'}</Alerta>
  const { solicitudes, propiedades, asesores, plazas } = q.data
  const tab = (v: typeof vista, t: string, n: number) => (
    <button role="tab" aria-selected={vista === v} onClick={() => setVista(v)}
      className={`min-h-12 flex-1 rounded-xl px-4 text-base font-semibold ${vista === v ? 'bg-marca-700 text-white' : 'bg-white text-suave ring-1 ring-borde'}`}>{t} ({n})</button>
  )
  return (
    <>
      <p className="text-base text-suave">{plazas.join(' · ')}</p>
      <h1 className="text-2xl font-bold">Mi plaza</h1>

      <section aria-label="Carga de los asesores" className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {asesores.map((a) => (
          <Link key={a.id} to={`/gerente/asesores/${a.id}`} aria-label={`Ver los casos de ${a.nombre}`}
            className="group block rounded-2xl border border-borde bg-white p-4 shadow-tarjeta transition-shadow hover:border-marca-200 hover:shadow-md">
            <p className="flex items-center justify-between text-base font-semibold">{a.nombre}<ChevronRight className="size-5 text-suave transition-transform group-hover:translate-x-0.5" aria-hidden /></p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`${a.carga_actual} de ${a.carga_maxima} casos`}>
              <div className={`h-full ${a.saturado ? 'bg-error' : 'bg-marca-700'}`} style={{ width: `${Math.min(100, (a.carga_actual / a.carga_maxima) * 100)}%` }} />
            </div>
            <p className="mt-1 text-sm text-suave">{a.carga_actual} de {a.carga_maxima} casos{a.saturado && ' · carga máxima'}</p>
            <p className="mt-2 text-sm font-semibold text-marca-700">Ver sus casos</p>
          </Link>
        ))}
      </section>

      <div role="tablist" className="mt-6 flex gap-2">{tab('asignar', 'Por asignar', solicitudes.length)}{tab('plaza', 'Historial de solicitudes', propiedades.length)}</div>

      <div role="tabpanel" className="mt-4 space-y-4">
        {vista === 'asignar' && (solicitudes.length === 0
          ? <Vacio titulo="No hay solicitudes pendientes" texto="Cuando un dueño registre una propiedad en tu plaza, aparecerá aquí para que le asignes un asesor." />
          : solicitudes.map((p) => (
            <Tarjeta key={p.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">{p.direccion}</h2>
                  <p className="text-base text-suave">{[p.colonia, p.ciudad].filter(Boolean).join(', ')} · {TEXTO_INMUEBLE[p.tipo_inmueble]} · {TEXTO_OPERACION[p.tipo_operacion]}</p>
                  <p className="text-base text-suave">Dueño: {p.dueno} · {hace(p.fecha_registro)}</p>
                </div>
                <Semaforo valor={p.semaforo} />
              </div>
              <div className="mt-2">{verSolicitud(p.id)}</div>
              <Asignar p={p} asesores={asesores} etiqueta="Asignar a" />
            </Tarjeta>
          )))}

        {vista === 'plaza' && (() => {
          const lista = [...propiedades]
            .filter((p) => !fEstatus || p.estatus === fEstatus)
            .filter((p) => !fAsesor || (fAsesor === 'ninguno' ? !p.asesor : String(p.asesor?.id) === fAsesor))
            .filter((p) => !busca.trim() || `${p.direccion} ${p.colonia ?? ''} ${p.dueno}`.toLowerCase().includes(busca.trim().toLowerCase()))
            .sort((a, b) => +new Date(b.fecha_registro) - +new Date(a.fecha_registro))
          const sel = 'min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base'
          return (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <div><label htmlFor="f-busca" className="mb-1.5 block text-base font-medium">Buscar</label>
                  <input id="f-busca" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Dirección, colonia o dueño" className={sel} /></div>
                <div><label htmlFor="f-est" className="mb-1.5 block text-base font-medium">Estatus</label>
                  <select id="f-est" value={fEstatus} onChange={(e) => setFEstatus(e.target.value)} className={sel}>
                    <option value="">Todos</option>
                    {ESTATUS_ORDEN.map((e) => <option key={e} value={e}>{TEXTO_ESTATUS_INTERNO[e]}</option>)}
                  </select></div>
                <div><label htmlFor="f-as" className="mb-1.5 block text-base font-medium">Asesor</label>
                  <select id="f-as" value={fAsesor} onChange={(e) => setFAsesor(e.target.value)} className={sel}>
                    <option value="">Todos</option>
                    <option value="ninguno">Sin asignar</option>
                    {asesores.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                  </select></div>
              </div>
              <p className="text-sm text-suave" aria-live="polite">{lista.length} de {propiedades.length} solicitudes</p>
              {propiedades.length === 0
                ? <Vacio titulo="Tu plaza aún no tiene solicitudes" texto="Aquí quedará el historial de todas las solicitudes de tu plaza, con su avance." />
                : lista.length === 0
                  ? <Vacio titulo="Nada coincide con tu búsqueda" texto="Prueba con otro estatus, asesor o palabra." />
                  : lista.map((p) => (
                    <Tarjeta key={p.id} className="p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h2 className="text-base font-semibold">{p.direccion}</h2>
                          <p className="text-sm text-suave">{[p.colonia, p.ciudad].filter(Boolean).join(', ')} · {TEXTO_INMUEBLE[p.tipo_inmueble]} · {TEXTO_OPERACION[p.tipo_operacion]}</p>
                          <p className="text-sm text-suave">Dueño: {p.dueno} · Asesor: {p.asesor?.nombre ?? 'Sin asignar'}</p>
                          <p className="text-sm text-suave">Registrada el {fecha(p.fecha_registro)} · última novedad {hace(p.actualizada)}</p>
                        </div>
                        <Insignia tono={p.estatus === 'EN_PAUSA' ? 'aviso' : p.estatus === 'CANCELADA' ? 'error' : 'marca'}>{TEXTO_ESTATUS_INTERNO[p.estatus]}</Insignia>
                      </div>
                      <div className="mt-1">{verSolicitud(p.id)}</div>
                      {p.asesor && ESTATUS_REASIGNABLES.includes(p.estatus) && <Asignar p={p} asesores={asesores} etiqueta="Cambiar de asesor" />}
                    </Tarjeta>
                  ))}
            </>
          )
        })()}
      </div>
    </>
  )
}
