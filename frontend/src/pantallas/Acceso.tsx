import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../useAuth'
import { Alerta, Boton, Campo, Logo, Tarjeta } from '../componentes/ui'

const correo = z.string().trim().min(1, 'Escribe tu correo.').pipe(z.email('Escribe un correo válido, por ejemplo nombre@correo.com.'))

const esquemaEntrar = z.object({ correo, contrasena: z.string().min(1, 'Escribe tu contraseña.') })
const esquemaRegistro = z.object({
  nombre: z.string().trim().min(2, 'Escribe tu nombre completo.'),
  correo,
  telefono: z.string().regex(/^\d{10}$/, 'Escribe un teléfono de 10 dígitos, sin espacios ni guiones.'),
  contrasena: z.string().min(10, 'Usa al menos 10 caracteres.'),
})

function Marco({ titulo, subtitulo, children, pie }: { titulo: string; subtitulo: string; children: React.ReactNode; pie: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-marca-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="absolute -right-24 -top-24 size-96 rounded-full bg-marca-700/60 blur-3xl" />
        <div aria-hidden className="absolute -bottom-32 -left-20 size-96 rounded-full bg-acento/25 blur-3xl" />
        <span className="relative inline-flex items-center gap-2.5 text-xl font-extrabold"><img src="/favicon.svg" alt="" className="size-9" />SAGI</span>
        <div className="relative max-w-md">
          <p className="text-4xl font-bold leading-tight">Tu propiedad, de la valoración a la firma, en un solo lugar.</p>
          <ul className="mt-8 space-y-3 text-lg text-marca-100">
            <li className="flex gap-3"><span aria-hidden className="mt-2.5 size-2 shrink-0 rounded-full bg-acento" />Sigue cada paso de tu venta o renta.</li>
            <li className="flex gap-3"><span aria-hidden className="mt-2.5 size-2 shrink-0 rounded-full bg-acento" />Un asesor de SAGI te acompaña siempre.</li>
            <li className="flex gap-3"><span aria-hidden className="mt-2.5 size-2 shrink-0 rounded-full bg-acento" />Ofertas, documentos y pagos con claridad.</li>
            <li className="flex gap-3"><span aria-hidden className="mt-2.5 size-2 shrink-0 rounded-full bg-acento" />Si te falta capital para comprar, Credix te ofrece financiamiento.</li>
          </ul>
        </div>
        <p className="relative text-sm text-marca-200">SAGI Inmobiliaria</p>
      </aside>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-8 lg:max-w-lg lg:px-10">
        <div className="text-center lg:hidden"><Logo /></div>
        <Tarjeta className="lg:border-0 lg:p-0 lg:shadow-none lg:bg-transparent">
          <h1 className="text-3xl font-bold">{titulo}</h1>
          <p className="mt-1.5 text-base text-suave">{subtitulo}</p>
          <div className="mt-7">{children}</div>
        </Tarjeta>
        <p className="text-center text-base text-suave">{pie}</p>
      </main>
    </div>
  )
}

export function Entrar() {
  const { usuario, entrar } = useAuth()
  const destino = (useLocation().state as { desde?: string } | null)?.desde ?? '/'
  const [error, setError] = useState('')
  const f = useForm({ resolver: zodResolver(esquemaEntrar), defaultValues: { correo: '', contrasena: '' } })
  if (usuario) return <Navigate to={destino} replace />

  return (
    <Marco titulo="Bienvenido" subtitulo="Inicia sesión para ver tus propiedades y tus solicitudes."
      pie={<>¿Aún no tienes cuenta? <Link to="/registro" className="font-semibold text-marca-700 underline">Crear cuenta</Link></>}>
      <form className="space-y-5" noValidate onSubmit={f.handleSubmit(async (d) => {
        setError('')
        try { await entrar(d.correo, d.contrasena) } catch (e) { setError((e as Error).message) }
      })}>
        {error && <Alerta>{error}</Alerta>}
        <Campo etiqueta="Correo electrónico" type="email" autoComplete="email" inputMode="email" error={f.formState.errors.correo?.message} {...f.register('correo')} />
        <Campo etiqueta="Contraseña" type="password" autoComplete="current-password" error={f.formState.errors.contrasena?.message} {...f.register('contrasena')} />
        <Boton type="submit" cargando={f.formState.isSubmitting} className="w-full">Entrar</Boton>
      </form>
    </Marco>
  )
}

export function Registrarse() {
  const { usuario, registrar } = useAuth()
  const [error, setError] = useState('')
  const f = useForm({ resolver: zodResolver(esquemaRegistro), defaultValues: { nombre: '', correo: '', telefono: '', contrasena: '' } })
  if (usuario) return <Navigate to="/" replace />

  return (
    <Marco titulo="Crea tu cuenta" subtitulo="Te toma menos de un minuto. Sirve para vender, rentar, comprar o buscar una propiedad."
      pie={<>¿Ya tienes cuenta? <Link to="/entrar" className="font-semibold text-marca-700 underline">Iniciar sesión</Link></>}>
      <form className="space-y-5" noValidate onSubmit={f.handleSubmit(async (d) => {
        setError('')
        try { await registrar(d) } catch (e) { setError((e as Error).message) }
      })}>
        {error && <Alerta>{error}</Alerta>}
        <Campo etiqueta="Nombre completo" autoComplete="name" error={f.formState.errors.nombre?.message} {...f.register('nombre')} />
        <Campo etiqueta="Correo electrónico" type="email" autoComplete="email" inputMode="email" error={f.formState.errors.correo?.message} {...f.register('correo')} />
        <Campo etiqueta="Teléfono celular" type="tel" autoComplete="tel-national" inputMode="numeric" maxLength={10}
          ayuda="10 dígitos. Tu asesor te contactará a este número." error={f.formState.errors.telefono?.message} {...f.register('telefono')} />
        <Campo etiqueta="Contraseña" type="password" autoComplete="new-password"
          ayuda="Al menos 10 caracteres." error={f.formState.errors.contrasena?.message} {...f.register('contrasena')} />
        <Boton type="submit" cargando={f.formState.isSubmitting} className="w-full">Crear mi cuenta</Boton>
      </form>
    </Marco>
  )
}
