import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Building2, CircleCheck, MessageCircle } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { Oferta } from '../componentes/Oferta'
import { Miniatura } from '../componentes/Visor'
import { Alerta, Boton, Cargando, Insignia, Tarjeta } from '../componentes/ui'
import { TEXTO_ESTADO_SOLICITUD, TEXTO_INMUEBLE, TEXTO_OPERACION, montoTexto } from '../estatus'
import type { FichaCatalogo } from '../tipos'

function Contactar({ id, onListo }: { id: number; onListo: () => void }) {
  const [abierto, setAbierto] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const m = useMutation({
    mutationFn: () => api('/solicitudes', { method: 'POST', body: JSON.stringify({ propiedadId: id, mensaje: mensaje.trim() || undefined }) }),
    onSuccess: onListo,
  })
  if (!abierto) return <Boton onClick={() => setAbierto(true)} className="w-full sm:w-auto"><MessageCircle className="size-5" aria-hidden />Contactar al asesor</Boton>
  return (
    <form onSubmit={(e) => { e.preventDefault(); m.mutate() }} className="space-y-3">
      <label htmlFor="mensaje" className="block text-base font-medium">¿Quieres decirle algo al asesor? (opcional)</label>
      <textarea id="mensaje" value={mensaje} onChange={(e) => setMensaje(e.target.value)} maxLength={500}
        placeholder="Ejemplo: me gustaría visitarla este fin de semana."
        className="min-h-24 w-full rounded-xl border border-borde bg-white px-4 py-3 text-base" />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Boton type="submit" cargando={m.isPending}>Enviar solicitud</Boton>
        <Boton type="button" variante="secundario" onClick={() => setAbierto(false)}>Cancelar</Boton>
      </div>
      {m.isError && <Alerta>{(m.error as Error).message}</Alerta>}
    </form>
  )
}

export function FichaCatalogoPantalla() {
  const { id } = useParams()
  const qc = useQueryClient()
  const [foto, setFoto] = useState(0)
  const q = useQuery({ queryKey: ['ficha-catalogo', id], queryFn: () => api<FichaCatalogo>(`/catalogo/${id}`) })
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return (
    <>
      <Link to="/buscar" className="inline-flex min-h-11 items-center gap-1.5 text-base font-medium text-marca-700"><ArrowLeft className="size-5" aria-hidden />Volver al catálogo</Link>
      <div className="mt-3"><Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar la propiedad.'}</Alerta></div>
    </>
  )
  const f = q.data
  const lugar = [f.colonia, f.ciudad].filter(Boolean).join(', ')
  const actual = f.fotos[foto] ?? f.fotos[0]
  const refrescar = () => { qc.invalidateQueries({ queryKey: ['ficha-catalogo', id] }); qc.invalidateQueries({ queryKey: ['solicitudes'] }); qc.invalidateQueries({ queryKey: ['ofertas'] }) }
  return (
    <div className="pb-24 sm:pb-0">
      <Link to="/buscar" className="inline-flex min-h-11 items-center gap-1.5 text-base font-medium text-marca-700"><ArrowLeft className="size-5" aria-hidden />Volver al catálogo</Link>

      <div className="mt-2 overflow-hidden rounded-2xl">
        {actual
          ? <Miniatura ruta={`/fotos/${actual.id}/archivo`} alt={actual.descripcion ?? `${TEXTO_INMUEBLE[f.tipo_inmueble]} en ${lugar}`} />
          : <div className="grid aspect-4/3 place-items-center bg-marca-50 text-marca-700"><Building2 className="size-14" aria-hidden /><span className="sr-only">Sin fotografías</span></div>}
      </div>
      {f.fotos.length > 1 && (
        <ul className="mt-2 flex gap-2 overflow-x-auto pb-1" aria-label="Más fotografías">
          {f.fotos.map((x, i) => (
            <li key={x.id} className="w-24 shrink-0">
              <button onClick={() => setFoto(i)} aria-label={`Ver foto ${i + 1}`} aria-current={i === foto} className={`block w-full overflow-hidden rounded-xl ring-2 ${i === foto ? 'ring-marca-700' : 'ring-transparent'}`}>
                <Miniatura ruta={`/fotos/${x.id}/archivo`} alt="" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <h1 className="mt-4 text-3xl font-bold">{montoTexto(f)}</h1>
      <p className="mt-1 text-lg">{TEXTO_INMUEBLE[f.tipo_inmueble]} · {TEXTO_OPERACION[f.tipo_operacion]}</p>
      <p className="text-base text-suave">{lugar}</p>
      {f.con_administracion && <div className="mt-2"><Insignia tono="marca">Administrada por SAGI</Insignia></div>}

      {f.descripcion && <Tarjeta className="mt-5"><h2 className="text-lg font-semibold">Sobre esta propiedad</h2><p className="mt-2 whitespace-pre-line text-base">{f.descripcion}</p></Tarjeta>}
      {f.condiciones && <Tarjeta className="mt-4"><h2 className="text-lg font-semibold">Condiciones</h2><p className="mt-2 whitespace-pre-line text-base">{f.condiciones}</p></Tarjeta>}
      <Oferta f={f} onListo={refrescar} />
      <p className="mt-4 text-sm text-suave">Por privacidad, la dirección exacta y los datos del dueño se comparten con tu asesor al coordinar la visita.</p>

      {/* En móvil el botón queda fijo abajo; en escritorio va en la página. */}
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-borde bg-white p-3 sm:static sm:mt-6 sm:border-0 sm:bg-transparent sm:p-0">
        <div className="mx-auto max-w-5xl">
          {f.esMia ? <p className="text-base text-suave">Esta es tu propiedad: así la ven los clientes.</p>
            : f.solicitud ? (
              <p role="status" className="flex items-center gap-2 text-base font-semibold text-exito"><CircleCheck className="size-5 shrink-0" aria-hidden />Ya enviaste tu solicitud · {TEXTO_ESTADO_SOLICITUD[f.solicitud.estado]}</p>
            ) : <Contactar id={f.id} onListo={refrescar} />}
        </div>
      </div>
    </div>
  )
}
