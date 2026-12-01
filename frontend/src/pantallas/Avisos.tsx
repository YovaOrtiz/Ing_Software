import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Alerta, Boton, Cargando, Vacio } from '../componentes/ui'
import { hace } from '../estatus'
import type { Notificacion } from '../tipos'

/** Solo rutas internas de la aplicación: nunca un dominio ni un esquema (el servidor ya las valida, aquí también). */
const rutaSegura = (e: string | null) => (e && /^\/(?!\/)[\w/\-?=&]*$/.test(e) ? e : null)

export function Avisos() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['notificaciones'], queryFn: () => api<{ noLeidas: number; items: Notificacion[] }>('/notificaciones') })
  const refrescar = () => qc.invalidateQueries({ queryKey: ['notificaciones'] })
  const una = useMutation({ mutationFn: (id: number) => api(`/notificaciones/${id}/leer`, { method: 'PATCH' }), onSuccess: refrescar })
  const todas = useMutation({ mutationFn: () => api('/notificaciones/leer-todas', { method: 'PATCH' }), onSuccess: refrescar })
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar tus avisos.'}</Alerta>
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Avisos</h1>
        {q.data.noLeidas > 0 && <Boton variante="secundario" onClick={() => todas.mutate()} cargando={todas.isPending}>Marcar todo como leído</Boton>}
      </div>
      {q.data.items.length === 0 && <div className="mt-5"><Vacio titulo="No tienes avisos" texto="Aquí verás las novedades de tus propiedades y de tu trabajo." /></div>}
      <ul className="mt-5 space-y-3">
        {q.data.items.map((n) => {
          const destino = rutaSegura(n.enlace)
          const contenido = (
            <>
              <p className="text-base font-semibold">{!n.leida && <><span className="mr-2 inline-block size-2.5 rounded-full bg-marca-700 align-middle" aria-hidden /><span className="sr-only">Sin leer: </span></>}{n.asunto}</p>
              {n.mensaje && <p className="mt-1 text-base text-suave">{n.mensaje}</p>}
              <p className="mt-1 flex items-center justify-between gap-2 text-sm text-suave">
                <span>{hace(n.fecha)}</span>
                {destino && <span className="inline-flex items-center gap-0.5 font-semibold text-marca-700">Abrir<ChevronRight className="size-4" aria-hidden /></span>}
              </p>
            </>
          )
          return (
            <li key={n.id} className={`rounded-2xl border ${n.leida ? 'border-borde bg-white' : 'border-marca-600 bg-marca-50'}`}>
              <div className="flex items-start justify-between gap-3">
                {destino
                  // Al abrirlo se marca como leído y la aplicación lo lleva a su pantalla.
                  ? <Link to={destino} onClick={() => { if (!n.leida) una.mutate(n.id) }} className="block min-w-0 flex-1 rounded-2xl p-4 hover:bg-black/[0.03]">{contenido}</Link>
                  : <div className="min-w-0 flex-1 p-4">{contenido}</div>}
                {!n.leida && <button onClick={() => una.mutate(n.id)} className="mr-4 mt-3 min-h-11 shrink-0 text-base font-semibold text-marca-700 underline">Marcar leído</button>}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
