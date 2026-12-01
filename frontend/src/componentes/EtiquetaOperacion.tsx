import { KeyRound, ShoppingBag } from 'lucide-react'
import { Insignia } from './ui'
import type { TipoOperacion } from '../tipos'

/** Si el cliente quiere comprar o rentar (según la propiedad). Color, ícono y texto, nunca solo color. */
export function EtiquetaOperacion({ tipo }: { tipo: TipoOperacion }) {
  return tipo === 'RENTA'
    ? <Insignia tono="exito"><KeyRound className="size-4" aria-hidden />Renta</Insignia>
    : <Insignia tono="marca"><ShoppingBag className="size-4" aria-hidden />Compra</Insignia>
}
