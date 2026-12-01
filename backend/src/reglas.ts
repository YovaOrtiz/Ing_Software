/** Reglas de negocio puras (sin base de datos): fáciles de probar. */

export type Semaforo = 'VERDE' | 'AMARILLO' | 'ROJO';

/** IU-06: verde < 12 h, amarillo < 24 h, rojo ≥ 24 h (ext. 3b de CU-01/02). */
export function semaforo(horas: number): Semaforo {
  if (horas >= 24) return 'ROJO';
  if (horas >= 12) return 'AMARILLO';
  return 'VERDE';
}

export const HORAS_ESCALAMIENTO = 24;

/** Fotografías por propiedad y estatus en que el dueño aún puede subirlas o quitarlas.
 *  Ya publicada, solo el asesor cambia las fotos (lo que ve el catálogo lo cuida el asesor). */
export const MAX_FOTOS = 20;

/** Por qué el Gerente cambia de asesor una propiedad. Es información interna: no la ve el dueño. */
export const MOTIVOS_REASIGNACION: Record<string, string> = {
  VACACIONES: 'Vacaciones',
  INCAPACIDAD: 'Incapacidad',
  PERMISO: 'Permiso o ausencia',
  CARGA_TRABAJO: 'Exceso de carga de trabajo',
  BAJA: 'Baja o salida del asesor',
  OTRO: 'Otro motivo',
};

/** Texto del motivo, o el mensaje de error si falta o no sirve. «Otro motivo» exige explicarlo. */
export function textoMotivoReasignacion(
  codigo: string | undefined,
  detalle: string | undefined,
): { ok: true; texto: string } | { ok: false; error: string } {
  if (!codigo)
    return {
      ok: false,
      error: 'Indica por qué cambias de asesor esta propiedad.',
    };
  const base = MOTIVOS_REASIGNACION[codigo];
  if (!base) return { ok: false, error: 'Elige un motivo de la lista.' };
  const extra = detalle?.trim() ?? '';
  if (codigo === 'OTRO' && extra.length < 3)
    return { ok: false, error: 'Explica brevemente el motivo del cambio.' };
  return { ok: true, texto: extra ? `${base}: ${extra}` : base };
}
export const ESTATUS_FOTOS_DUENO = [
  'REGISTRADA',
  'ASIGNADA',
  'VALORADA',
  'EN_PAUSA',
];
export const HORAS_RECORDATORIO_BORRADOR = 24;

export function horasDesde(fecha: Date, ahora = new Date()): number {
  return Math.max(0, (ahora.getTime() - fecha.getTime()) / 36e5);
}

/** RF-06 / ext. 3a: un asesor saturado solo recibe un caso si el Gerente lo fuerza. */
export function puedeRecibirCaso(
  cargaActual: number,
  cargaMaxima: number,
  forzar: boolean,
): boolean {
  return cargaActual < cargaMaxima || forzar;
}

/** Estatus que permiten asignar o reasignar asesor. */
export const ESTATUS_ASIGNABLES = [
  'REGISTRADA',
  'ASIGNADA',
  'VALORADA',
  'EN_PAUSA',
] as const;

/** Un caso nuevo (REGISTRADA) pasa a ASIGNADA; una reasignación conserva el estatus. */
export function estatusTrasAsignar<T extends string>(
  actual: T,
): T | 'ASIGNADA' {
  return actual === 'REGISTRADA' ? 'ASIGNADA' : actual;
}

// ---------------------------------------------------------------
// Fase 2: documentación, publicación y agenda
// ---------------------------------------------------------------

/** ERS CU-01/02 paso 7: escrituras, predial al corriente y sin gravámenes. */
export const DOCUMENTOS_REQUERIDOS = [
  'ESCRITURA',
  'PREDIAL',
  'CERTIFICADO_GRAVAMEN',
] as const;

export const NOMBRE_DOCUMENTO: Record<string, string> = {
  ESCRITURA: 'Escritura',
  PREDIAL: 'Predial al corriente',
  CERTIFICADO_GRAVAMEN: 'Certificado de libertad de gravamen',
  IDENTIFICACION: 'Identificación',
  COMPROBANTE_INGRESOS: 'Comprobante de ingresos',
  REFERENCIA: 'Referencia',
  AVAL: 'Aval',
  CONTRATO: 'Contrato',
  OTRO: 'Otro documento',
};

export interface DocResumen {
  id: number;
  tipo: string;
  estatus: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
}

export interface EvaluacionDocumentos {
  enRegla: boolean;
  faltantes: string[];
  pendientes: string[];
  rechazados: string[];
}

/**
 * Propiedad.documentacionEnRegla(): por cada tipo cuenta solo el documento más reciente
 * (un documento rechazado se reemplaza subiendo uno nuevo). Debe haber uno aprobado de cada
 * tipo requerido y ningún documento vigente pendiente o rechazado.
 */
export function evaluarDocumentacion(
  docs: DocResumen[],
  requeridos: readonly string[] = DOCUMENTOS_REQUERIDOS,
): EvaluacionDocumentos {
  const ultimo = new Map<string, DocResumen>();
  for (const d of docs) {
    const prev = ultimo.get(d.tipo);
    if (!prev || d.id > prev.id) ultimo.set(d.tipo, d);
  }
  const faltantes = requeridos.filter((t) => !ultimo.has(t)).map(String);
  const vigentes = [...ultimo.values()];
  const pendientes = vigentes
    .filter((d) => d.estatus === 'PENDIENTE')
    .map((d) => d.tipo);
  const rechazados = vigentes
    .filter((d) => d.estatus === 'RECHAZADO')
    .map((d) => d.tipo);
  return {
    enRegla: !faltantes.length && !pendientes.length && !rechazados.length,
    faltantes,
    pendientes,
    rechazados,
  };
}

/** Motivos, en lenguaje claro, por los que NO se puede publicar todavía (IU-08). */
export function bloqueosPublicacion(p: {
  estatus: string;
  montoDefinido: boolean;
  docs: DocResumen[];
  /** Fotografías ya cargadas: una ficha sin fotos no se publica (RF-08, catálogo). */
  fotos: number;
}): string[] {
  const b: string[] = [];
  if (p.estatus === 'EN_PAUSA')
    b.push('La propiedad está en pausa. Resuelve el motivo para continuar.');
  else if (p.estatus === 'PUBLICADA') b.push('La propiedad ya está publicada.');
  else if (p.estatus !== 'VALORADA')
    b.push('Primero registra la valoración de la propiedad.');
  if (!p.montoDefinido) b.push('Falta el precio o la renta.');
  if (p.fotos < 1) b.push('Sube al menos una fotografía de la propiedad.');
  const ev = evaluarDocumentacion(p.docs);
  const nombre = (t: string) => NOMBRE_DOCUMENTO[t] ?? t;
  if (ev.faltantes.length)
    b.push(`Falta subir: ${ev.faltantes.map(nombre).join(', ')}.`);
  if (ev.pendientes.length)
    b.push(
      `Pendiente de revisión del Área Legal: ${ev.pendientes.map(nombre).join(', ')}.`,
    );
  if (ev.rechazados.length)
    b.push(
      `Rechazado por el Área Legal: ${ev.rechazados.map(nombre).join(', ')}. Sube uno corregido.`,
    );
  return b;
}

export const HORA_INICIO = '08:00';
export const HORA_FIN = '19:00';

/** Horario laborable en bloques de 30 minutos. */
export function horaValida(hora: string): boolean {
  if (!/^([01]\d|2[0-3]):(00|30)$/.test(hora)) return false;
  return hora >= HORA_INICIO && hora <= HORA_FIN;
}

/** Asesor.tieneTraslape(): ¿ya hay una visita vigente a esa fecha y hora? (RF-15) */
export function hayTraslape(
  visitas: { fecha: string; hora: string; estatus: string; id?: number }[],
  fecha: string,
  hora: string,
  ignorarId?: number,
): boolean {
  return visitas.some(
    (v) =>
      v.estatus !== 'CANCELADA' &&
      v.fecha === fecha &&
      v.hora === hora &&
      v.id !== ignorarId,
  );
}

/** Fecha y hora actuales de Culiacán como texto comparable ('AAAA-MM-DD', 'HH:mm'). */
export function ahoraLocal(d = new Date(), zona = 'America/Mazatlan') {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zona,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return {
    fecha: `${p.year}-${p.month}-${p.day}`,
    hora: `${p.hour}:${p.minute}`,
  };
}

export function esPasado(
  fecha: string,
  hora: string,
  ahora = ahoraLocal(),
): boolean {
  return fecha < ahora.fecha || (fecha === ahora.fecha && hora <= ahora.hora);
}

/** Firmas (magic bytes) de los archivos permitidos; no se confía en la extensión ni en el tipo declarado. */
export function tipoArchivoReal(
  b: Buffer,
): { mime: string; ext: string } | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
    return { mime: 'image/jpeg', ext: 'jpg' };
  if (
    b.length > 8 &&
    b
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return { mime: 'image/png', ext: 'png' };
  if (
    b.length > 12 &&
    b.subarray(0, 4).toString() === 'RIFF' &&
    b.subarray(8, 12).toString() === 'WEBP'
  )
    return { mime: 'image/webp', ext: 'webp' };
  if (b.length > 4 && b.subarray(0, 4).toString() === '%PDF')
    return { mime: 'application/pdf', ext: 'pdf' };
  return null;
}

// ---------------------------------------------------------------
// Fase 3: búsqueda, alertas y solicitudes de contacto
// ---------------------------------------------------------------

/** Minúsculas y sin acentos, para comparar ciudades escritas de distinta forma. */
export function normalizarTexto(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

export interface PropiedadBuscable {
  tipo_operacion: 'VENTA' | 'RENTA';
  tipo_inmueble: string;
  ciudad: string;
  precio: number | null;
  monto_renta: number | null;
  con_administracion: boolean;
}

export interface CriteriosBusqueda {
  tipo_operacion?: 'VENTA' | 'RENTA' | null;
  ciudad?: string | null;
  tipo_inmueble?: string | null;
  precio_min?: number | null;
  precio_max?: number | null;
  con_administracion?: boolean | null;
}

/** Monto que se compara con el presupuesto: precio si se vende, renta si se renta. */
export function montoDe(p: PropiedadBuscable): number | null {
  return p.tipo_operacion === 'VENTA' ? p.precio : p.monto_renta;
}

/** RF-13: ¿esta propiedad recién publicada cumple una búsqueda guardada? Un criterio vacío no restringe. */
export function coincideBusqueda(
  p: PropiedadBuscable,
  b: CriteriosBusqueda,
): boolean {
  if (b.tipo_operacion && b.tipo_operacion !== p.tipo_operacion) return false;
  if (b.tipo_inmueble && b.tipo_inmueble !== p.tipo_inmueble) return false;
  if (b.ciudad && normalizarTexto(b.ciudad) !== normalizarTexto(p.ciudad))
    return false;
  if (
    b.con_administracion != null &&
    b.con_administracion !== p.con_administracion
  )
    return false;
  if (b.precio_min != null || b.precio_max != null) {
    const m = montoDe(p);
    if (m == null) return false;
    if (b.precio_min != null && m < b.precio_min) return false;
    if (b.precio_max != null && m > b.precio_max) return false;
  }
  return true;
}

export const TAM_PAGINA_CATALOGO = 12;

/**
 * Estado que ve el Cliente de su solicitud. Desde el primer momento ya tiene asesor: la solicitud va directo al
 * asesor de la propiedad y el Gerente solo supervisa (ya no hay un estado «en revisión»).
 */
export function estadoSolicitud(s: {
  estatus: 'NUEVA' | 'ATENDIDA' | 'CERRADA';
}): 'ASESOR_ASIGNADO' | 'ATENDIDA' | 'CERRADA' {
  return s.estatus === 'NUEVA' ? 'ASESOR_ASIGNADO' : s.estatus;
}

/**
 * Escalamiento a las 24 h: un cliente que pidió contacto y sigue en NUEVA, sin visita agendada, lleva HORAS_ESCALAMIENTO
 * horas esperando. Se avisa una sola vez al Gerente de la plaza (`escaladaEn` ya trae la fecha si ya se avisó).
 */
export function necesitaEscalarSolicitud(
  s: {
    estatus: string;
    fecha: Date;
    escaladaEn: Date | null;
    conVisita: boolean;
  },
  ahora = new Date(),
): boolean {
  if (s.estatus !== 'NUEVA' || s.conVisita || s.escaladaEn) return false;
  return horasDesde(s.fecha, ahora) >= HORAS_ESCALAMIENTO;
}

// ---------------------------------------------------------------
// Fase 4: ofertas, negociación y formalización
// ---------------------------------------------------------------

export const TIPOS_DOC_OFERTA = [
  'IDENTIFICACION',
  'COMPROBANTE_INGRESOS',
  'REFERENCIA',
  'AVAL',
  'OTRO',
] as const;

/** RNF-03: una solicitud de renta no se envía sin estos documentos; en compra son opcionales. */
export const DOCS_OFERTA_REQUERIDOS: Record<'VENTA' | 'RENTA', string[]> = {
  VENTA: [],
  RENTA: ['IDENTIFICACION', 'COMPROBANTE_INGRESOS', 'REFERENCIA'],
};

export function documentosFaltantesOferta(
  tipo: 'VENTA' | 'RENTA',
  subidos: readonly string[],
): string[] {
  return DOCS_OFERTA_REQUERIDOS[tipo].filter((t) => !subidos.includes(t));
}

/** Documentos del expediente de la operación que el Área Legal debe aprobar antes de formalizar. */
export const TIPOS_DOC_EXPEDIENTE = [
  'CONTRATO',
  'IDENTIFICACION',
  'OTRO',
] as const;
export const DOCS_EXPEDIENTE_REQUERIDOS = ['CONTRATO', 'IDENTIFICACION'];

export const ESTATUS_OFERTA_ACTIVA = [
  'PENDIENTE',
  'CONTRAOFERTA',
  'ACEPTADA',
] as const;

/** RF-17: mayor monto primero; a igual monto, la que llegó antes. */
export function ordenarOfertas<T extends { monto: number; fecha: Date }>(
  ofertas: T[],
): T[] {
  return [...ofertas].sort(
    (a, b) => b.monto - a.monto || a.fecha.getTime() - b.fecha.getTime(),
  );
}

export type DecisionDueno = 'ACEPTAR' | 'RECHAZAR' | 'CONTRAOFERTA';
export type RespuestaCliente = 'ACEPTAR' | 'MEJORAR' | 'DESISTIR';

/** Qué puede decidir el Asesor (por el Dueño) según el estatus de la oferta. */
export function decisionesPosibles(estatus: string): DecisionDueno[] {
  if (estatus === 'PENDIENTE') return ['ACEPTAR', 'RECHAZAR', 'CONTRAOFERTA'];
  if (estatus === 'CONTRAOFERTA') return ['RECHAZAR'];
  return [];
}

/** Qué puede hacer el Cliente: con contraoferta puede aceptarla, mejorar su oferta o desistir. */
export function respuestasPosibles(estatus: string): RespuestaCliente[] {
  if (estatus === 'CONTRAOFERTA') return ['ACEPTAR', 'MEJORAR', 'DESISTIR'];
  if (estatus === 'PENDIENTE' || estatus === 'ACEPTADA') return ['DESISTIR'];
  return [];
}

/** Ext. 10a: el Dueño no responde → se recuerda al Asesor cada tanto (aquí, 48 h). */
export const HORAS_RECORDATORIO_OFERTA = 48;

export function necesitaRecordatorioOferta(
  o: { estatus: string; fecha: Date; ultimoRecordatorio: Date | null },
  ahora = new Date(),
): boolean {
  if (o.estatus !== 'PENDIENTE') return false;
  return (
    horasDesde(o.ultimoRecordatorio ?? o.fecha, ahora) >=
    HORAS_RECORDATORIO_OFERTA
  );
}

/** RF-20: comisión del Asesor y porcentaje de SAGI sobre la base de la operación, redondeadas a centavos. */
export function calcularComisiones(
  base: number,
  pctAsesor: number,
  pctCredix: number,
): { asesor: number; credix: number } {
  const monto = (pct: number) => Math.round(base * pct) / 100;
  return { asesor: monto(pctAsesor), credix: monto(pctCredix) };
}

/** Motivos, en lenguaje claro, por los que NO se puede formalizar todavía (IU-11). */
export function bloqueosFormalizacion(p: {
  estatus: string;
  docs: DocResumen[];
  credito?: { ultimo: EstatusCredito | null; contado: boolean };
}): string[] {
  const b: string[] = [];
  if (p.estatus === 'FORMALIZADA') b.push('La operación ya está formalizada.');
  else if (p.estatus === 'CANCELADA') b.push('La operación fue cancelada.');
  else if (p.estatus === 'POSPUESTA')
    b.push('El cierre está pospuesto. Reanúdalo para continuar.');
  const ev = evaluarDocumentacion(p.docs, DOCS_EXPEDIENTE_REQUERIDOS);
  const nombre = (t: string) => NOMBRE_DOCUMENTO[t] ?? t;
  if (ev.faltantes.length)
    b.push(`Falta subir: ${ev.faltantes.map(nombre).join(', ')}.`);
  if (ev.pendientes.length)
    b.push(
      `Pendiente de revisión del Área Legal: ${ev.pendientes.map(nombre).join(', ')}.`,
    );
  if (ev.rechazados.length)
    b.push(
      `Rechazado por el Área Legal: ${ev.rechazados.map(nombre).join(', ')}. Sube uno corregido.`,
    );
  if (p.credito) b.push(...bloqueosCredito(p.credito));
  return b;
}

// ---------------------------------------------------------------
// Fase 5: crédito hipotecario y rentas con administración
// ---------------------------------------------------------------

export type EstatusCredito =
  'ENVIADA' | 'EN_EVALUACION' | 'APROBADA' | 'RECHAZADA';

const EN_TRAMITE: readonly string[] = ['ENVIADA', 'EN_EVALUACION'];
export const creditoEnTramite = (e: string) => EN_TRAMITE.includes(e);

/**
 * Una venta con crédito no se formaliza hasta que la financiera lo apruebe, o hasta que se decida pagar de
 * contado. Sin solicitudes de crédito no hay nada que esperar (venta de contado desde el inicio).
 */
export function bloqueosCredito(c: {
  ultimo: EstatusCredito | null;
  contado: boolean;
}): string[] {
  if (!c.ultimo || c.contado) return [];
  if (creditoEnTramite(c.ultimo))
    return [
      'El crédito hipotecario sigue en trámite. Espera la respuesta de la financiera.',
    ];
  if (c.ultimo === 'RECHAZADA')
    return [
      'El crédito fue rechazado. Haz una nueva solicitud, elige pagar de contado o cancela la operación.',
    ];
  return [];
}

/** Suma meses a una fecha 'AAAA-MM-DD'; si el día no existe en el mes destino, usa el último día (31 ene + 1 mes = 28 feb). */
export function sumarMeses(fecha: string, meses: number): string {
  const [y, m, d] = fecha.split('-').map(Number);
  const total = m - 1 + meses;
  const ny = y + Math.floor(total / 12);
  const nm = (((total % 12) + 12) % 12) + 1;
  const ultimo = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  const dia = Math.min(d, ultimo);
  return `${ny}-${String(nm).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** RF-22: un cobro por cada mes del contrato, con vencimiento el mismo día del inicio. */
export function calendarioPagos(
  fechaInicio: string,
  plazoMeses: number,
): { periodo: string; fecha_limite: string }[] {
  return Array.from({ length: plazoMeses }, (_, k) => {
    const fecha_limite = sumarMeses(fechaInicio, k);
    return { periodo: fecha_limite.slice(0, 7), fecha_limite };
  });
}

/** Un pago está atrasado cuando su fecha límite ya pasó (el mismo día todavía es a tiempo). */
export function estaAtrasado(fechaLimite: string, hoy: string): boolean {
  return fechaLimite < hoy;
}

/** Tope de la financiera simulada: montos mayores se rechazan, para poder probar ese camino. */
export const TOPE_CREDITO_CREDIXSOFOM = 3_000_000;
export const TOPE_CREDITO_EXTERNA = 2_000_000;
export const COACREDITADO_DESDE_EXTERNA = 1_200_000;

// ---------------------------------------------------------------
// Fase 6: tareas programadas
// ---------------------------------------------------------------

/** Días entre dos fechas 'AAAA-MM-DD' (b − a); negativo si b es anterior. */
export function diasEntre(a: string, b: string): number {
  return Math.round(
    (new Date(`${b}T00:00:00Z`).getTime() -
      new Date(`${a}T00:00:00Z`).getTime()) /
      864e5,
  );
}

export function sumarDias(fecha: string, dias: number): string {
  return new Date(new Date(`${fecha}T00:00:00Z`).getTime() + dias * 864e5)
    .toISOString()
    .slice(0, 10);
}

/** RF-10: una propiedad sin ofertas por 60 días se avisa al Asesor y al Gerente, y se repite cada 60 días. */
export const DIAS_SIN_OFERTAS = 60;

export function necesitaAvisoSinOfertas(
  p: { fechaPublicacion: string | null; ultimoAviso: string | null },
  hoy: string,
): boolean {
  if (!p.fechaPublicacion) return false;
  if (diasEntre(p.fechaPublicacion, hoy) < DIAS_SIN_OFERTAS) return false;
  return !p.ultimoAviso || diasEntre(p.ultimoAviso, hoy) >= DIAS_SIN_OFERTAS;
}

/** RNF-04: el inquilino recibe un recordatorio cuando faltan 3 días o menos para el vencimiento (una sola vez). */
export const DIAS_RECORDATORIO_PAGO = 3;

export function necesitaRecordatorioPago(
  fechaLimite: string,
  hoy: string,
  yaEnviado: boolean,
): boolean {
  if (yaEnviado) return false;
  const faltan = diasEntre(hoy, fechaLimite);
  return faltan >= 0 && faltan <= DIAS_RECORDATORIO_PAGO;
}

/** Dónde tiene plaza SAGI y a qué precios se vende y se renta ahí (según lo publicado). */
export interface CoberturaPlaza {
  ciudad: string;
  nombre: string;
  venta: { desde: number; hasta: number; total: number } | null;
  renta: { desde: number; hasta: number; total: number } | null;
}

const pesos = (n: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(n);

const rango = (r: { desde: number; hasta: number }) =>
  r.desde === r.hasta
    ? `por ${pesos(r.desde)}`
    : `de ${pesos(r.desde)} a ${pesos(r.hasta)}`;

/** «Culiacán (ventas de $… a $…; rentas de $… a $…) y Mazatlán»: solo menciona los rangos que existen. */
export function textoCoberturaPlazas(c: CoberturaPlaza[]): string {
  if (!c.length) return 'Por ahora no tenemos plazas registradas';
  const una = (x: CoberturaPlaza) => {
    const partes: string[] = [];
    if (x.venta) partes.push(`ventas ${rango(x.venta)}`);
    if (x.renta) partes.push(`rentas ${rango(x.renta)}`);
    return partes.length ? `${x.ciudad} (${partes.join('; ')})` : x.ciudad;
  };
  const lista = c.map(una);
  return lista.length === 1
    ? lista[0]
    : `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}`;
}

/** Mensaje que recibe el dueño cuando Gerencia Comercial rechaza una propiedad de una ciudad sin plaza. */
export function mensajeSinPlaza(d: {
  ciudad: string;
  direccion: string;
  cobertura: CoberturaPlaza[];
  nota?: string;
}): string {
  const nota = d.nota?.trim().slice(0, 200);
  const base =
    `Tu propiedad en ${d.direccion}, ${d.ciudad} no está disponible: por ahora SAGI no tiene plaza (oficina) en ${d.ciudad}. ` +
    `Tenemos plaza en ${textoCoberturaPlazas(d.cobertura)}. ` +
    `Si tu propiedad está en una de esas ciudades, vuelve a registrarla escribiendo bien la ciudad.`;
  return (nota ? `${base} Nota de SAGI: ${nota}` : base).slice(0, 1000);
}

/** Motivo corto que queda en el historial de la propiedad (máx. 255 caracteres). */
export const motivoRechazoSinPlaza = (ciudad: string) =>
  `Rechazada: SAGI aún no tiene plaza en «${ciudad}»`.slice(0, 255);

/** Pesos mexicanos sin centavos: «$12,000». Vacío si no hay monto. */
export function dinero(n: number | null | undefined): string {
  return n == null
    ? ''
    : new Intl.NumberFormat('es-MX', {
        style: 'currency',
        currency: 'MXN',
        maximumFractionDigits: 0,
      }).format(n);
}

/**
 * Aviso a la Secretaria de que un cliente espera su visita. Dice si quiere COMPRAR o RENTAR y el monto:
 * el de su oferta o solicitud de renta, o, si solo pidió contacto, el publicado de la propiedad.
 */
export function textoClientePorAgendar(d: {
  cliente: string;
  operacion: 'VENTA' | 'RENTA';
  lugar: string;
  asesor: string;
  monto?: number | null;
  origen: 'OFERTA' | 'CONTACTO';
}): string {
  const renta = d.operacion === 'RENTA';
  const cifra = dinero(d.monto);
  const detalle = !cifra
    ? ''
    : d.origen === 'OFERTA'
      ? ` (${renta ? 'solicitud de renta' : 'oferta de compra'} de ${cifra})`
      : ` (${renta ? 'renta publicada de ' + cifra + ' al mes' : 'precio publicado de ' + cifra})`;
  return `${d.cliente} quiere ${renta ? 'rentar' : 'comprar'} la propiedad en ${d.lugar}${detalle}. Agenda su visita con ${d.asesor}.`;
}
