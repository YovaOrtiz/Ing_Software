export type Estatus = 'REGISTRADA' | 'ASIGNADA' | 'VALORADA' | 'EN_PAUSA' | 'PUBLICADA' | 'EN_NEGOCIACION' | 'VENDIDA' | 'RENTADA' | 'CANCELADA' | 'RECHAZADA'
export type TipoOperacion = 'VENTA' | 'RENTA'
export type TipoInmueble = 'CASA' | 'DEPARTAMENTO' | 'TERRENO' | 'LOCAL' | 'OFICINA' | 'BODEGA'

export interface Cambio { id: number; fecha: string; estatus_anterior: string | null; estatus_nuevo: string; motivo: string }

export interface MiPropiedad {
  id: number; direccion: string; colonia: string | null; ciudad: string
  tipo_inmueble: TipoInmueble; tipo_operacion: TipoOperacion; con_administracion: boolean
  precio: string | null; monto_renta: string | null; estatus: Estatus; fecha_registro: string
  asesor: { nombre: string; telefono: string } | null; historial: Cambio[]
  fotos: { id: number; descripcion: string | null }[]; puedeEditarFotos: boolean
  /** Sin plaza = la ciudad no tiene oficina de SAGI. `infoPlazas` solo viene si fue rechazada. */
  plaza_id: number | null; infoPlazas: string | null
}

export interface SolicitudSinPlaza {
  id: number; direccion: string; colonia: string | null; ciudad: string
  tipo_inmueble: TipoInmueble; tipo_operacion: TipoOperacion; con_administracion: boolean
  fecha_registro: string; horas: number; dueno: Contacto; mensaje: string
}
export interface PanelSinPlaza {
  cobertura: string; solicitudes: SolicitudSinPlaza[]
}

export interface AsesorPlaza { id: number; nombre: string; carga_actual: number; carga_maxima: number; saturado: boolean }
export interface PropiedadPlaza {
  id: number; direccion: string; colonia: string | null; ciudad: string; tipo_inmueble: TipoInmueble; tipo_operacion: TipoOperacion
  estatus: Estatus; fecha_registro: string; dueno: string; asesor: { id: number; nombre: string } | null
  horas?: number; semaforo?: 'VERDE' | 'AMARILLO' | 'ROJO'; actualizada: string
}
export interface Contacto { nombre: string; telefono: string; correo: string }
export interface DetallePropiedadGerente {
  id: number; plaza: string | null; direccion: string; colonia: string | null; ciudad: string
  tipo_inmueble: TipoInmueble; tipo_operacion: TipoOperacion; con_administracion: boolean; estatus: Estatus
  precio: number | null; monto_renta: number | null; descripcion: string | null; condiciones: string | null
  fecha_registro: string; fecha_publicacion: string | null
  dueno: Contacto; asesor: (Contacto & { id: number }) | null
  fotos: { id: number; descripcion: string | null }[]
  documentos: { id: number; tipo: string; nombre: string; estatus: EstatusDocumento; versiones: number; observaciones: string | null; rechazoAnterior: string | null }[]
  historial: (Cambio & { motivo_interno: string | null })[]; puedeReasignar: boolean
}
export interface DetalleAsesorGerente {
  asesor: AsesorPlaza & { telefono: string; correo: string }
  casos: { id: number; direccion: string; colonia: string | null; ciudad: string; tipo_inmueble: TipoInmueble; tipo_operacion: TipoOperacion
    estatus: Estatus; fecha_registro: string; actualizada: string; dueno: { nombre: string; telefono: string }; activo: boolean }[]
}
export interface PanelGerente { plazas: string[]; solicitudes: PropiedadPlaza[]; propiedades: PropiedadPlaza[]; asesores: AsesorPlaza[] }

export interface CasoAsesor extends Omit<PropiedadPlaza, 'dueno' | 'asesor'> {
  dueno: { nombre: string; telefono: string; correo: string }
}

/** `enlace` es la pantalla a la que lleva el aviso; los avisos antiguos no lo tienen. */
export interface Notificacion { id: number; asunto: string; mensaje: string | null; fecha: string; leida: boolean; enlace: string | null }

// ---- Fase 2: agenda, valoración y revisión legal ----
export type EstatusVisita = 'PROGRAMADA' | 'CONFIRMADA' | 'REPROGRAMADA' | 'REALIZADA' | 'CANCELADA'
export type EstatusDocumento = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO'

export interface AsesorAgenda { id: number; nombre: string; plaza: { nombre: string } }
/** A quién se llama para confirmar: al dueño en una valoración, al cliente en su visita. */
export interface ContactoVisita { nombre: string; telefono: string; rol: 'dueno' | 'cliente' }
export interface VisitaDia {
  id: number; hora: string; estatus: EstatusVisita; motivo: 'VALORACION' | 'VISITA_CLIENTE'
  propiedad: { id: number; direccion: string; colonia: string | null; ciudad: string }
  dueno: { nombre: string; telefono: string }; contacto: ContactoVisita
}
/** Visita del calendario (de un rango de fechas): trae su día y el asesor, para ver a todos a la vez. */
export interface VisitaRango extends VisitaDia { fecha: string; asesor: { id: number; nombre: string } }
export interface ClientePorAgendar {
  id: number; fecha: string; mensaje: string | null; estatus: 'NUEVA' | 'ATENDIDA'
  cliente: { nombre: string; telefono: string }
  asesor: { id: number; nombre: string }
  propiedad: { id: number; direccion: string; colonia: string | null; ciudad: string; tipo_inmueble: TipoInmueble; tipo_operacion: TipoOperacion; precio: number | null; monto_renta: number | null }
}
export interface PorAgendar {
  id: number; direccion: string; colonia: string | null; ciudad: string
  tipo_inmueble: TipoInmueble; tipo_operacion: TipoOperacion; cliente: { nombre: string }
  asesor: { id: number; nombre: string } | null
}
export interface VisitaAsesor {
  id: number; fecha: string; hora: string; estatus: EstatusVisita; motivo: 'VALORACION' | 'VISITA_CLIENTE'
  propiedad: { id: number; direccion: string; ciudad: string }; dueno: { nombre: string; telefono: string }; contacto: ContactoVisita
}

export interface DocumentoFicha { id: number; tipo: string; nombre: string; estatus: EstatusDocumento; observaciones: string | null }
export interface FichaValoracion {
  id: number; direccion: string; colonia: string | null; ciudad: string
  tipo_inmueble: TipoInmueble; tipo_operacion: TipoOperacion; estatus: Estatus
  precio: number | null; monto_renta: number | null; descripcion: string | null; condiciones: string | null
  dueno: string; motivoPausa: string | null
  fotos: { id: number; descripcion: string | null }[]
  documentos: DocumentoFicha[]
  evaluacion: { enRegla: boolean; faltantes: string[]; pendientes: string[]; rechazados: string[] }
  bloqueos: string[]
}
export interface CasoValoracion { id: number; direccion: string; colonia: string | null; ciudad: string; tipo_operacion: TipoOperacion; estatus: Estatus }
export interface EdicionHistorial { id: number; fecha: string; campo: string; valor_anterior: string | null; valor_nuevo: string | null }

export interface DocumentoLegal {
  id: number; tipo: string; nombre: string; origen: 'PROPIEDAD' | 'EXPEDIENTE'
  propiedad: { id: number; direccion: string; colonia: string | null; ciudad: string; tipo_operacion: TipoOperacion; estatus: Estatus; asesor: { nombre: string } | null }
}

// ---- Fase 3: catálogo, alertas y solicitudes de contacto ----
export interface TarjetaCatalogo {
  id: number; tipo_operacion: TipoOperacion; tipo_inmueble: TipoInmueble; colonia: string | null; ciudad: string
  precio: number | null; monto_renta: number | null; con_administracion: boolean; fotoId: number | null
}
export interface Sugerencia { quitar: 'operacion' | 'ciudad' | 'tipo' | 'precio' | 'administracion'; texto: string; cantidad: number }
export interface ResultadoCatalogo { total: number; pagina: number; paginas: number; items: TarjetaCatalogo[]; sugerencias: Sugerencia[] }

export type EstadoSolicitud = 'ASESOR_ASIGNADO' | 'ATENDIDA' | 'CERRADA'
/** La visita que la Secretaria agendó a un cliente que pidió contacto. */
export interface VisitaInfo { fecha: string; hora: string; estatus: EstatusVisita }
export interface FichaCatalogo {
  id: number; tipo_operacion: TipoOperacion; tipo_inmueble: TipoInmueble; colonia: string | null; ciudad: string
  precio: number | null; monto_renta: number | null; con_administracion: boolean
  descripcion: string | null; condiciones: string | null; asesor: string | null
  fotos: { id: number; descripcion: string | null }[]
  esMia: boolean; solicitud: { estado: EstadoSolicitud; fecha: string } | null
  oferta: { id: number; estatus: EstatusOferta; monto: number; monto_contraoferta: number | null } | null
  documentosOferta: { requeridos: string[]; permitidos: string[] }
}
export interface BusquedaGuardada {
  id: number; tipo_operacion: TipoOperacion | null; ciudad: string | null; tipo_inmueble: TipoInmueble | null
  precio_min: string | null; precio_max: string | null; con_administracion: boolean | null; alerta_activa: boolean
}
export interface MiSolicitud {
  id: number; fecha: string; estado: EstadoSolicitud
  propiedad: { id: number; colonia: string | null; ciudad: string; tipo_inmueble: TipoInmueble; tipo_operacion: TipoOperacion; estatus: Estatus }
  asesor: { nombre: string; telefono: string } | null
  visita: VisitaInfo | null
}
/** El Gerente supervisa: ve todas las solicitudes de su plaza y puede reasignar si `puedeReasignar`. */
export interface SolicitudGerente {
  id: number; fecha: string; mensaje: string | null; horas: number
  estatus: 'NUEVA' | 'ATENDIDA' | 'CERRADA'; estado: EstadoSolicitud
  /** Solo mientras el cliente espera su visita (NUEVA y sin visita). */
  semaforo: 'VERDE' | 'AMARILLO' | 'ROJO' | null
  cliente: { nombre: string; telefono: string }; asesor: { id: number; nombre: string }
  propiedad: { id: number; direccion: string; colonia: string | null; ciudad: string; tipo_operacion: TipoOperacion }
  visita: VisitaInfo | null; tieneOferta: boolean; puedeReasignar: boolean; noReasignable: string | null
}
export interface PanelSolicitudes { solicitudes: SolicitudGerente[]; asesores: AsesorPlaza[] }
export interface Interesado {
  id: number; fecha: string; mensaje: string | null; estatus: 'NUEVA' | 'ATENDIDA'
  cliente: { nombre: string; telefono: string; correo: string }
  propiedad: { id: number; direccion: string; colonia: string | null; ciudad: string; tipo_operacion: TipoOperacion }
  visita: VisitaInfo | null
}

// ---- Fase 4: ofertas, negociación y formalización ----
export type EstatusOferta = 'PENDIENTE' | 'ACEPTADA' | 'RECHAZADA' | 'CONTRAOFERTA' | 'DESISTIDA'
export type EstatusOperacion = 'EN_PROCESO' | 'FORMALIZADA' | 'CANCELADA' | 'POSPUESTA'

export interface MiOferta {
  id: number; fecha: string; tipo: TipoOperacion; estatus: EstatusOferta; monto: number; monto_contraoferta: number | null
  propiedad: { id: number; colonia: string | null; ciudad: string; tipo_inmueble: TipoInmueble; tipo_operacion: TipoOperacion; estatus: Estatus }
  operacion: EstatusOperacion | null
  acciones: ('ACEPTAR' | 'MEJORAR' | 'DESISTIR')[]
}

export interface OfertaAsesor {
  id: number; fecha: string; estatus: EstatusOferta; monto: number; monto_contraoferta: number | null
  cliente: { nombre: string; telefono: string; correo: string }
  documentos: { id: number; tipo: string; nombre: string }[]
  operacion: { id: number; estatus: EstatusOperacion } | null
  decisiones: ('ACEPTAR' | 'RECHAZAR' | 'CONTRAOFERTA')[]
}
export interface GrupoOfertas {
  propiedad: { id: number; direccion: string; colonia: string | null; ciudad: string; tipo_operacion: TipoOperacion; estatus: Estatus; precio: number | null; monto_renta: number | null }
  ofertas: OfertaAsesor[]
}
export interface Notario { id: number; nombre: string; tipo: 'CREDIX' | 'APORTADO'; telefono: string | null }

export interface FichaOperacion {
  id: number; tipo: 'VENTA' | 'ARRENDAMIENTO'; estatus: EstatusOperacion; fecha_firma: string | null
  motivo_posposicion: string | null; motivo_cancelacion: string | null
  notario: Notario; monto: number | null
  propiedad: { id: number; direccion: string; colonia: string | null; ciudad: string; estatus: Estatus }
  dueno: { nombre: string; telefono: string }; cliente: { nombre: string; telefono: string }
  arrendamiento: { fecha_inicio: string; plazo_meses: number; deposito: number | null; con_administracion: boolean } | null
  documentos: DocumentoFicha[]
  evaluacion: { enRegla: boolean; faltantes: string[]; pendientes: string[]; rechazados: string[] }
  bloqueos: string[]
  creditos: CreditoOp[]; pago_contado: boolean; pagos: PagoRenta[]
  comisiones: { beneficiario: 'ASESOR' | 'CREDIX'; porcentaje: number; monto: number }[]
}

export interface ConfigComision { id: number; porcentaje_asesor: number; porcentaje_credix: number; vigente_desde: string }
export interface PanelComisiones { vigente: ConfigComision | null; historial: ConfigComision[] }

// ---- Fase 5: crédito hipotecario y rentas con administración ----
export type EstatusCredito = 'ENVIADA' | 'EN_EVALUACION' | 'APROBADA' | 'RECHAZADA'
export interface CreditoOp { id: number; institucion: string; monto: number | null; estatus: EstatusCredito; folio: string | null; requiere_coacreditado: boolean; fecha_envio: string }
export interface Institucion { id: number; nombre: string; tipo: 'PROPIA' | 'EXTERNA' }

export type EstatusPago = 'PENDIENTE' | 'PAGADO' | 'ATRASADO'
export interface PagoRenta { id: number; periodo: string; fecha_limite: string; monto: number; fecha_pago: string | null; estatus: EstatusPago }
export interface ContratoAdmin {
  id: number; propiedad: { id: number; direccion: string; colonia: string | null; ciudad: string }
  inquilino: { nombre: string; telefono: string }; asesor: string
  monto_renta: number; plazo_meses: number; fecha_inicio: string
  pagados: number; atrasados: number; adeudo: number; proximo: PagoRenta | null
}
export interface ContratoDetalle extends ContratoAdmin { pagos: PagoRenta[] }
export interface PanelContratos { resumen: { contratos: number; pagosAtrasados: number; adeudo: number }; contratos: ContratoAdmin[] }

// ---- Fase 6: reportes ----
export interface ResumenReportes {
  generado: string
  propiedadesPorEstatus: Record<string, number>
  plazas: { plaza: string; propiedades: number; publicadas: number; enNegociacion: number; cerradas: number; asesores: number; cargaActual: number; cargaMaxima: number }[]
  ofertas: Record<string, number>
  operaciones: { ventas: number; rentas: number; enProceso: number; pospuestas: number; canceladas: number }
  comisiones: { credix: number; asesores: number }
  porMes: { mes: string; operaciones: number; credix: number; asesores: number }[]
  rentas: { pagosAtrasados: number; adeudo: number }
  alertas: { sinOfertas: number; sinAsignar: number; solicitudesSinVisita: number }
}
