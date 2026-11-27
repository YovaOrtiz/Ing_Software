import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CircleCheck, Phone } from 'lucide-react'
import { api } from '../api'
import { Cobros } from '../componentes/Cobros'
import { Alerta, Boton, Cargando, Insignia, Tarjeta, Vacio } from '../componentes/ui'
import { dinero, fechaCorta, periodoTexto } from '../estatus'
import type { ContratoAdmin, ContratoDetalle, PanelContratos } from '../tipos'

function Detalle({ id }: { id: number }) {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['contrato', id], queryFn: () => api<ContratoDetalle>(`/admin/contratos/${id}`) })
  const pagar = useMutation({
    mutationFn: (pagoId: number) => api(`/admin/pagos/${pagoId}/pagar`, { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['contrato', id] }); qc.invalidateQueries({ queryKey: ['contratos'] }) },
  })
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar el contrato.'}</Alerta>
  const sinPagar = q.data.pagos.filter((p) => p.estatus !== 'PAGADO')
  return (
    <div className="mt-4 border-t border-borde pt-4">
      <Cobros pagos={q.data.pagos} />
      {sinPagar.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-base font-medium">Registrar un pago recibido</p>
          <ul className="flex flex-wrap gap-2">
            {sinPagar.slice(0, 6).map((p) => (
              <li key={p.id}>
                <Boton variante="secundario" cargando={pagar.isPending && pagar.variables === p.id}
                  onClick={() => { if (window.confirm(`¿Registrar como pagada la renta de ${periodoTexto(p.periodo)} (${dinero(p.monto)})?`)) pagar.mutate(p.id) }}>
                  <span className="capitalize">{periodoTexto(p.periodo)}</span> · {dinero(p.monto)}
                </Boton>
              </li>
            ))}
          </ul>
          {pagar.isError && <div className="mt-3"><Alerta>{(pagar.error as Error).message}</Alerta></div>}
        </div>
      )}
    </div>
  )
}

function Fila({ c }: { c: ContratoAdmin }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Tarjeta>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{c.propiedad.direccion}</h2>
          <p className="text-base text-suave">{[c.propiedad.colonia, c.propiedad.ciudad].filter(Boolean).join(', ')} · {dinero(c.monto_renta)} al mes · {c.plazo_meses} meses desde {fechaCorta(c.fecha_inicio)}</p>
          <a href={`tel:${c.inquilino.telefono}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-marca-700 underline"><Phone className="size-4" aria-hidden />{c.inquilino.nombre} · {c.inquilino.telefono}</a>
          <p className="text-sm text-suave">Asesor: {c.asesor}</p>
        </div>
        {c.atrasados > 0
          ? <Insignia tono="error"><CircleAlert className="size-4" aria-hidden />{c.atrasados} {c.atrasados === 1 ? 'pago atrasado' : 'pagos atrasados'} · {dinero(c.adeudo)}</Insignia>
          : <Insignia tono="exito"><CircleCheck className="size-4" aria-hidden />Al corriente</Insignia>}
      </div>
      <p className="mt-2 text-base">Pagados: <strong>{c.pagados} de {c.plazo_meses}</strong>{c.proximo && <> · Próximo: <span className="capitalize">{periodoTexto(c.proximo.periodo)}</span> ({fechaCorta(c.proximo.fecha_limite)})</>}</p>
      <div className="mt-3"><Boton variante="secundario" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>{abierto ? 'Ocultar cobros' : 'Ver cobros'}</Boton></div>
      {abierto && <Detalle id={c.id} />}
    </Tarjeta>
  )
}

/** IU-13: contratos de renta con administración de SAGI, sus cobros y atrasos. */
export function Contratos() {
  const q = useQuery({ queryKey: ['contratos'], queryFn: () => api<PanelContratos>('/admin/contratos'), refetchInterval: 60_000 })
  if (q.isLoading) return <Cargando />
  if (q.isError || !q.data) return <Alerta>{(q.error as Error)?.message ?? 'No pudimos cargar los contratos.'}</Alerta>
  const { resumen, contratos } = q.data
  return (
    <>
      <h1 className="text-2xl font-bold">Rentas con administración</h1>
      <p className="mt-1 text-base text-suave">Contratos que SAGI administra. Los más atrasados aparecen primero.</p>
      <dl className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-borde bg-white p-4"><dt className="text-sm text-suave">Contratos activos</dt><dd className="text-3xl font-bold">{resumen.contratos}</dd></div>
        <div className="rounded-2xl border border-borde bg-white p-4"><dt className="text-sm text-suave">Pagos atrasados</dt><dd className={`text-3xl font-bold ${resumen.pagosAtrasados ? 'text-error' : ''}`}>{resumen.pagosAtrasados}</dd></div>
        <div className="rounded-2xl border border-borde bg-white p-4"><dt className="text-sm text-suave">Adeudo total</dt><dd className={`text-3xl font-bold ${resumen.adeudo ? 'text-error' : ''}`}>{dinero(resumen.adeudo)}</dd></div>
      </dl>
      <div className="mt-5 space-y-4">
        {contratos.length === 0 && <Vacio titulo="Sin contratos con administración" texto="Cuando se formalice una renta administrada por SAGI, aparecerá aquí con su calendario de cobros." />}
        {contratos.map((c) => <Fila key={c.id} c={c} />)}
      </div>
    </>
  )
}
