import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Mail, Phone } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { GaleriaFotos } from '../componentes/GaleriaFotos'
import { Alerta, Cargando, Insignia, Tarjeta } from '../componentes/ui'
import { TEXTO_ESTATUS_INTERNO, TEXTO_INMUEBLE, TEXTO_OPERACION, dinero, fecha, hace } from '../estatus'
import type { DetallePropiedadGerente, PanelGerente } from '../tipos'
import { Asignar } from './Gerente'

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <Tarjeta className="mt-5"><h2 className="text-xl font-bold">{titulo}</h2><div className="mt-3">{children}</div></Tarjeta>
}

function Dato({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="grid gap-1 py-3 sm:grid-cols-3"><dt className="text-suave">{k}</dt><dd className="font-medium sm:col-span-2">{v}</dd></div>
}

/** La solicitud completa, como la ve el asesor, más su historial. Solo de propiedades de la plaza del gerente. */
export function GerentePropiedad() {
  const { id } = useParams()
  const q = useQuery({ queryKey: ['gerente-propiedad', id], queryFn: () => api<DetallePropiedadGerente>(`/gerente/propiedades/${id}`) })
  const panel = useQuery({ queryKey: ['gerente'], queryFn: () => api<PanelGerente>('/gerente/plaza') })
  const volver = <Link to="/gerente" className="inline-flex min-h-11 items-center gap-1 text-base text-suave"><ArrowLeft className="size-4" aria-hidden />Mi plaza</Link>
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <>{volver}<Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar la solicitud.'}</Alerta></>
  const p = q.data
  const monto = dinero(p.tipo_operacion === 'VENTA' ? p.precio : p.monto_renta)
  return (
    <>
      {volver}
      <div className="mt-1 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{p.direccion}</h1>
          <p className="text-base text-suave">{[p.colonia, p.ciudad].filter(Boolean).join(', ')} · {TEXTO_INMUEBLE[p.tipo_inmueble]} · {TEXTO_OPERACION[p.tipo_operacion]}{p.plaza && ` · ${p.plaza}`}</p>
        </div>
        <Insignia tono={p.estatus === 'EN_PAUSA' ? 'aviso' : p.estatus === 'CANCELADA' ? 'error' : 'marca'}>{TEXTO_ESTATUS_INTERNO[p.estatus]}</Insignia>
      </div>

      <Seccion titulo="Dueño">
        <div className="rounded-xl bg-marca-50 p-4">
          <p className="text-base font-semibold">{p.dueno.nombre}</p>
          <div className="mt-1 flex flex-wrap gap-x-5">
            <a href={`tel:${p.dueno.telefono}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Phone className="size-4" aria-hidden />{p.dueno.telefono}</a>
            <a href={`mailto:${p.dueno.correo}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Mail className="size-4" aria-hidden />{p.dueno.correo}</a>
          </div>
        </div>
      </Seccion>

      <Seccion titulo="Datos de la solicitud">
        <dl className="divide-y divide-borde text-base">
          <Dato k="Quiere" v={p.tipo_operacion === 'VENTA' ? 'Vender' : `Rentar ${p.con_administracion ? '(con administración de SAGI)' : '(sin administración)'}`} />
          <Dato k={p.tipo_operacion === 'VENTA' ? 'Precio' : 'Renta mensual'} v={monto ?? 'Aún sin definir (lo valora el asesor)'} />
          <Dato k="Descripción" v={p.descripcion ?? 'Sin descripción'} />
          {p.condiciones && <Dato k="Condiciones" v={p.condiciones} />}
          <Dato k="Registrada" v={`${fecha(p.fecha_registro)} (${hace(p.fecha_registro)})`} />
          {p.fecha_publicacion && <Dato k="Publicada" v={fecha(p.fecha_publicacion)} />}
        </dl>
      </Seccion>

      <Seccion titulo="Asesor">
        {p.asesor
          ? <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-base"><Link to={`/gerente/asesores/${p.asesor.id}`} className="font-semibold text-marca-700 underline">{p.asesor.nombre}</Link>
              <a href={`tel:${p.asesor.telefono}`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-marca-700 underline"><Phone className="size-4" aria-hidden />{p.asesor.telefono}</a></p>
          : <p className="text-base text-suave">Todavía no tiene asesor.</p>}
        {p.puedeReasignar && panel.data && <Asignar p={{ id: p.id, asesor: p.asesor }} asesores={panel.data.asesores} etiqueta={p.asesor ? 'Cambiar de asesor' : 'Asignar a'} />}
        {!p.puedeReasignar && <p className="mt-3 text-base text-suave">Ya está en un punto donde el asesor no puede cambiarse.</p>}
      </Seccion>

      <Seccion titulo={`Fotografías (${p.fotos.length})`}>
        <GaleriaFotos fotos={p.fotos} rutaBase="" editable={false} vacio="Todavía no hay fotografías." onListo={() => {}} />
      </Seccion>

      <Seccion titulo="Documentos legales">
        {p.documentos.length === 0
          ? <p className="text-base text-suave">Aún no se cargan documentos. El asesor los reúne después de la visita de valoración.</p>
          : <ul className="divide-y divide-borde text-base">{p.documentos.map((d) => (
              <li key={d.id} className="py-3">
                <div className="flex items-center justify-between gap-3">{d.nombre}
                  <Insignia tono={d.estatus === 'APROBADO' ? 'exito' : d.estatus === 'RECHAZADO' ? 'error' : 'aviso'}>{{ APROBADO: 'Aprobado', RECHAZADO: 'Rechazado', PENDIENTE: 'En revisión' }[d.estatus]}</Insignia>
                </div>
                {d.estatus === 'RECHAZADO' && d.observaciones && <p className="mt-1 text-sm text-error">Legal pidió corregir: {d.observaciones}</p>}
                {d.estatus !== 'RECHAZADO' && d.rechazoAnterior && <p className="mt-1 text-sm text-suave">Versión corregida{d.estatus === 'PENDIENTE' ? ' (en revisión)' : ''}: la anterior fue rechazada («{d.rechazoAnterior}»).</p>}
              </li>
            ))}</ul>}
      </Seccion>

      <Seccion titulo="Historial">
        <ol className="space-y-3 border-l-2 border-borde pl-4">
          {[...p.historial].reverse().map((h) => (
            <li key={h.id} className="text-base">
              <span className="block text-sm text-suave">{fecha(h.fecha)} · {new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit' }).format(new Date(h.fecha))}</span>
              {h.motivo}
              {h.motivo_interno && <span className="mt-1 block rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"><strong>Motivo del cambio:</strong> {h.motivo_interno}</span>}
              {h.estatus_anterior !== h.estatus_nuevo && <span className="block text-sm text-suave">{h.estatus_anterior ? `${TEXTO_ESTATUS_INTERNO[h.estatus_anterior as keyof typeof TEXTO_ESTATUS_INTERNO] ?? h.estatus_anterior} → ` : ''}{TEXTO_ESTATUS_INTERNO[h.estatus_nuevo as keyof typeof TEXTO_ESTATUS_INTERNO] ?? h.estatus_nuevo}</span>}
            </li>
          ))}
          {p.historial.length === 0 && <li className="text-base text-suave">Sin movimientos todavía.</li>}
        </ol>
      </Seccion>
    </>
  )
}
