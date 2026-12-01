import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, ClipboardList, Mail, Phone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { TEXTO_ESTATUS_INTERNO, TEXTO_INMUEBLE, TEXTO_OPERACION, TEXTO_VISITA, fechaLarga, hace } from '../estatus'
import type { CasoAsesor, VisitaAsesor } from '../tipos'

function Devolver({ id }: { id: number }) {
  const qc = useQueryClient()
  const m = useMutation({ mutationFn: () => api(`/propiedades/${id}/devolver`, { method: 'POST' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['casos'] }) })
  return (
    <div className="mt-4">
      <Boton variante="secundario" cargando={m.isPending}
        onClick={() => { if (window.confirm('¿Seguro que no puedes atender este caso? Regresará a tu Gerente para que lo asigne a otro asesor.')) m.mutate() }}>
        No puedo atender este caso
      </Boton>
      {m.isError && <div className="mt-3"><Alerta>{(m.error as Error).message}</Alerta></div>}
    </div>
  )
}

export function Casos() {
  const q = useQuery({ queryKey: ['casos'], queryFn: () => api<{ carga_actual: number; carga_maxima: number; casos: CasoAsesor[] }>('/asesor/casos') })
  const visitas = useQuery({ queryKey: ['visitas-asesor'], queryFn: () => api<VisitaAsesor[]>('/asesor/visitas') })
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar tus casos.'}</Alerta>
  const { casos, carga_actual, carga_maxima } = q.data
  return (
    <>
      <h1 className="text-2xl font-bold">Mis casos</h1>
      <p className="mt-1 text-base text-suave">{carga_actual} de {carga_maxima} casos activos</p>
      {!!visitas.data?.length && (
        <section aria-labelledby="prox" className="mt-5">
          <h2 id="prox" className="flex items-center gap-2 text-lg font-semibold"><CalendarDays className="size-5 text-marca-700" aria-hidden />Próximas visitas</h2>
          <ul className="mt-2 space-y-2">
            {visitas.data.map((v) => (
              <li key={v.id} className="flex gap-4 rounded-2xl border border-borde bg-white p-4 text-base shadow-tarjeta">
                <div aria-hidden className="grid size-16 shrink-0 place-content-center rounded-xl bg-marca-50 text-center text-marca-800">
                  <span className="text-2xl font-extrabold leading-none">{new Date(`${String(v.fecha).slice(0, 10)}T00:00:00Z`).getUTCDate()}</span>
                  <span className="text-xs font-semibold uppercase tracking-wide">{new Intl.DateTimeFormat('es-MX', { month: 'short', timeZone: 'UTC' }).format(new Date(`${String(v.fecha).slice(0, 10)}T00:00:00Z`))}</span>
                </div>
                <div className="min-w-0">
                  <p className="font-semibold capitalize">{fechaLarga(v.fecha)} · {v.hora}</p>
                  <p>{v.propiedad.direccion}, {v.propiedad.ciudad}</p>
                  <p className="text-suave">{v.contacto.rol === 'cliente' ? 'Cliente' : 'Dueño'}: {v.contacto.nombre} · {v.contacto.telefono} · {TEXTO_VISITA[v.estatus]}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="mt-5 space-y-4">
        {casos.length === 0 && <Vacio titulo="No tienes casos asignados" texto="Cuando tu Gerente te asigne una propiedad, te llegará un aviso y aparecerá aquí." />}
        {casos.map((c) => (
          <Tarjeta key={c.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">{c.direccion}</h2>
                <p className="text-base text-suave">{[c.colonia, c.ciudad].filter(Boolean).join(', ')} · {TEXTO_INMUEBLE[c.tipo_inmueble]} · {TEXTO_OPERACION[c.tipo_operacion]}</p>
                <p className="text-sm text-suave">Registrada {hace(c.fecha_registro)}</p>
              </div>
              <Insignia tono={c.estatus === 'EN_PAUSA' ? 'aviso' : 'marca'}>{TEXTO_ESTATUS_INTERNO[c.estatus]}</Insignia>
            </div>
            <div className="mt-4 rounded-xl bg-marca-50 p-4">
              <p className="text-base font-semibold">Dueño: {c.dueno.nombre}</p>
              <div className="mt-1 flex flex-wrap gap-x-5">
                <a href={`tel:${c.dueno.telefono}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Phone className="size-4" aria-hidden />{c.dueno.telefono}</a>
                <a href={`mailto:${c.dueno.correo}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Mail className="size-4" aria-hidden />{c.dueno.correo}</a>
              </div>
            </div>
            <div className="mt-4"><Link to={`/casos/${c.id}`} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-marca-700 px-5 text-base font-semibold text-white hover:bg-marca-800 sm:w-auto"><ClipboardList className="size-5" aria-hidden />Valorar y publicar</Link></div>
            {c.estatus === 'ASIGNADA' && <Devolver id={c.id} />}
          </Tarjeta>
        ))}
      </div>
    </>
  )
}
