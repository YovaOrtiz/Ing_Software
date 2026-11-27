import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { archivoProtegido } from '../api'
import { Alerta, Cargando } from './ui'

/** Muestra una imagen o PDF protegido. La URL es temporal y se libera al cerrar. */
function useArchivo(ruta: string | null) {
  const [a, setA] = useState<{ url: string; tipo: string } | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (!ruta) return
    let url: string | null = null
    let vivo = true
    archivoProtegido(ruta)
      .then((r) => { url = r.url; if (vivo) setA(r) })
      .catch(() => vivo && setError(true))
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); setA(null); setError(false) }
  }, [ruta])
  return { archivo: a, error }
}

export function Miniatura({ ruta, alt }: { ruta: string; alt: string }) {
  const { archivo, error } = useArchivo(ruta)
  if (error) return <div className="grid aspect-4/3 place-items-center rounded-xl bg-slate-100 text-sm text-suave">Sin vista previa</div>
  if (!archivo) return <div className="aspect-4/3 animate-pulse rounded-xl bg-slate-100" />
  return <img src={archivo.url} alt={alt} className="aspect-4/3 w-full rounded-xl object-cover" />
}

export function Visor({ ruta, titulo, onCerrar }: { ruta: string; titulo: string; onCerrar: () => void }) {
  const { archivo, error } = useArchivo(ruta)
  return (
    <div className="mt-4 rounded-2xl border border-borde bg-slate-50 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-base font-semibold">{titulo}</p>
        <button onClick={onCerrar} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-base font-medium text-suave hover:bg-white">
          <X className="size-5" aria-hidden />Cerrar
        </button>
      </div>
      {error && <Alerta>No pudimos abrir el archivo.</Alerta>}
      {!archivo && !error && <Cargando />}
      {archivo?.tipo === 'application/pdf' && <iframe src={archivo.url} title={titulo} className="h-[70vh] w-full rounded-xl bg-white" />}
      {archivo && archivo.tipo !== 'application/pdf' && <img src={archivo.url} alt={titulo} className="mx-auto max-h-[70vh] rounded-xl" />}
    </div>
  )
}
