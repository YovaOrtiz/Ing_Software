import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { BellPlus, Building2, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Miniatura } from '../componentes/Visor'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { TEXTO_INMUEBLE, TEXTO_OPERACION, montoTexto } from '../estatus'
import type { ResultadoCatalogo, Sugerencia, TarjetaCatalogo } from '../tipos'

const selectClase = 'min-h-12 w-full rounded-xl border border-borde bg-white px-3 text-base'
const CLAVES = ['operacion', 'ciudad', 'tipo', 'precioMin', 'precioMax', 'administracion'] as const

function Resultado({ p }: { p: TarjetaCatalogo }) {
  return (
    <Link to={`/buscar/${p.id}`} className="elevar block overflow-hidden rounded-2xl border border-borde bg-white shadow-tarjeta">
      {p.fotoId
        ? <Miniatura ruta={`/fotos/${p.fotoId}/archivo`} alt={`${TEXTO_INMUEBLE[p.tipo_inmueble]} en ${p.colonia ?? p.ciudad}`} />
        : <div className="grid aspect-4/3 place-items-center bg-marca-50 text-marca-700"><Building2 className="size-10" aria-hidden /><span className="sr-only">Sin fotografía</span></div>}
      <div className="p-4">
        <p className="text-2xl font-extrabold tracking-tight text-marca-800">{montoTexto(p)}</p>
        <p className="mt-1 text-base">{TEXTO_INMUEBLE[p.tipo_inmueble]} · {TEXTO_OPERACION[p.tipo_operacion]}</p>
        <p className="text-base text-suave">{[p.colonia, p.ciudad].filter(Boolean).join(', ')}</p>
        {p.con_administracion && <div className="mt-2"><Insignia tono="marca">Administrada por SAGI</Insignia></div>}
      </div>
    </Link>
  )
}

export function Catalogo() {
  const [params, setParams] = useSearchParams()
  const [masFiltros, setMasFiltros] = useState(() => !!(params.get('precioMin') || params.get('precioMax') || params.get('administracion')))
  const filtros = Object.fromEntries(CLAVES.map((k) => [k, params.get(k) ?? ''])) as Record<(typeof CLAVES)[number], string>
  const pagina = Number(params.get('pagina') ?? 1) || 1
  const hayFiltros = CLAVES.some((k) => filtros[k])

  const poner = (cambios: Record<string, string>) => {
    const n = new URLSearchParams(params)
    for (const [k, v] of Object.entries(cambios)) {
      if (v) n.set(k, v)
      else n.delete(k)
    }
    if (!('pagina' in cambios)) n.delete('pagina')
    setParams(n, { replace: true })
  }

  const ciudades = useQuery({ queryKey: ['ciudades'], queryFn: () => api<string[]>('/catalogo/ciudades'), staleTime: 5 * 60_000 })
  const consulta = params.toString()
  const q = useQuery({ queryKey: ['catalogo', consulta], queryFn: () => api<ResultadoCatalogo>(`/catalogo?${consulta}`), placeholderData: (prev) => prev })

  const guardar = useMutation({
    mutationFn: () => api('/busquedas', {
      method: 'POST',
      body: JSON.stringify({
        tipo_operacion: filtros.operacion || undefined, ciudad: filtros.ciudad || undefined, tipo_inmueble: filtros.tipo || undefined,
        precio_min: filtros.precioMin ? Number(filtros.precioMin) : undefined, precio_max: filtros.precioMax ? Number(filtros.precioMax) : undefined,
        con_administracion: filtros.administracion ? filtros.administracion === 'true' : undefined,
      }),
    }),
  })

  const quitar = (s: Sugerencia) => poner(s.quitar === 'precio' ? { precioMin: '', precioMax: '' } : { [s.quitar]: '' })

  return (
    <>
      <h1 className="text-2xl font-bold">Buscar una propiedad</h1>
      <form className="mt-4 space-y-3" onSubmit={(e) => e.preventDefault()} aria-label="Filtros de búsqueda">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="f-op" className="mb-1.5 block text-base font-medium">Quiero</label>
            <select id="f-op" className={selectClase} value={filtros.operacion} onChange={(e) => poner({ operacion: e.target.value })}>
              <option value="">Comprar o rentar</option><option value="VENTA">Comprar</option><option value="RENTA">Rentar</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-ci" className="mb-1.5 block text-base font-medium">Ciudad</label>
            <select id="f-ci" className={selectClase} value={filtros.ciudad} onChange={(e) => poner({ ciudad: e.target.value })}>
              <option value="">Todas</option>
              {ciudades.data?.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-ti" className="mb-1.5 block text-base font-medium">Tipo de propiedad</label>
            <select id="f-ti" className={selectClase} value={filtros.tipo} onChange={(e) => poner({ tipo: e.target.value })}>
              <option value="">Todas</option>
              {Object.entries(TEXTO_INMUEBLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>

        <button type="button" onClick={() => setMasFiltros(!masFiltros)} aria-expanded={masFiltros}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-base font-semibold text-marca-700">
          <SlidersHorizontal className="size-5" aria-hidden />Más filtros
        </button>
        {masFiltros && (
          <div className="grid gap-3 rounded-2xl bg-marca-50 p-4 sm:grid-cols-3">
            <div>
              <label htmlFor="f-min" className="mb-1.5 block text-base font-medium">Precio mínimo (MXN)</label>
              <input id="f-min" key={`min-${filtros.precioMin}`} type="number" inputMode="numeric" min="0" className={selectClase} defaultValue={filtros.precioMin}
                onBlur={(e) => e.target.value !== filtros.precioMin && poner({ precioMin: e.target.value })} />
            </div>
            <div>
              <label htmlFor="f-max" className="mb-1.5 block text-base font-medium">Precio máximo (MXN)</label>
              <input id="f-max" key={`max-${filtros.precioMax}`} type="number" inputMode="numeric" min="0" className={selectClase} defaultValue={filtros.precioMax}
                onBlur={(e) => e.target.value !== filtros.precioMax && poner({ precioMax: e.target.value })} />
            </div>
            <div>
              <label htmlFor="f-ad" className="mb-1.5 block text-base font-medium">Administración</label>
              <select id="f-ad" className={selectClase} value={filtros.administracion} onChange={(e) => poner({ administracion: e.target.value })}>
                <option value="">Con o sin SAGI</option><option value="true">Administrada por SAGI</option><option value="false">Sin administración</option>
              </select>
            </div>
          </div>
        )}
        {hayFiltros && <Boton variante="secundario" type="button" onClick={() => { setParams({}, { replace: true }); guardar.reset() }}>Limpiar filtros</Boton>}
      </form>

      <div className="mt-6" aria-live="polite">
        {q.isLoading && <Cargando />}
        {q.isError && <Alerta>{(q.error as Error).message}</Alerta>}
        {q.data && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-base text-suave">{q.data.total === 0 ? 'No encontramos propiedades' : `${q.data.total} ${q.data.total === 1 ? 'propiedad' : 'propiedades'}`}</p>
              {hayFiltros && !guardar.isSuccess && (
                <Boton variante="secundario" cargando={guardar.isPending} onClick={() => guardar.mutate()}><BellPlus className="size-5" aria-hidden />Avisarme de nuevas</Boton>
              )}
            </div>
            {guardar.isSuccess && <p role="status" className="mt-2 text-base font-medium text-exito">Listo. Te avisaremos cuando se publique una propiedad como esta.</p>}
            {guardar.isError && <div className="mt-2"><Alerta>{(guardar.error as Error).message}</Alerta></div>}

            {q.data.total === 0 ? (
              <div className="mt-4 space-y-3">
                <Vacio titulo="Nada con esos filtros" texto="Prueba ampliando la búsqueda o pide que te avisemos cuando llegue algo así." />
                {q.data.sugerencias.map((s) => (
                  <Tarjeta key={s.quitar} className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-base">Si quitas {s.texto}, hay <strong>{s.cantidad}</strong> {s.cantidad === 1 ? 'propiedad' : 'propiedades'}.</p>
                    <Boton variante="secundario" onClick={() => quitar(s)}>Quitar este filtro</Boton>
                  </Tarjeta>
                ))}
              </div>
            ) : (
              <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {q.data.items.map((p) => <li key={p.id}><Resultado p={p} /></li>)}
              </ul>
            )}

            {q.data.paginas > 1 && (
              <nav aria-label="Páginas" className="mt-6 flex items-center justify-between gap-3">
                <Boton variante="secundario" disabled={pagina <= 1} onClick={() => poner({ pagina: String(pagina - 1) })}><ChevronLeft className="size-5" aria-hidden />Anterior</Boton>
                <span className="text-base text-suave">Página {q.data.pagina} de {q.data.paginas}</span>
                <Boton variante="secundario" disabled={pagina >= q.data.paginas} onClick={() => poner({ pagina: String(pagina + 1) })}>Siguiente<ChevronRight className="size-5" aria-hidden /></Boton>
              </nav>
            )}
          </>
        )}
      </div>
    </>
  )
}
