import { randomBytes } from 'crypto';
import {
  COACREDITADO_DESDE_EXTERNA,
  TOPE_CREDITO_CREDIXSOFOM,
  TOPE_CREDITO_EXTERNA,
  type EstatusCredito,
} from '../reglas';
import type {
  AdaptadorFinanciera,
  RespuestaEnvio,
  SolicitudFinanciera,
} from './financiera';

/** Avanza ENVIADA → EN_EVALUACION → resolución; los estados finales no cambian. */
function avanzar(
  actual: EstatusCredito,
  resolucion: EstatusCredito,
): EstatusCredito {
  if (actual === 'ENVIADA') return 'EN_EVALUACION';
  if (actual === 'EN_EVALUACION') return resolucion;
  return actual;
}

const folio = (prefijo: string) =>
  `${prefijo}-${new Date().getFullYear()}-${randomBytes(3).toString('hex').toUpperCase()}`;

/**
 * Simulación de CredixSofom mientras no exista una API real (decisión 6 de PROYECTO.md).
 * Regla: aprueba hasta el tope y rechaza por encima, para poder recorrer ambos caminos.
 */
export class SimuladorCredixSofom implements AdaptadorFinanciera {
  readonly nombre = 'CredixSofom (simulada)';

  enviarSolicitud(s: SolicitudFinanciera): Promise<RespuestaEnvio> {
    void s;
    return Promise.resolve({
      folio: folio('SOF'),
      estatus: 'ENVIADA',
      requiereCoacreditado: false,
    });
  }

  consultarEstatus(c: {
    folio: string;
    estatusActual: EstatusCredito;
    monto: number;
  }) {
    const resolucion =
      c.monto > TOPE_CREDITO_CREDIXSOFOM ? 'RECHAZADA' : 'APROBADA';
    return Promise.resolve({ estatus: avanzar(c.estatusActual, resolucion) });
  }
}

/** Institución externa simulada: más estricta y puede pedir coacreditado. Misma interfaz que la propia. */
export class SimuladorBancoExterno implements AdaptadorFinanciera {
  readonly nombre = 'Institución externa (simulada)';

  enviarSolicitud(s: SolicitudFinanciera): Promise<RespuestaEnvio> {
    return Promise.resolve({
      folio: folio('EXT'),
      estatus: 'ENVIADA',
      requiereCoacreditado: s.monto > COACREDITADO_DESDE_EXTERNA,
    });
  }

  consultarEstatus(c: {
    folio: string;
    estatusActual: EstatusCredito;
    monto: number;
  }) {
    const resolucion =
      c.monto > TOPE_CREDITO_EXTERNA ? 'RECHAZADA' : 'APROBADA';
    return Promise.resolve({ estatus: avanzar(c.estatusActual, resolucion) });
  }
}
