import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CircleCheck, Clock } from 'lucide-react'
import { api } from '../api'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { TEXTO_ESTATUS_INTERNO, TEXTO_INMUEBLE, TEXTO_OPERACION, hace } from '../estatus'
import type { AsesorPlaza, PanelGerente, PropiedadPlaza } from '../tipos'

const ESTATUS_REASIGNABLES = ['REGISTRADA', 'ASIGNADA', 'VALORADA', 'EN_PAUSA']

function Semaforo({ valor }: { valor?: 'VERDE' | 'AMARILLO' | 'ROJO' }) {
  if (valor === 'ROJO') return <Insignia tono="error"><CircleAlert className="size-4" aria-hidden />Urgente: más de 24 h</Insignia>
  if (valor === 'AMARILLO') return <Insignia tono="aviso"><Clock className="size-4" aria-hidden />Atender pronto</Insignia>
  return <Insignia tono="exito"><CircleCheck className="size-4" aria-hidden />En tiempo</Insignia>
}

function Asignar({ p, asesores, etiqueta }: { p: PropiedadPlaza; asesores: AsesorPlaza[]; etiqueta: string }) {
  const qc = useQueryClient()
  const [id, setId] = useState('')
  const [forzar, setForzar] = useState(false)
  const elegido = asesores.find((a) => String(a.id) === id)
  const m = useMutation({
    mutationFn: () => api(`/propiedades/${p.id}/asignar`, { method: 'POST', body: JSON.stringify({ asesorId: Number(id), forzar }) }),
    onSuccess: () => { setId(''); setForzar(false); qc.invalidateQueries({ queryKey: ['gerente'] }) },
  })
  const opciones = asesores.filter((a) => a.id !== p.asesor?.id)
  const bloqueado = !id || (!!elegido?.saturado && !forzar)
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
          <Tarjeta key={a.id} className="p-4">
            <p className="text-base font-semibold">{a.nombre}</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`${a.carga_actual} de ${a.carga_maxima} casos`}>
              <div className={`h-full ${a.saturado ? 'bg-error' : 'bg-marca-700'}`} style={{ width: `${Math.min(100, (a.carga_actual / a.carga_maxima) * 100)}%` }} />
            </div>
            <p className="mt-1 text-sm text-suave">{a.carga_actual} de {a.carga_maxima} casos{a.saturado && ' · carga máxima'}</p>
          </Tarjeta>
        ))}
      </section>

      <div role="tablist" className="mt-6 flex gap-2">{tab('asignar', 'Por asignar', solicitudes.length)}{tab('plaza', 'Todas las propiedades', propiedades.length)}</div>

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
              <Asignar p={p} asesores={asesores} etiqueta="Asignar a" />
            </Tarjeta>
          )))}

        {vista === 'plaza' && (propiedades.length === 0
          ? <Vacio titulo="Tu plaza aún no tiene propiedades" texto="Aquí verás el avance de todas las propiedades de tu plaza." />
          : propiedades.map((p) => (
            <Tarjeta key={p.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">{p.direccion}</h2>
                  <p className="text-sm text-suave">{p.ciudad} · {TEXTO_INMUEBLE[p.tipo_inmueble]} · {TEXTO_OPERACION[p.tipo_operacion]} · Dueño: {p.dueno}</p>
                  <p className="text-sm text-suave">Asesor: {p.asesor?.nombre ?? 'Sin asignar'}</p>
                </div>
                <Insignia tono={p.estatus === 'EN_PAUSA' ? 'aviso' : 'marca'}>{TEXTO_ESTATUS_INTERNO[p.estatus]}</Insignia>
              </div>
              {p.asesor && ESTATUS_REASIGNABLES.includes(p.estatus) && <Asignar p={p} asesores={asesores} etiqueta="Cambiar de asesor" />}
            </Tarjeta>
          )))}
      </div>
    </>
  )
}
