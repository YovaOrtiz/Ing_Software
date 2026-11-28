import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ChevronRight, Mail, Phone } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { Alerta, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { TEXTO_ESTATUS_INTERNO, TEXTO_INMUEBLE, TEXTO_OPERACION, fecha, hace } from '../estatus'
import type { DetalleAsesorGerente } from '../tipos'

/** Los casos de un asesor de la plaza: los que lleva ahora y los que ya concluyó. */
export function GerenteAsesor() {
  const { id } = useParams()
  const q = useQuery({ queryKey: ['gerente-asesor', id], queryFn: () => api<DetalleAsesorGerente>(`/gerente/asesores/${id}`) })
  const [vista, setVista] = useState<'activos' | 'concluidos'>('activos')
  const volver = <Link to="/gerente" className="inline-flex min-h-11 items-center gap-1 text-base text-suave"><ArrowLeft className="size-4" aria-hidden />Mi plaza</Link>
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <>{volver}<Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar al asesor.'}</Alerta></>
  const { asesor: a, casos } = q.data
  const activos = casos.filter((c) => c.activo)
  const concluidos = casos.filter((c) => !c.activo)
  const lista = vista === 'activos' ? activos : concluidos
  const tab = (v: typeof vista, t: string, n: number) => (
    <button role="tab" aria-selected={vista === v} onClick={() => setVista(v)}
      className={`min-h-12 flex-1 rounded-xl px-4 text-base font-semibold ${vista === v ? 'bg-marca-700 text-white' : 'bg-white text-suave ring-1 ring-borde'}`}>{t} ({n})</button>
  )
  return (
    <>
      {volver}
      <h1 className="mt-1 text-2xl font-bold">{a.nombre}</h1>
      <p className="text-base text-suave">Asesor de tu plaza</p>
      <Tarjeta className="mt-4">
        <div className="flex flex-wrap gap-x-5">
          <a href={`tel:${a.telefono}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Phone className="size-4" aria-hidden />{a.telefono}</a>
          <a href={`mailto:${a.correo}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Mail className="size-4" aria-hidden />{a.correo}</a>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`${a.carga_actual} de ${a.carga_maxima} casos`}>
          <div className={`h-full ${a.saturado ? 'bg-error' : 'bg-marca-700'}`} style={{ width: `${Math.min(100, (a.carga_actual / a.carga_maxima) * 100)}%` }} />
        </div>
        <p className="mt-1 text-sm text-suave">{a.carga_actual} de {a.carga_maxima} casos{a.saturado && ' · carga máxima'}</p>
      </Tarjeta>

      <div role="tablist" className="mt-6 flex gap-2">{tab('activos', 'Casos activos', activos.length)}{tab('concluidos', 'Concluidos', concluidos.length)}</div>
      <div role="tabpanel" className="mt-4 space-y-3">
        {lista.length === 0 && <Vacio titulo={vista === 'activos' ? 'No tiene casos activos' : 'Aún no concluye casos'} texto={vista === 'activos' ? 'Cuando le asignes una propiedad aparecerá aquí.' : 'Aquí verás las propiedades vendidas, rentadas o canceladas que atendió.'} />}
        {lista.map((c) => (
          <Link key={c.id} to={`/gerente/propiedades/${c.id}`} className="group block rounded-2xl border border-borde bg-white p-4 shadow-tarjeta transition-shadow hover:border-marca-200 hover:shadow-md">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">{c.direccion}</h2>
                <p className="text-sm text-suave">{[c.colonia, c.ciudad].filter(Boolean).join(', ')} · {TEXTO_INMUEBLE[c.tipo_inmueble]} · {TEXTO_OPERACION[c.tipo_operacion]}</p>
                <p className="text-sm text-suave">Dueño: {c.dueno.nombre} · {c.dueno.telefono}</p>
                <p className="text-sm text-suave">Registrada el {fecha(c.fecha_registro)} · última novedad {hace(c.actualizada)}</p>
              </div>
              <span className="flex items-center gap-2">
                <Insignia tono={c.estatus === 'EN_PAUSA' ? 'aviso' : c.estatus === 'CANCELADA' ? 'error' : 'marca'}>{TEXTO_ESTATUS_INTERNO[c.estatus]}</Insignia>
                <ChevronRight className="size-5 text-suave transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </>
  )
}
