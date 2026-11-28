import { useRef } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ImagePlus, Trash2 } from 'lucide-react'
import { api } from '../api'
import { Miniatura } from './Visor'
import { Alerta, Boton } from './ui'

export interface FotoItem { id: number; descripcion: string | null }

/** Fotos de una propiedad: ver, agregar y quitar. `rutaBase` es la ruta del API (…/fotos). */
export function GaleriaFotos({ fotos, rutaBase, editable = true, vacio, onListo }: {
  fotos: FotoItem[]; rutaBase: string; editable?: boolean; vacio?: string; onListo: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const subir = useMutation({
    mutationFn: async (archivos: File[]) => {
      for (const a of archivos) {
        const fd = new FormData()
        fd.append('archivo', a)
        await api(rutaBase, { method: 'POST', body: fd })
      }
    },
    onSettled: onListo,
  })
  const quitar = useMutation({
    mutationFn: (id: number) => api(`${rutaBase}/${id}`, { method: 'DELETE' }),
    onSuccess: onListo,
  })
  const error = (subir.error ?? quitar.error) as Error | null
  return (
    <>
      {fotos.length === 0 && <p className="mb-3 text-base text-suave">{vacio ?? 'Aún no hay fotografías. Sube las mejores del inmueble (JPG, PNG o WEBP, hasta 5 MB cada una).'}</p>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {fotos.map((x, i) => (
          <li key={x.id} className="relative">
            <Miniatura ruta={`/fotos/${x.id}/archivo`} alt={x.descripcion ?? `Foto ${i + 1}`} />
            {editable && (
              <button onClick={() => { if (window.confirm('¿Quitar esta foto?')) quitar.mutate(x.id) }} aria-label={`Quitar foto ${i + 1}`}
                className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-white/90 text-error shadow"><Trash2 className="size-5" aria-hidden /></button>
            )}
          </li>
        ))}
      </ul>
      {editable && (
        <>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" aria-label="Elegir fotografías"
            onChange={(e) => { const a = [...(e.target.files ?? [])]; e.target.value = ''; if (a.length) subir.mutate(a) }} />
          <div className="mt-4"><Boton variante="secundario" cargando={subir.isPending} onClick={() => input.current?.click()}><ImagePlus className="size-5" aria-hidden />Agregar fotos</Boton></div>
        </>
      )}
      {error && <div className="mt-3"><Alerta>{error.message}</Alerta></div>}
    </>
  )
}
