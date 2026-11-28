import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Building, CheckCircle2, Home, ImagePlus, KeyRound, Landmark, Store, Tent, Trash2, Warehouse } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Alerta, Boton, Campo, Cargando, Tarjeta } from '../componentes/ui'
import { TEXTO_INMUEBLE, dinero } from '../estatus'
import type { TipoInmueble, TipoOperacion } from '../tipos'

interface Form {
  tipo_operacion?: TipoOperacion; con_administracion?: boolean; tipo_inmueble?: TipoInmueble
  direccion: string; colonia: string; ciudad: string; monto: string; descripcion: string
}
const VACIO: Form = { direccion: '', colonia: '', ciudad: '', monto: '', descripcion: '' }
const TOTAL = 5
const MAX_FOTOS = 20
const MAX_MB = 5
const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp']
const ICONOS: Record<TipoInmueble, typeof Home> = { CASA: Home, DEPARTAMENTO: Building, TERRENO: Tent, LOCAL: Store, OFICINA: Landmark, BODEGA: Warehouse }

function Opcion({ activa, onClick, titulo, texto, icono: Icono }: { activa: boolean; onClick: () => void; titulo: string; texto?: string; icono?: typeof Home }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={activa}
      className={`flex min-h-14 w-full items-start gap-3 rounded-xl border-2 p-4 text-left transition-colors ${activa ? 'border-marca-700 bg-marca-50' : 'border-borde bg-white hover:border-marca-600'}`}>
      {Icono && <Icono className="mt-0.5 size-6 shrink-0 text-marca-700" aria-hidden />}
      <span><span className="block text-base font-semibold">{titulo}</span>{texto && <span className="mt-0.5 block text-base text-suave">{texto}</span>}</span>
    </button>
  )
}

function validar(paso: number, f: Form): Record<string, string> {
  const e: Record<string, string> = {}
  if (paso === 1) {
    if (!f.tipo_operacion) e.tipo_operacion = 'Elige si quieres vender o rentar.'
    if (f.tipo_operacion === 'RENTA' && f.con_administracion === undefined) e.con_administracion = 'Elige una opción para continuar.'
  }
  if (paso === 2) {
    if (!f.tipo_inmueble) e.tipo_inmueble = 'Elige el tipo de propiedad.'
    if (f.direccion.trim().length < 5) e.direccion = 'Escribe la calle y el número.'
    if (f.ciudad.trim().length < 2) e.ciudad = 'Escribe la ciudad donde está la propiedad.'
  }
  if (paso === 3 && f.monto.trim() && !(Number(f.monto.replace(/[,\s$]/g, '')) > 0)) e.monto = 'Escribe solo números, por ejemplo 1500000.'
  return e
}

type Borrador = { f: Form; paso: number }

/** Carga el borrador guardado y solo entonces monta el asistente, que arranca ya con esos datos. */
export function NuevaPropiedad() {
  const borrador = useQuery({ queryKey: ['borrador'], queryFn: () => api<{ datos: Borrador } | null>('/propiedades/borrador'), staleTime: 0, gcTime: 0 })
  if (borrador.isLoading) return <Cargando />
  // Si falla la consulta se empieza en blanco, igual que antes.
  const d = borrador.data?.datos
  return <Asistente inicial={d?.f ? d : undefined} />
}

function Asistente({ inicial }: { inicial?: Borrador }) {
  const qc = useQueryClient()
  const [paso, setPaso] = useState(() => (inicial ? Math.min(inicial.paso || 1, TOTAL) : 1))
  const [f, setF] = useState<Form>(() => (inicial ? { ...VACIO, ...inicial.f } : VACIO))
  const [errores, setErrores] = useState<Record<string, string>>({})
  const retomado = !!inicial
  const [guardadoOk, setGuardadoOk] = useState(false)
  const [fotos, setFotos] = useState<File[]>([])
  const [avisoFotos, setAvisoFotos] = useState('')
  const inputFotos = useRef<HTMLInputElement>(null)
  const vistas = useMemo(() => fotos.map((a) => URL.createObjectURL(a)), [fotos])
  useEffect(() => () => vistas.forEach((u) => URL.revokeObjectURL(u)), [vistas])

  const guardar = (nf: Form, np: number) => api('/propiedades/borrador', { method: 'PUT', body: JSON.stringify({ datos: { f: nf, paso: np } }) }).then(() => setGuardadoOk(true)).catch(() => {})

  const enviar = useMutation({
    mutationFn: async () => {
      const r = await api<{ id: number; sinPlaza: boolean }>('/propiedades', { method: 'POST', body: JSON.stringify({
        tipo_operacion: f.tipo_operacion, con_administracion: f.tipo_operacion === 'RENTA' ? !!f.con_administracion : undefined,
        tipo_inmueble: f.tipo_inmueble, direccion: f.direccion.trim(), colonia: f.colonia.trim() || undefined, ciudad: f.ciudad.trim(),
        monto_esperado: f.monto.trim() ? Number(f.monto.replace(/[,\s$]/g, '')) : undefined, descripcion: f.descripcion.trim() || undefined,
      }) })
      // La propiedad ya quedó registrada. Si una foto falla no se pierde nada: se puede agregar después.
      let fotosFallidas = 0
      for (const a of fotos) {
        try { const fd = new FormData(); fd.append('archivo', a); await api(`/propiedades/${r.id}/fotos`, { method: 'POST', body: fd }) }
        catch { fotosFallidas++ }
      }
      return { ...r, fotosFallidas }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['mias'] }); qc.invalidateQueries({ queryKey: ['notificaciones'] }) },
  })

  const elegirFotos = (nuevas: File[]) => {
    const buenas = nuevas.filter((a) => TIPOS_FOTO.includes(a.type) && a.size <= MAX_MB * 1024 * 1024)
    const sobran = Math.max(0, fotos.length + buenas.length - MAX_FOTOS)
    setFotos((p) => [...p, ...buenas].slice(0, MAX_FOTOS))
    setAvisoFotos(buenas.length < nuevas.length ? `Algunas fotos no se agregaron: deben ser JPG, PNG o WEBP de hasta ${MAX_MB} MB.` : sobran ? `Solo se admiten ${MAX_FOTOS} fotos.` : '')
  }

  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setF((p) => ({ ...p, [k]: v })); setErrores((p) => ({ ...p, [k]: '' })) }
  const siguiente = () => {
    const e = validar(paso, f); setErrores(e)
    if (Object.keys(e).length) return
    guardar(f, paso + 1); setPaso(paso + 1); window.scrollTo({ top: 0 })
  }
  const atras = () => { setPaso(paso - 1); window.scrollTo({ top: 0 }) }

  if (enviar.isSuccess) return (
    <Tarjeta className="mx-auto max-w-xl text-center">
      <CheckCircle2 className="mx-auto size-14 text-exito" aria-hidden />
      <h1 className="mt-3 text-2xl font-bold">¡Listo! Recibimos tu propiedad</h1>
      <ol className="mx-auto mt-4 max-w-sm space-y-2 text-left text-base text-suave">
        <li>1. Asignamos un asesor a tu propiedad.</li>
        <li>2. El asesor se pone en contacto contigo para agendar una visita.</li>
        <li>3. Valoramos tu propiedad y la publicamos.</li>
      </ol>
      {enviar.data.fotosFallidas > 0 && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-base text-amber-900">No pudimos subir {enviar.data.fotosFallidas} foto(s). Puedes agregarlas en «Mis propiedades».</p>}
      {enviar.data.sinPlaza && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-base text-amber-900">Aún no tenemos oficina en esa ciudad. Nuestro equipo revisará tu caso y te avisará.</p>}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Link to="/propiedades" className="contents"><Boton>Ver mis propiedades</Boton></Link>
        <Link to="/" className="contents"><Boton variante="secundario">Ir al inicio</Boton></Link>
      </div>
    </Tarjeta>
  )

  const esRenta = f.tipo_operacion === 'RENTA'
  return (
    <div className="mx-auto max-w-xl">
      <Link to="/" className="inline-flex min-h-11 items-center gap-1 text-base text-suave"><ArrowLeft className="size-4" aria-hidden />Inicio</Link>
      <h1 className="mt-2 text-2xl font-bold">Registrar mi propiedad</h1>
      <p className="mt-1 text-base text-suave" aria-live="polite">Paso {paso} de {TOTAL}{guardadoOk && ' · Avance guardado'}</p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label="Avance del registro" aria-valuenow={paso} aria-valuemin={1} aria-valuemax={TOTAL}>
        <div className="h-full bg-marca-700 transition-all" style={{ width: `${(paso / TOTAL) * 100}%` }} />
      </div>
      {retomado && paso > 1 && <p className="mt-3 rounded-xl bg-marca-50 p-3 text-base text-marca-800">Retomamos tu registro donde lo dejaste.</p>}

      <Tarjeta className="mt-5">
        {paso === 1 && (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold">¿Qué quieres hacer con tu propiedad?</h2>
            <Opcion icono={Home} titulo="Venderla" texto="Un asesor te ayuda a encontrar comprador." activa={f.tipo_operacion === 'VENTA'} onClick={() => setF((p) => ({ ...p, tipo_operacion: 'VENTA', con_administracion: undefined }))} />
            <Opcion icono={KeyRound} titulo="Rentarla" texto="Un asesor te ayuda a encontrar inquilino." activa={esRenta} onClick={() => set('tipo_operacion', 'RENTA')} />
            {errores.tipo_operacion && <p role="alert" className="text-sm font-medium text-error">{errores.tipo_operacion}</p>}
            {esRenta && (
              <div className="space-y-3 border-t border-borde pt-4">
                <h3 className="text-lg font-semibold">¿Quieres que SAGI administre tu renta?</h3>
                <Opcion titulo="Sí, que SAGI la administre" texto="Nos encargamos del cobro mensual y del seguimiento con tu inquilino." activa={f.con_administracion === true} onClick={() => set('con_administracion', true)} />
                <Opcion titulo="No, yo me encargo" texto="SAGI solo busca al inquilino y formaliza el contrato." activa={f.con_administracion === false} onClick={() => set('con_administracion', false)} />
                {errores.con_administracion && <p role="alert" className="text-sm font-medium text-error">{errores.con_administracion}</p>}
              </div>
            )}
          </div>
        )}

        {paso === 2 && (
          <div className="space-y-5">
            <h2 className="text-xl font-semibold">¿Qué propiedad es y dónde está?</h2>
            <fieldset>
              <legend className="mb-2 text-base font-medium">Tipo de propiedad</legend>
              <div className="grid grid-cols-2 gap-3">
                {(Object.keys(TEXTO_INMUEBLE) as TipoInmueble[]).map((t) => (
                  <Opcion key={t} icono={ICONOS[t]} titulo={TEXTO_INMUEBLE[t]} activa={f.tipo_inmueble === t} onClick={() => set('tipo_inmueble', t)} />
                ))}
              </div>
              {errores.tipo_inmueble && <p role="alert" className="mt-1.5 text-sm font-medium text-error">{errores.tipo_inmueble}</p>}
            </fieldset>
            <Campo etiqueta="Calle y número" autoComplete="street-address" value={f.direccion} onChange={(e) => set('direccion', e.target.value)} error={errores.direccion} />
            <Campo etiqueta="Colonia (opcional)" value={f.colonia} onChange={(e) => set('colonia', e.target.value)} />
            <Campo etiqueta="Ciudad" autoComplete="address-level2" value={f.ciudad} onChange={(e) => set('ciudad', e.target.value)} error={errores.ciudad} ayuda="Con esto sabemos qué oficina de SAGI atenderá tu propiedad." />
          </div>
        )}

        {paso === 3 && (
          <div className="space-y-5">
            <h2 className="text-xl font-semibold">Un poco más de detalle</h2>
            <Campo etiqueta={esRenta ? 'Renta mensual que esperas (opcional)' : 'Precio que esperas (opcional)'} inputMode="numeric" placeholder="Ej. 1500000"
              value={f.monto} onChange={(e) => set('monto', e.target.value)} error={errores.monto}
              ayuda="Es solo una idea. Tu asesor te dará una valoración profesional en la visita." />
            <div>
              <label htmlFor="desc" className="mb-1.5 block text-base font-medium">Cuéntanos algo de tu propiedad (opcional)</label>
              <textarea id="desc" rows={4} maxLength={1000} value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)}
                placeholder="Recámaras, baños, estacionamiento, remodelaciones…" className="w-full rounded-xl border border-borde bg-white p-4 text-base" />
            </div>
          </div>
        )}

        {paso === 4 && (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold">Fotos de tu propiedad (opcional)</h2>
            <p className="text-base text-suave">Las propiedades con buenas fotos se {esRenta ? 'rentan' : 'venden'} más rápido. Tu asesor también podrá agregar o cambiar fotos después. JPG, PNG o WEBP, hasta {MAX_MB} MB cada una.</p>
            {fotos.length > 0 && (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {fotos.map((a, i) => (
                  <li key={`${a.name}-${i}`} className="relative">
                    <img src={vistas[i]} alt={`Foto ${i + 1}: ${a.name}`} className="aspect-4/3 w-full rounded-xl object-cover" />
                    <button type="button" onClick={() => setFotos((p) => p.filter((_, j) => j !== i))} aria-label={`Quitar foto ${i + 1}`}
                      className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-white/90 text-error shadow"><Trash2 className="size-5" aria-hidden /></button>
                  </li>
                ))}
              </ul>
            )}
            <input ref={inputFotos} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" aria-label="Elegir fotografías"
              onChange={(e) => { const a = [...(e.target.files ?? [])]; e.target.value = ''; if (a.length) elegirFotos(a) }} />
            <Boton type="button" variante="secundario" onClick={() => inputFotos.current?.click()}><ImagePlus className="size-5" aria-hidden />{fotos.length ? 'Agregar más fotos' : 'Agregar fotos'}</Boton>
            {avisoFotos && <p role="alert" className="text-sm font-medium text-error">{avisoFotos}</p>}
          </div>
        )}

        {paso === 5 && (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold">Revisa tus datos</h2>
            <dl className="divide-y divide-borde text-base">
              {[
                ['Quieres', f.tipo_operacion === 'VENTA' ? 'Vender' : `Rentar ${f.con_administracion ? '(con administración de SAGI)' : '(sin administración)'}`],
                ['Propiedad', f.tipo_inmueble ? TEXTO_INMUEBLE[f.tipo_inmueble] : ''],
                ['Dirección', [f.direccion, f.colonia, f.ciudad].filter(Boolean).join(', ')],
                [esRenta ? 'Renta esperada' : 'Precio esperado', f.monto.trim() ? dinero(Number(f.monto.replace(/[,\s$]/g, ''))) ?? '' : 'Lo definirá tu asesor'],
                ...(f.descripcion.trim() ? [['Notas', f.descripcion.trim()]] : []),
                ['Fotos', fotos.length ? `${fotos.length} foto(s)` : 'Sin fotos por ahora'],
              ].map(([k, v]) => <div key={k} className="grid gap-1 py-3 sm:grid-cols-3"><dt className="text-suave">{k}</dt><dd className="font-medium sm:col-span-2">{v}</dd></div>)}
            </dl>
            {enviar.isError && <Alerta>{(enviar.error as Error).message}</Alerta>}
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          {paso > 1 ? <Boton type="button" variante="secundario" onClick={atras}>Atrás</Boton> : <span />}
          {paso < TOTAL
            ? <Boton type="button" onClick={siguiente}>Continuar</Boton>
            : <Boton type="button" cargando={enviar.isPending} onClick={() => enviar.mutate()}>{enviar.isPending && fotos.length ? 'Enviando propiedad y fotos…' : 'Enviar mi propiedad'}</Boton>}
        </div>
      </Tarjeta>
    </div>
  )
}
