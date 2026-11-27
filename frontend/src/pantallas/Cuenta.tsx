import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { CircleCheck } from 'lucide-react'
import { api, fijarToken } from '../api'
import { ETIQUETA_ROL, useAuth } from '../auth'
import { Alerta, Boton, Campo, Tarjeta } from '../componentes/ui'

export function Cuenta() {
  const { usuario } = useAuth()
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetir, setRepetir] = useState('')
  const m = useMutation({
    mutationFn: () => api<{ accessToken: string }>('/auth/cambiar-contrasena', { method: 'POST', body: JSON.stringify({ actual, nueva }) }),
    // Al cambiarla se cierran las demás sesiones; la actual recibe una nueva.
    onSuccess: (r) => { fijarToken(r.accessToken); setActual(''); setNueva(''); setRepetir('') },
  })
  if (!usuario) return null
  const error = nueva && nueva.length < 10 ? 'Usa al menos 10 caracteres.' : undefined
  const distinta = repetir && nueva !== repetir ? 'Las contraseñas no coinciden.' : undefined
  const listo = !!actual && nueva.length >= 10 && nueva === repetir
  return (
    <>
      <h1 className="text-2xl font-bold">Mi cuenta</h1>
      <Tarjeta className="mt-5">
        <dl className="grid gap-3 text-base sm:grid-cols-2">
          <div><dt className="text-sm text-suave">Nombre</dt><dd className="font-semibold">{usuario.nombre}</dd></div>
          <div><dt className="text-sm text-suave">Correo</dt><dd className="font-semibold">{usuario.correo}</dd></div>
          <div><dt className="text-sm text-suave">Perfil</dt><dd className="font-semibold">{ETIQUETA_ROL[usuario.rol]}</dd></div>
        </dl>
      </Tarjeta>
      <Tarjeta className="mt-5">
        <h2 className="text-xl font-bold">Cambiar mi contraseña</h2>
        <p className="mt-1 text-base text-suave">Al cambiarla cerramos tu sesión en los demás dispositivos.</p>
        <form className="mt-4 max-w-md space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
          <Campo etiqueta="Contraseña actual" type="password" autoComplete="current-password" value={actual} onChange={(e) => { setActual(e.target.value); m.reset() }} />
          <Campo etiqueta="Contraseña nueva" type="password" autoComplete="new-password" value={nueva} error={error} ayuda="Mínimo 10 caracteres." onChange={(e) => { setNueva(e.target.value); m.reset() }} />
          <Campo etiqueta="Repite la contraseña nueva" type="password" autoComplete="new-password" value={repetir} error={distinta} onChange={(e) => { setRepetir(e.target.value); m.reset() }} />
          <Boton type="submit" cargando={m.isPending} disabled={!listo}>Cambiar contraseña</Boton>
          {m.isSuccess && <p role="status" className="flex items-center gap-2 text-base font-medium text-exito"><CircleCheck className="size-5" aria-hidden />Listo. Tu contraseña se cambió.</p>}
          {m.isError && <Alerta>{(m.error as Error).message}</Alerta>}
        </form>
      </Tarjeta>
    </>
  )
}
