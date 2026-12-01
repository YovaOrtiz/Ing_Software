/**
 * A qué pantalla lleva cada aviso. Un solo lugar para todas las rutas: coinciden con las del frontend (App.tsx)
 * y cada persona solo recibe rutas que su rol puede abrir (lo comprueba la prueba `avisos-enlaces`).
 */
export const ENLACE = {
  // Dueño / Cliente
  misPropiedades: '/propiedades',
  registrarPropiedad: '/propiedades/nueva',
  miActividad: '/actividad',
  buscar: '/buscar',
  fichaCatalogo: (propiedadId: number) => `/buscar/${propiedadId}`,
  // Asesor
  casos: '/casos',
  caso: (propiedadId: number) => `/casos/${propiedadId}`,
  interesados: '/interesados',
  ofertas: '/ofertas',
  operacion: (operacionId: number) => `/operaciones/${operacionId}`,
  // Gerente de plaza
  gerentePropiedad: (propiedadId: number) =>
    `/gerente/propiedades/${propiedadId}`,
  solicitudes: '/solicitudes',
  // Área Legal: abre la revisión y destaca la propiedad
  legal: (propiedadId?: number) =>
    propiedadId ? `/legal?propiedad=${propiedadId}` : '/legal',
  // Gerencia Comercial / Administración / Secretaria
  sinPlaza: '/sin-plaza',
  reportes: '/reportes',
  contratos: '/contratos',
  // La Agenda de la Secretaria: con el asesor del cliente ya elegido
  agenda: (asesorId?: number) =>
    asesorId ? `/agenda?asesor=${asesorId}` : '/agenda',
} as const;

/** Una ruta interna válida: empieza con una sola «/», sin dominio ni espacios. */
export const esEnlaceValido = (e: string) =>
  /^\/(?!\/)[A-Za-z0-9/_\-?=&]*$/.test(e) && e.length <= 200;
