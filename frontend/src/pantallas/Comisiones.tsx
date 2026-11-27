import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api'
import { useAuth } from '../auth'
import { Alerta, Boton, Campo, Cargando, Tarjeta } from '../componentes/ui'
import { fecha } from '../estatus'
import type { PanelComisiones } from '../tipos'

export function Comisiones() {
  const { usuario } = useAuth()
  const puedeEditar = usuario?.rol === 'GERENCIA_COMERCIAL'
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['comisiones'], queryFn: () => api<PanelComisiones>('/comercial/comisiones') })
  const [asesor, setAsesor] = useState('')
  const [credix, setCredix] = useState('')
  const m = useMutation({
    mutationFn: () => api('/comercial/comisiones', { method: 'POST', body: JSON.stringify({ porcentaje_asesor: Number(asesor), porcentaje_credix: Number(credix) }) }),
    onSuccess: () => { setAsesor(''); setCredix(''); qc.invalidateQueries({ queryKey: ['comisiones'] }) },
  })
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar los porcentajes.'}</Alerta>
  const { vigente, historial } = q.data
  return (
    <>
      <h1 className="text-2xl font-bold">Porcentajes de comisión</h1>
      <p className="mt-1 text-base text-suave">Se aplican sobre el precio pactado (venta) o una mensualidad (renta) al formalizar. Los cambios solo afectan operaciones futuras.</p>
      <Tarjeta className="mt-5">
        <h2 className="text-lg font-semibold">Vigentes hoy</h2>
        {vigente ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-marca-50 p-4"><p className="text-sm text-suave">Asesor</p><p className="text-3xl font-bold">{vigente.porcentaje_asesor} %</p></div>
            <div className="rounded-xl bg-marca-50 p-4"><p className="text-sm text-suave">SAGI</p><p className="text-3xl font-bold">{vigente.porcentaje_credix} %</p></div>
          </div>
        ) : <p className="mt-2 text-base">Aún no hay porcentajes configurados.</p>}
      </Tarjeta>
      {puedeEditar && (
        <Tarjeta className="mt-5">
          <h2 className="text-lg font-semibold">Cambiar porcentajes</h2>
          <form className="mt-3 space-y-4" onSubmit={(e) => { e.preventDefault(); if (window.confirm('Los nuevos porcentajes aplicarán desde hoy a las operaciones que se formalicen. ¿Continuar?')) m.mutate() }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Asesor (%)" type="number" inputMode="decimal" min="0" max="25" step="0.01" required value={asesor} onChange={(e) => { setAsesor(e.target.value); m.reset() }} ayuda="Máximo 25 %." />
              <Campo etiqueta="SAGI (%)" type="number" inputMode="decimal" min="0" max="25" step="0.01" required value={credix} onChange={(e) => { setCredix(e.target.value); m.reset() }} ayuda="Máximo 25 %." />
            </div>
            <Boton type="submit" cargando={m.isPending} disabled={asesor === '' || credix === ''}>Guardar nuevos porcentajes</Boton>
            {m.isError && <Alerta>{(m.error as Error).message}</Alerta>}
          </form>
        </Tarjeta>
      )}
      <h2 className="mt-8 text-xl font-bold">Historial</h2>
      <ul className="mt-3 space-y-2">
        {historial.map((c) => (
          <li key={c.id} className="rounded-xl border border-borde bg-white p-4 text-base">
            Desde el {fecha(c.vigente_desde)}: asesor <strong>{c.porcentaje_asesor} %</strong> · SAGI <strong>{c.porcentaje_credix} %</strong>
          </li>
        ))}
      </ul>
    </>
  )
}
