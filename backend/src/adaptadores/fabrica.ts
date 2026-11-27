import { Injectable } from '@nestjs/common';
import type { AdaptadorFinanciera } from './financiera';
import { SimuladorBancoExterno, SimuladorCredixSofom } from './simulados';

/** Elige el adaptador según el tipo de institución. Cuando haya API real, solo cambia esta clase. */
@Injectable()
export class FabricaFinanciera {
  private propia = new SimuladorCredixSofom();
  private externa = new SimuladorBancoExterno();

  para(tipo: 'PROPIA' | 'EXTERNA'): AdaptadorFinanciera {
    return tipo === 'PROPIA' ? this.propia : this.externa;
  }
}
