import { Insignia } from './ui'
import { TEXTO_PAGO, dinero, fechaCorta, periodoTexto } from '../estatus'
import type { PagoRenta } from '../tipos'

export const tonoPago = (e: PagoRenta['estatus']) => (e === 'PAGADO' ? 'exito' : e === 'ATRASADO' ? 'error' : 'neutro')

/** Calendario de cobros mensuales de una renta con administración (solo lectura; el registro lo hace Admin. de Propiedades). */
export function Cobros({ pagos }: { pagos: PagoRenta[] }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Calendario de cobros (se desplaza horizontalmente)">
      <table className="w-full min-w-[30rem] text-left text-base">
        <caption className="sr-only">Calendario de cobros de la renta</caption>
        <thead><tr className="border-b border-borde text-sm text-suave">
          <th scope="col" className="py-2 pr-3 font-medium">Mes</th><th scope="col" className="py-2 pr-3 font-medium">Vence</th>
          <th scope="col" className="py-2 pr-3 font-medium">Monto</th><th scope="col" className="py-2 font-medium">Estatus</th>
        </tr></thead>
        <tbody>
          {pagos.map((p) => (
            <tr key={p.id} className="border-b border-borde/60">
              <th scope="row" className="py-2 pr-3 font-semibold capitalize">{periodoTexto(p.periodo)}</th>
              <td className="py-2 pr-3">{fechaCorta(p.fecha_limite)}</td>
              <td className="py-2 pr-3">{dinero(p.monto)}</td>
              <td className="py-2"><Insignia tono={tonoPago(p.estatus)}>{TEXTO_PAGO[p.estatus]}{p.estatus === 'PAGADO' && p.fecha_pago ? ` · ${fechaCorta(p.fecha_pago)}` : ''}</Insignia></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
