import type { EstatusCredito } from '../reglas';

/**
 * Contrato único para hablar con una financiera (RNF-08). El resto del sistema solo conoce esta interfaz:
 * CredixSofom o una institución externa se intercambian sin tocar el dominio (patrón Indirección).
 */
export interface SolicitudFinanciera {
  monto: number;
  referencia: string; // dato de la propiedad/operación para que la financiera identifique el caso
  cliente: { nombre: string; correo: string; telefono: string };
}

export interface RespuestaEnvio {
  folio: string;
  estatus: EstatusCredito;
  requiereCoacreditado: boolean;
}

export interface AdaptadorFinanciera {
  readonly nombre: string;
  enviarSolicitud(s: SolicitudFinanciera): Promise<RespuestaEnvio>;
  /** Pregunta cómo va la solicitud. Recibe lo último que sabemos por si la financiera lo necesita. */
  consultarEstatus(c: {
    folio: string;
    estatusActual: EstatusCredito;
    monto: number;
  }): Promise<{ estatus: EstatusCredito }>;
}
