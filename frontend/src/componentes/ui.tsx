import { forwardRef, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Eye, EyeOff, Loader2, TriangleAlert } from 'lucide-react'

export function Boton({ cargando, children, variante = 'principal', className = '', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { cargando?: boolean; variante?: 'principal' | 'secundario' }) {
  const base = 'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-base font-semibold transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto'
  const estilo = variante === 'principal'
    ? 'bg-marca-700 text-white shadow-sm hover:bg-marca-800 hover:shadow-md'
    : 'border border-borde bg-white text-texto shadow-sm hover:border-marca-200 hover:bg-marca-50'
  return (
    <button className={`${base} ${estilo} ${className}`} disabled={p.disabled || cargando} {...p}>
      {cargando && <Loader2 className="size-5 animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

interface CampoProps extends InputHTMLAttributes<HTMLInputElement> { etiqueta: string; ayuda?: string; error?: string }

export const Campo = forwardRef<HTMLInputElement, CampoProps>(function Campo({ etiqueta, ayuda, error, type = 'text', ...p }, ref) {
  const id = useId()
  const [ver, setVer] = useState(false)
  const esClave = type === 'password'
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-base font-medium">{etiqueta}</label>
      <div className="relative">
        <input
          id={id} ref={ref} type={esClave && ver ? 'text' : type}
          aria-invalid={!!error} aria-describedby={error ? `${id}-e` : ayuda ? `${id}-a` : undefined}
          className={`min-h-12 w-full rounded-xl border bg-white px-4 text-base placeholder:text-suave/70 ${error ? 'border-error' : 'border-borde'} ${esClave ? 'pr-14' : ''}`}
          {...p}
        />
        {esClave && (
          <button type="button" onClick={() => setVer(!ver)} aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-suave">
            {ver ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        )}
      </div>
      {error
        ? <p id={`${id}-e`} role="alert" className="mt-1.5 text-sm font-medium text-error">{error}</p>
        : ayuda && <p id={`${id}-a`} className="mt-1.5 text-sm text-suave">{ayuda}</p>}
    </div>
  )
}) 

export function Alerta({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-error/30 bg-error-fondo p-4 text-base text-error">
      <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
      <span>{children}</span>
    </div>
  )
}

export function Tarjeta({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-borde bg-white p-6 shadow-tarjeta ${className}`}>{children}</div>
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-marca-800">
      <img src="/favicon.svg" alt="" className="size-9" />
      <span className="leading-none">SAGI<span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-suave">Inmobiliaria</span></span>
    </span>
  )
}

export function Insignia({ children, tono = 'neutro' }: { children: ReactNode; tono?: 'neutro' | 'exito' | 'aviso' | 'error' | 'marca' }) {
  const t = {
    neutro: 'bg-slate-100 text-slate-700', exito: 'bg-exito-fondo text-exito', aviso: 'bg-amber-100 text-amber-800',
    error: 'bg-error-fondo text-error', marca: 'bg-marca-50 text-marca-700',
  }[tono]
  return <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold ring-1 ring-inset ring-black/5 ${t}`}>{children}</span>
}

export function Vacio({ titulo, texto, accion }: { titulo: string; texto: string; accion?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-marca-200 bg-white/70 p-10 text-center">
      <p className="text-lg font-semibold">{titulo}</p>
      <p className="mx-auto mt-1 max-w-md text-base text-suave">{texto}</p>
      {accion && <div className="mt-4 flex justify-center">{accion}</div>}
    </div>
  )
}

export function Cargando() {
  return <div className="grid place-items-center py-16" role="status" aria-label="Cargando"><Loader2 className="size-8 animate-spin text-marca-700" /></div>
}
