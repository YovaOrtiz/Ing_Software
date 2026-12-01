import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Phone, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { GaleriaFotos } from '../componentes/GaleriaFotos'
import { LineaTiempo } from '../componentes/LineaTiempo'
import { TEXTO_ESTATUS, TEXTO_INMUEBLE, TEXTO_OPERACION, dinero, fecha, pasoActual } from '../estatus'
import type { MiPropiedad } from '../tipos'

function Tarjetita({ p }: { p: MiPropiedad }) {
  const qc = useQueryClient()
  const [abierto, setAbierto] = useState(false)
  const enPausa = p.estatus === 'EN_PAUSA'
  const motivoPausa = enPausa ? [...p.historial].reverse().find((h) => h.estatus_nuevo === 'EN_PAUSA')?.motivo : null
  const monto = dinero(p.tipo_operacion === 'VENTA' ? p.precio : p.monto_renta)
  const siguiente = { REGISTRADA: 'Estamos asignando a tu asesor. Te avisaremos en cuanto lo tengamos.', ASIGNADA: 'Tu asesor te contactará para agendar la visita de valoración.',
    VALORADA: 'Estamos revisando los documentos para publicar tu propiedad.', PUBLICADA: 'Tu propiedad ya se muestra a los interesados.',
    EN_NEGOCIACION: 'Tu asesor está negociando una oferta.', EN_PAUSA: 'Tu asesor te dirá qué falta para continuar.', VENDIDA: '¡Felicidades por tu venta!', RENTADA: '¡Felicidades, ya está rentada!', CANCELADA: 'Este proceso se canceló.',
    RECHAZADA: 'Puedes registrar otra propiedad en una ciudad donde tenemos plaza.' }[p.estatus]
  const rechazada = p.estatus === 'RECHAZADA'
  // Registrada en una ciudad sin oficina: aún nadie la atiende; Gerencia Comercial responderá.
  const sinPlaza = p.estatus === 'REGISTRADA' && p.plaza_id === null
  return (
    <Tarjeta>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{p.direccion}</h2>
          <p className="text-base text-suave">{[p.colonia, p.ciudad].filter(Boolean).join(', ')}</p>
          <p className="mt-1 text-base text-suave">{TEXTO_INMUEBLE[p.tipo_inmueble]} · {TEXTO_OPERACION[p.tipo_operacion]}{p.con_administracion && ' · con administración'}{monto && ` · ${monto}`}</p>
        </div>
        <Insignia tono={enPausa || sinPlaza ? 'aviso' : p.estatus === 'CANCELADA' || rechazada ? 'error' : 'marca'}>{TEXTO_ESTATUS[p.estatus]}</Insignia>
      </div>
      {rechazada ? (
        <div role="alert" className="mt-5 rounded-xl border border-error/30 bg-error-fondo p-4 text-base text-error">
          <p className="font-semibold">Esta propiedad no está disponible: SAGI aún no tiene plaza (oficina) en {p.ciudad}.</p>
          {p.infoPlazas && <p className="mt-2">Tenemos plaza en <strong>{p.infoPlazas}</strong>.</p>}
          <p className="mt-2">Si tu propiedad está en una de esas ciudades, vuelve a registrarla escribiendo bien la ciudad.</p>
        </div>
      ) : (
        <div className="mt-5"><LineaTiempo actual={pasoActual(p.estatus, p.historial)} pausa={enPausa} /></div>
      )}
      {sinPlaza && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-base text-amber-900">Aún no tenemos oficina en {p.ciudad}. Gerencia Comercial revisará tu caso y te avisará.</p>}
      {motivoPausa && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-base text-amber-900"><strong>Motivo de la pausa:</strong> {motivoPausa}</p>}
      <p className="mt-4 text-base"><strong>¿Qué sigue?</strong> {sinPlaza ? 'Gerencia Comercial te responderá en cuanto revise tu solicitud.' : siguiente}</p>
      {rechazada && <div className="mt-3"><Link to="/propiedades/nueva" className="contents"><Boton variante="secundario"><Plus className="size-5" aria-hidden />Registrar otra propiedad</Boton></Link></div>}
      {p.asesor && (
        <p className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-marca-50 p-3 text-base">
          Tu asesor: <strong>{p.asesor.nombre}</strong>
          <a href={`tel:${p.asesor.telefono}`} className="inline-flex min-h-11 items-center gap-1 font-semibold text-marca-700 underline"><Phone className="size-4" aria-hidden />{p.asesor.telefono}</a>
        </p>
      )}
      {!rechazada && (
        <div className="mt-4 border-t border-borde pt-4">
          <h3 className="mb-3 text-lg font-semibold">Fotografías</h3>
          <GaleriaFotos fotos={p.fotos} rutaBase={`/propiedades/${p.id}/fotos`} editable={p.puedeEditarFotos}
            vacio={p.puedeEditarFotos ? 'Aún no hay fotos. Las propiedades con buenas fotos se rentan y venden más rápido (JPG, PNG o WEBP, hasta 5 MB cada una).' : 'Tu asesor aún no ha cargado fotos.'}
            onListo={() => qc.invalidateQueries({ queryKey: ['mias'] })} />
          {!p.puedeEditarFotos && p.fotos.length > 0 && <p className="mt-3 text-base text-suave">Tu propiedad ya está en proceso. Si quieres cambiar las fotos, pídeselo a tu asesor.</p>}
        </div>
      )}
      <button onClick={() => setAbierto(!abierto)} aria-expanded={abierto} className="mt-3 inline-flex min-h-11 items-center gap-1 text-base font-semibold text-marca-700">
        Historial de cambios <ChevronDown className={`size-4 transition-transform ${abierto ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {abierto && (
        <ul className="mt-1 space-y-2 border-l-2 border-borde pl-4">
          {[...p.historial].reverse().map((h) => (
            <li key={h.id} className="text-base"><span className="text-suave">{fecha(h.fecha)}</span> — {h.motivo}</li>
          ))}
        </ul>
      )}
    </Tarjeta>
  )
}

export function MisPropiedades() {
  const q = useQuery({ queryKey: ['mias'], queryFn: () => api<MiPropiedad[]>('/propiedades/mias') })
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Mis propiedades</h1>
        <Link to="/propiedades/nueva" className="contents"><Boton><Plus className="size-5" aria-hidden />Registrar propiedad</Boton></Link>
      </div>
      <div className="mt-5 space-y-4">
        {q.isLoading && <Cargando />}
        {q.isError && <Alerta>{(q.error as Error).message}</Alerta>}
        {q.data?.length === 0 && <Vacio titulo="Aún no tienes propiedades" texto="Registra la primera en un par de minutos. Un asesor te acompañará en todo el proceso." accion={<Link to="/propiedades/nueva" className="contents"><Boton>Registrar mi propiedad</Boton></Link>} />}
        {q.data?.map((p) => <Tarjetita key={p.id} p={p} />)}
      </div>
    </>
  )
}
