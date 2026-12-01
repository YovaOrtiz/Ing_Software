import {
  textoClientePorAgendar,
  diasEntre,
  necesitaAvisoSinOfertas,
  necesitaRecordatorioPago,
  sumarDias,
  bloqueosCredito,
  calendarioPagos,
  estaAtrasado,
  sumarMeses,
  bloqueosFormalizacion,
  calcularComisiones,
  decisionesPosibles,
  documentosFaltantesOferta,
  necesitaRecordatorioOferta,
  ordenarOfertas,
  respuestasPosibles,
  coincideBusqueda,
  estadoSolicitud,
  necesitaEscalarSolicitud,
  normalizarTexto,
  estatusTrasAsignar,
  horasDesde,
  puedeRecibirCaso,
  semaforo,
  textoMotivoReasignacion,
  textoCoberturaPlazas,
  mensajeSinPlaza,
  motivoRechazoSinPlaza,
  type CoberturaPlaza,
} from './reglas';

describe('semaforo (IU-06)', () => {
  it.each([
    [0, 'VERDE'],
    [11.9, 'VERDE'],
    [12, 'AMARILLO'],
    [23.9, 'AMARILLO'],
    [24, 'ROJO'],
    [100, 'ROJO'],
  ])('%s h → %s', (h, esperado) => {
    expect(semaforo(h)).toBe(esperado);
  });
});

describe('puedeRecibirCaso (RF-06, ext. 3a)', () => {
  it('acepta si hay lugar', () =>
    expect(puedeRecibirCaso(9, 10, false)).toBe(true));
  it('rechaza si está saturado', () =>
    expect(puedeRecibirCaso(10, 10, false)).toBe(false));
  it('acepta saturado si el Gerente fuerza', () =>
    expect(puedeRecibirCaso(10, 10, true)).toBe(true));
});

describe('estatusTrasAsignar', () => {
  it('un caso nuevo pasa a ASIGNADA', () =>
    expect(estatusTrasAsignar('REGISTRADA')).toBe('ASIGNADA'));
  it('una reasignación conserva el estatus', () =>
    expect(estatusTrasAsignar('VALORADA')).toBe('VALORADA'));
});

describe('horasDesde', () => {
  it('calcula horas transcurridas', () => {
    const ahora = new Date('2026-01-02T12:00:00Z');
    expect(horasDesde(new Date('2026-01-01T12:00:00Z'), ahora)).toBe(24);
  });
  it('nunca es negativo', () =>
    expect(horasDesde(new Date('2030-01-01'), new Date('2026-01-01'))).toBe(0));
});

import {
  bloqueosPublicacion,
  esPasado,
  evaluarDocumentacion,
  hayTraslape,
  horaValida,
  tipoArchivoReal,
} from './reglas';

const doc = (
  id: number,
  tipo: string,
  estatus: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO',
) => ({ id, tipo, estatus });
const TODOS_OK = [
  doc(1, 'ESCRITURA', 'APROBADO'),
  doc(2, 'PREDIAL', 'APROBADO'),
  doc(3, 'CERTIFICADO_GRAVAMEN', 'APROBADO'),
];

describe('evaluarDocumentacion (documentacionEnRegla)', () => {
  it('en regla con los 3 requeridos aprobados', () =>
    expect(evaluarDocumentacion(TODOS_OK).enRegla).toBe(true));
  it('sin documentos: faltan los 3', () =>
    expect(evaluarDocumentacion([]).faltantes).toHaveLength(3));
  it('un pendiente impide estar en regla', () => {
    const e = evaluarDocumentacion([
      ...TODOS_OK.slice(0, 2),
      doc(3, 'CERTIFICADO_GRAVAMEN', 'PENDIENTE'),
    ]);
    expect(e.enRegla).toBe(false);
    expect(e.pendientes).toEqual(['CERTIFICADO_GRAVAMEN']);
  });
  it('un rechazado impide estar en regla', () =>
    expect(
      evaluarDocumentacion([
        doc(1, 'ESCRITURA', 'RECHAZADO'),
        ...TODOS_OK.slice(1),
      ]).rechazados,
    ).toEqual(['ESCRITURA']));
  it('un documento nuevo reemplaza al rechazado del mismo tipo', () => {
    const e = evaluarDocumentacion([
      doc(1, 'ESCRITURA', 'RECHAZADO'),
      ...TODOS_OK.slice(1),
      doc(9, 'ESCRITURA', 'APROBADO'),
    ]);
    expect(e.enRegla).toBe(true);
  });
  it('un documento opcional rechazado también bloquea', () =>
    expect(
      evaluarDocumentacion([...TODOS_OK, doc(7, 'OTRO', 'RECHAZADO')]).enRegla,
    ).toBe(false));
});

describe('bloqueosPublicacion (IU-08)', () => {
  it('sin bloqueos cuando está valorada y en regla', () =>
    expect(
      bloqueosPublicacion({
        estatus: 'VALORADA',
        montoDefinido: true,
        docs: TODOS_OK,
        fotos: 1,
      }),
    ).toEqual([]));
  it('no deja publicar sin fotografías', () =>
    expect(
      bloqueosPublicacion({
        estatus: 'VALORADA',
        montoDefinido: true,
        docs: TODOS_OK,
        fotos: 0,
      }).join(' '),
    ).toMatch(/fotografía/));
  it('explica cada bloqueo', () => {
    const b = bloqueosPublicacion({
      estatus: 'ASIGNADA',
      montoDefinido: false,
      docs: [],
      fotos: 0,
    });
    expect(b.join(' ')).toMatch(/valoración/);
    expect(b.join(' ')).toMatch(/precio o la renta/);
    expect(b.join(' ')).toMatch(/Escritura/);
  });
  it('no deja publicar una propiedad en pausa', () =>
    expect(
      bloqueosPublicacion({
        estatus: 'EN_PAUSA',
        montoDefinido: true,
        docs: TODOS_OK,
        fotos: 1,
      })[0],
    ).toMatch(/pausa/));
});

describe('agenda (RF-14, RF-15)', () => {
  const v = [
    { id: 1, fecha: '2026-12-01', hora: '10:00', estatus: 'PROGRAMADA' },
    { id: 2, fecha: '2026-12-01', hora: '11:00', estatus: 'CANCELADA' },
  ];
  it('detecta traslape', () =>
    expect(hayTraslape(v, '2026-12-01', '10:00')).toBe(true));
  it('una visita cancelada libera el horario', () =>
    expect(hayTraslape(v, '2026-12-01', '11:00')).toBe(false));
  it('al reprogramar se ignora a sí misma', () =>
    expect(hayTraslape(v, '2026-12-01', '10:00', 1)).toBe(false));
  it.each([
    ['08:00', true],
    ['18:30', true],
    ['19:00', true],
    ['07:30', false],
    ['19:30', false],
    ['10:15', false],
    ['25:00', false],
  ])('hora %s válida=%s', (h, ok) => expect(horaValida(h)).toBe(ok));
  it('detecta pasado', () => {
    const ahora = { fecha: '2026-12-01', hora: '10:00' };
    expect(esPasado('2026-11-30', '15:00', ahora)).toBe(true);
    expect(esPasado('2026-12-01', '09:30', ahora)).toBe(true);
    expect(esPasado('2026-12-01', '10:30', ahora)).toBe(false);
  });
});

describe('tipoArchivoReal (firmas de archivo)', () => {
  it('reconoce PDF', () =>
    expect(tipoArchivoReal(Buffer.from('%PDF-1.7 ....'))?.ext).toBe('pdf'));
  it('reconoce JPEG', () =>
    expect(
      tipoArchivoReal(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))?.ext,
    ).toBe('jpg'));
  it('rechaza un ejecutable disfrazado', () =>
    expect(tipoArchivoReal(Buffer.from('MZ\x90\x00 ejecutable'))).toBeNull());
  it('rechaza texto con extensión .jpg', () =>
    expect(
      tipoArchivoReal(Buffer.from('<script>alert(1)</script>')),
    ).toBeNull());
});

describe('búsquedas y alertas (RF-11, RF-13)', () => {
  const casa = {
    tipo_operacion: 'VENTA' as const,
    tipo_inmueble: 'CASA',
    ciudad: 'Culiacán',
    precio: 1_500_000,
    monto_renta: null,
    con_administracion: false,
  };
  const renta = {
    ...casa,
    tipo_operacion: 'RENTA' as const,
    precio: null,
    monto_renta: 8000,
    con_administracion: true,
  };

  it('una búsqueda vacía coincide con todo', () => {
    expect(coincideBusqueda(casa, {})).toBe(true);
    expect(coincideBusqueda(renta, {})).toBe(true);
  });
  it('ignora mayúsculas y acentos en la ciudad', () => {
    expect(normalizarTexto('  CULIACÁN ')).toBe('culiacan');
    expect(coincideBusqueda(casa, { ciudad: 'culiacan' })).toBe(true);
    expect(coincideBusqueda(casa, { ciudad: 'Mazatlán' })).toBe(false);
  });
  it('compara el presupuesto contra el precio en venta y la renta en renta', () => {
    expect(coincideBusqueda(casa, { precio_max: 2_000_000 })).toBe(true);
    expect(coincideBusqueda(casa, { precio_max: 1_000_000 })).toBe(false);
    expect(coincideBusqueda(renta, { precio_max: 10_000 })).toBe(true);
    expect(coincideBusqueda(renta, { precio_min: 9_000 })).toBe(false);
  });
  it('respeta operación, tipo y administración', () => {
    expect(coincideBusqueda(casa, { tipo_operacion: 'RENTA' })).toBe(false);
    expect(coincideBusqueda(casa, { tipo_inmueble: 'DEPARTAMENTO' })).toBe(
      false,
    );
    expect(coincideBusqueda(renta, { con_administracion: true })).toBe(true);
    expect(coincideBusqueda(casa, { con_administracion: true })).toBe(false);
  });
  it('sin monto definido no cumple un rango de precio', () => {
    expect(coincideBusqueda({ ...casa, precio: null }, { precio_min: 1 })).toBe(
      false,
    );
  });
  it('el límite del rango es inclusivo', () => {
    expect(
      coincideBusqueda(casa, { precio_min: 1_500_000, precio_max: 1_500_000 }),
    ).toBe(true);
  });
});

describe('estado de la solicitud de contacto (RF-12)', () => {
  it('desde el inicio el Cliente ve a su asesor (ya no hay «en revisión»)', () => {
    expect(estadoSolicitud({ estatus: 'NUEVA' })).toBe('ASESOR_ASIGNADO');
  });
  it('cuando el asesor lo atiende o se cierra, el estado lo refleja', () => {
    expect(estadoSolicitud({ estatus: 'ATENDIDA' })).toBe('ATENDIDA');
    expect(estadoSolicitud({ estatus: 'CERRADA' })).toBe('CERRADA');
  });
});

describe('escalamiento de una solicitud a las 24 h', () => {
  const ahora = new Date('2026-12-01T12:00:00Z');
  const hace = (h: number) => new Date(ahora.getTime() - h * 36e5);
  const base = {
    estatus: 'NUEVA',
    fecha: hace(25),
    escaladaEn: null,
    conVisita: false,
  };
  it('avisa al Gerente cuando lleva 24 h o más en NUEVA sin visita', () => {
    expect(necesitaEscalarSolicitud(base, ahora)).toBe(true);
    expect(necesitaEscalarSolicitud({ ...base, fecha: hace(24) }, ahora)).toBe(
      true,
    );
  });
  it('no avisa antes de las 24 h', () => {
    expect(
      necesitaEscalarSolicitud({ ...base, fecha: hace(23.9) }, ahora),
    ).toBe(false);
  });
  it('no avisa si ya hay una visita agendada', () => {
    expect(necesitaEscalarSolicitud({ ...base, conVisita: true }, ahora)).toBe(
      false,
    );
  });
  it('avisa una sola vez', () => {
    expect(
      necesitaEscalarSolicitud({ ...base, escaladaEn: hace(1) }, ahora),
    ).toBe(false);
  });
  it('no avisa si el asesor ya la atendió o está cerrada', () => {
    expect(
      necesitaEscalarSolicitud({ ...base, estatus: 'ATENDIDA' }, ahora),
    ).toBe(false);
    expect(
      necesitaEscalarSolicitud({ ...base, estatus: 'CERRADA' }, ahora),
    ).toBe(false);
  });
});

describe('ofertas (RF-16, RF-17, RNF-03)', () => {
  it('la renta exige identificación, ingresos y referencia', () => {
    expect(documentosFaltantesOferta('RENTA', [])).toEqual([
      'IDENTIFICACION',
      'COMPROBANTE_INGRESOS',
      'REFERENCIA',
    ]);
    expect(
      documentosFaltantesOferta('RENTA', ['IDENTIFICACION', 'REFERENCIA']),
    ).toEqual(['COMPROBANTE_INGRESOS']);
    expect(
      documentosFaltantesOferta('RENTA', [
        'IDENTIFICACION',
        'COMPROBANTE_INGRESOS',
        'REFERENCIA',
        'AVAL',
      ]),
    ).toEqual([]);
  });
  it('la compra no exige documentos', () => {
    expect(documentosFaltantesOferta('VENTA', [])).toEqual([]);
  });
  it('ordena por monto descendente y, en empate, por antigüedad', () => {
    const d = (h: number) => new Date(2026, 0, 1, h);
    const orden = ordenarOfertas([
      { id: 1, monto: 100, fecha: d(3) },
      { id: 2, monto: 300, fecha: d(5) },
      { id: 3, monto: 100, fecha: d(1) },
    ]).map((o) => o.id);
    expect(orden).toEqual([2, 3, 1]);
  });
  it('no modifica el arreglo original', () => {
    const a = [
      { monto: 1, fecha: new Date(0) },
      { monto: 2, fecha: new Date(0) },
    ];
    ordenarOfertas(a);
    expect(a[0].monto).toBe(1);
  });
});

describe('decisión y ciclo de contraoferta (RF-18)', () => {
  it('el asesor decide solo sobre ofertas pendientes', () => {
    expect(decisionesPosibles('PENDIENTE')).toEqual([
      'ACEPTAR',
      'RECHAZAR',
      'CONTRAOFERTA',
    ]);
    expect(decisionesPosibles('ACEPTADA')).toEqual([]);
    expect(decisionesPosibles('RECHAZADA')).toEqual([]);
  });
  it('con contraoferta el cliente puede aceptar, mejorar o desistir', () => {
    expect(respuestasPosibles('CONTRAOFERTA')).toEqual([
      'ACEPTAR',
      'MEJORAR',
      'DESISTIR',
    ]);
  });
  it('una oferta pendiente o aceptada solo puede desistirse', () => {
    expect(respuestasPosibles('PENDIENTE')).toEqual(['DESISTIR']);
    expect(respuestasPosibles('ACEPTADA')).toEqual(['DESISTIR']);
    expect(respuestasPosibles('DESISTIDA')).toEqual([]);
  });
});

describe('recordatorio de oferta sin respuesta (ext. 10a)', () => {
  const ahora = new Date('2026-03-10T12:00:00Z');
  const hace = (h: number) => new Date(ahora.getTime() - h * 36e5);
  it('recuerda a las 48 h sin respuesta', () => {
    expect(
      necesitaRecordatorioOferta(
        { estatus: 'PENDIENTE', fecha: hace(47), ultimoRecordatorio: null },
        ahora,
      ),
    ).toBe(false);
    expect(
      necesitaRecordatorioOferta(
        { estatus: 'PENDIENTE', fecha: hace(48), ultimoRecordatorio: null },
        ahora,
      ),
    ).toBe(true);
  });
  it('no repite hasta 48 h después del último recordatorio', () => {
    expect(
      necesitaRecordatorioOferta(
        {
          estatus: 'PENDIENTE',
          fecha: hace(200),
          ultimoRecordatorio: hace(10),
        },
        ahora,
      ),
    ).toBe(false);
  });
  it('solo aplica a ofertas pendientes', () => {
    expect(
      necesitaRecordatorioOferta(
        { estatus: 'ACEPTADA', fecha: hace(500), ultimoRecordatorio: null },
        ahora,
      ),
    ).toBe(false);
  });
});

describe('comisiones (RF-20)', () => {
  it('calcula asesor y SAGI sobre la base', () => {
    expect(calcularComisiones(1_450_000, 2, 3)).toEqual({
      asesor: 29_000,
      credix: 43_500,
    });
  });
  it('redondea a centavos', () => {
    const c = calcularComisiones(333_333.33, 2.5, 3.5);
    expect(c.asesor).toBe(8333.33);
    expect(c.credix).toBe(11666.67);
  });
  it('porcentaje cero da cero', () => {
    expect(calcularComisiones(500_000, 0, 0)).toEqual({ asesor: 0, credix: 0 });
  });
});

describe('formalización (RF-19)', () => {
  const doc = (
    id: number,
    tipo: string,
    estatus: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO',
  ) => ({ id, tipo, estatus });
  it('se puede formalizar con contrato e identificación aprobados', () => {
    expect(
      bloqueosFormalizacion({
        estatus: 'EN_PROCESO',
        docs: [
          doc(1, 'CONTRATO', 'APROBADO'),
          doc(2, 'IDENTIFICACION', 'APROBADO'),
        ],
      }),
    ).toEqual([]);
  });
  it('explica qué falta, qué está pendiente y qué se rechazó', () => {
    const b = bloqueosFormalizacion({
      estatus: 'EN_PROCESO',
      docs: [doc(1, 'CONTRATO', 'RECHAZADO')],
    });
    expect(b.join(' ')).toMatch(/Falta subir: Identificación/);
    expect(b.join(' ')).toMatch(/Rechazado por el Área Legal: Contrato/);
  });
  it('un contrato corregido reemplaza al rechazado', () => {
    expect(
      bloqueosFormalizacion({
        estatus: 'EN_PROCESO',
        docs: [
          doc(1, 'CONTRATO', 'RECHAZADO'),
          doc(3, 'CONTRATO', 'APROBADO'),
          doc(2, 'IDENTIFICACION', 'APROBADO'),
        ],
      }),
    ).toEqual([]);
  });
  it('bloquea una operación pospuesta, cancelada o ya formalizada', () => {
    const ok = [
      doc(1, 'CONTRATO', 'APROBADO'),
      doc(2, 'IDENTIFICACION', 'APROBADO'),
    ];
    for (const e of ['POSPUESTA', 'CANCELADA', 'FORMALIZADA'])
      expect(bloqueosFormalizacion({ estatus: e, docs: ok }).length).toBe(1);
  });
});

describe('crédito hipotecario (RF-21)', () => {
  it('sin solicitudes de crédito no bloquea', () => {
    expect(bloqueosCredito({ ultimo: null, contado: false })).toEqual([]);
  });
  it('mientras está en trámite bloquea la formalización', () => {
    for (const e of ['ENVIADA', 'EN_EVALUACION'] as const)
      expect(bloqueosCredito({ ultimo: e, contado: false })[0]).toMatch(
        /en trámite/,
      );
  });
  it('un crédito aprobado permite formalizar', () => {
    expect(bloqueosCredito({ ultimo: 'APROBADA', contado: false })).toEqual([]);
  });
  it('un crédito rechazado bloquea y explica las 3 salidas', () => {
    const b = bloqueosCredito({ ultimo: 'RECHAZADA', contado: false });
    expect(b[0]).toMatch(/nueva solicitud/);
    expect(b[0]).toMatch(/de contado/);
    expect(b[0]).toMatch(/cancela/);
  });
  it('pagar de contado desbloquea aunque el crédito se haya rechazado', () => {
    expect(bloqueosCredito({ ultimo: 'RECHAZADA', contado: true })).toEqual([]);
  });
  it('se suma a los bloqueos del expediente', () => {
    const ok = [
      { id: 1, tipo: 'CONTRATO', estatus: 'APROBADO' as const },
      { id: 2, tipo: 'IDENTIFICACION', estatus: 'APROBADO' as const },
    ];
    expect(
      bloqueosFormalizacion({
        estatus: 'EN_PROCESO',
        docs: ok,
        credito: { ultimo: 'EN_EVALUACION', contado: false },
      }),
    ).toHaveLength(1);
    expect(bloqueosFormalizacion({ estatus: 'EN_PROCESO', docs: ok })).toEqual(
      [],
    );
  });
});

describe('calendario de pagos de renta (RF-22)', () => {
  it('suma meses conservando el día', () => {
    expect(sumarMeses('2026-12-15', 1)).toBe('2027-01-15');
    expect(sumarMeses('2026-12-15', 12)).toBe('2027-12-15');
  });
  it('si el día no existe usa el último del mes', () => {
    expect(sumarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(sumarMeses('2028-01-31', 1)).toBe('2028-02-29'); // bisiesto
    expect(sumarMeses('2026-01-31', 3)).toBe('2026-04-30');
  });
  it('no arrastra el recorte: cada mes se calcula desde el inicio', () => {
    expect(calendarioPagos('2026-01-31', 4).map((p) => p.fecha_limite)).toEqual(
      ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'],
    );
  });
  it('genera un cobro por mes del plazo con su periodo AAAA-MM', () => {
    const c = calendarioPagos('2026-11-15', 14);
    expect(c).toHaveLength(14);
    expect(c[0].periodo).toBe('2026-11');
    expect(c[2].periodo).toBe('2027-01');
    expect(c[13].periodo).toBe('2027-12');
    expect(new Set(c.map((p) => p.periodo)).size).toBe(14);
  });
  it('un contrato de 120 meses cruza años correctamente', () => {
    const c = calendarioPagos('2026-06-10', 120);
    expect(c[119].fecha_limite).toBe('2036-05-10');
  });
});

describe('atraso de pagos (RF-22)', () => {
  it('el mismo día del vencimiento todavía es a tiempo', () => {
    expect(estaAtrasado('2026-03-10', '2026-03-10')).toBe(false);
  });
  it('un día después ya está atrasado', () => {
    expect(estaAtrasado('2026-03-10', '2026-03-11')).toBe(true);
  });
  it('antes del vencimiento no está atrasado', () => {
    expect(estaAtrasado('2026-03-10', '2026-03-01')).toBe(false);
  });
});

describe('fechas auxiliares', () => {
  it('cuenta días entre fechas, también entre meses y años', () => {
    expect(diasEntre('2026-03-01', '2026-03-11')).toBe(10);
    expect(diasEntre('2026-12-30', '2027-01-02')).toBe(3);
    expect(diasEntre('2026-03-11', '2026-03-01')).toBe(-10);
  });
  it('suma días cruzando fin de mes y año bisiesto', () => {
    expect(sumarDias('2026-02-27', 3)).toBe('2026-03-02');
    expect(sumarDias('2028-02-27', 3)).toBe('2028-03-01');
    expect(sumarDias('2026-12-30', 3)).toBe('2027-01-02');
  });
});

describe('aviso de propiedad sin ofertas (RF-10)', () => {
  it('no avisa antes de 60 días', () => {
    expect(
      necesitaAvisoSinOfertas(
        { fechaPublicacion: '2026-01-01', ultimoAviso: null },
        '2026-03-01',
      ),
    ).toBe(false); // 59 días
  });
  it('avisa al cumplir 60 días', () => {
    expect(
      necesitaAvisoSinOfertas(
        { fechaPublicacion: '2026-01-01', ultimoAviso: null },
        '2026-03-02',
      ),
    ).toBe(true);
  });
  it('no repite hasta 60 días después del último aviso', () => {
    expect(
      necesitaAvisoSinOfertas(
        { fechaPublicacion: '2026-01-01', ultimoAviso: '2026-03-02' },
        '2026-04-15',
      ),
    ).toBe(false);
    expect(
      necesitaAvisoSinOfertas(
        { fechaPublicacion: '2026-01-01', ultimoAviso: '2026-03-02' },
        '2026-05-01',
      ),
    ).toBe(true);
  });
  it('sin fecha de publicación no avisa', () => {
    expect(
      necesitaAvisoSinOfertas(
        { fechaPublicacion: null, ultimoAviso: null },
        '2026-12-01',
      ),
    ).toBe(false);
  });
});

describe('recordatorio de pago de renta (RNF-04)', () => {
  it('recuerda cuando faltan 3 días o menos', () => {
    expect(necesitaRecordatorioPago('2026-03-13', '2026-03-10', false)).toBe(
      true,
    ); // faltan 3
    expect(necesitaRecordatorioPago('2026-03-10', '2026-03-10', false)).toBe(
      true,
    ); // vence hoy
  });
  it('no recuerda con más de 3 días de anticipación', () => {
    expect(necesitaRecordatorioPago('2026-03-14', '2026-03-10', false)).toBe(
      false,
    );
  });
  it('no recuerda un pago ya vencido (eso es un atraso)', () => {
    expect(necesitaRecordatorioPago('2026-03-09', '2026-03-10', false)).toBe(
      false,
    );
  });
  it('no repite el recordatorio', () => {
    expect(necesitaRecordatorioPago('2026-03-12', '2026-03-10', true)).toBe(
      false,
    );
  });
});

describe('textoMotivoReasignacion (cambio de asesor)', () => {
  it('exige un motivo', () => {
    expect(textoMotivoReasignacion(undefined, undefined)).toMatchObject({
      ok: false,
    });
    expect(textoMotivoReasignacion('', 'x')).toMatchObject({ ok: false });
  });
  it('rechaza un motivo que no está en la lista', () => {
    expect(textoMotivoReasignacion('PORQUE_SI', undefined)).toMatchObject({
      ok: false,
    });
  });
  it('acepta un motivo de la lista, con o sin detalle', () => {
    expect(textoMotivoReasignacion('VACACIONES', undefined)).toEqual({
      ok: true,
      texto: 'Vacaciones',
    });
    expect(textoMotivoReasignacion('INCAPACIDAD', '  del 1 al 15  ')).toEqual({
      ok: true,
      texto: 'Incapacidad: del 1 al 15',
    });
  });
  it('«Otro motivo» obliga a explicarlo', () => {
    expect(textoMotivoReasignacion('OTRO', undefined)).toMatchObject({
      ok: false,
    });
    expect(textoMotivoReasignacion('OTRO', ' a ')).toMatchObject({ ok: false });
    expect(textoMotivoReasignacion('OTRO', 'Conflicto de agenda')).toEqual({
      ok: true,
      texto: 'Otro motivo: Conflicto de agenda',
    });
  });
});

describe('rechazo por ciudad sin plaza', () => {
  const cul: CoberturaPlaza = {
    ciudad: 'Culiacán',
    nombre: 'Plaza Culiacán',
    venta: { desde: 1_500_000, hasta: 4_000_000, total: 3 },
    renta: { desde: 12_000, hasta: 25_000, total: 2 },
  };
  const maz: CoberturaPlaza = {
    ciudad: 'Mazatlán',
    nombre: 'Plaza Mazatlán',
    venta: null,
    renta: null,
  };

  it('lista las plazas con sus rangos de venta y de renta', () => {
    const t = textoCoberturaPlazas([cul, maz]);
    expect(t).toContain(
      'Culiacán (ventas de $1,500,000 a $4,000,000; rentas de $12,000 a $25,000)',
    );
    expect(t).toContain(' y Mazatlán');
  });
  it('sin propiedades publicadas solo dice la ciudad (no inventa rangos)', () => {
    expect(textoCoberturaPlazas([maz])).toBe('Mazatlán');
    expect(textoCoberturaPlazas([cul, maz])).not.toMatch(/Mazatlán \(/);
  });
  it('un solo precio se dice «por», no «de … a …»', () => {
    const una: CoberturaPlaza = {
      ...cul,
      venta: { desde: 2_000_000, hasta: 2_000_000, total: 1 },
      renta: null,
    };
    expect(textoCoberturaPlazas([una])).toBe(
      'Culiacán (ventas por $2,000,000)',
    );
  });
  it('sin plazas no truena', () => {
    expect(textoCoberturaPlazas([])).toMatch(/no tenemos plazas/);
  });
  it('el mensaje explica por qué, dónde sí hay plaza y qué hacer', () => {
    const m = mensajeSinPlaza({
      ciudad: 'Tijuana',
      direccion: 'Calle 1',
      cobertura: [cul, maz],
    });
    expect(m).toContain('no está disponible');
    expect(m).toContain('no tiene plaza (oficina) en Tijuana');
    expect(m).toContain('Tenemos plaza en Culiacán');
    expect(m).toContain('vuelve a registrarla');
  });
  it('agrega la nota de Comercial y nunca pasa de 1000 caracteres', () => {
    expect(
      mensajeSinPlaza({
        ciudad: 'X',
        direccion: 'Y',
        cobertura: [maz],
        nota: ' Gracias por escribirnos ',
      }),
    ).toContain('Nota de SAGI: Gracias por escribirnos');
    const largo = mensajeSinPlaza({
      ciudad: 'X'.repeat(300),
      direccion: 'Y'.repeat(300),
      cobertura: Array.from({ length: 30 }, () => cul),
      nota: 'N'.repeat(500),
    });
    expect(largo.length).toBeLessThanOrEqual(1000);
  });
  it('el motivo del historial cabe en 255 caracteres', () => {
    expect(motivoRechazoSinPlaza('Tijuana')).toBe(
      'Rechazada: SAGI aún no tiene plaza en «Tijuana»',
    );
    expect(motivoRechazoSinPlaza('X'.repeat(500)).length).toBeLessThanOrEqual(
      255,
    );
  });
});

describe('textoClientePorAgendar', () => {
  const base = {
    cliente: 'Ana López',
    lugar: 'Centro, Culiacán',
    asesor: 'Miguel Soto',
  };
  it('dice rentar y el monto de la solicitud de renta', () => {
    const t = textoClientePorAgendar({
      ...base,
      operacion: 'RENTA',
      monto: 12000,
      origen: 'OFERTA',
    });
    expect(t).toContain('quiere rentar la propiedad en Centro, Culiacán');
    expect(t).toContain('solicitud de renta de');
    expect(t).toContain('12,000');
    expect(t).toContain('Agenda su visita con Miguel Soto.');
  });
  it('dice comprar y el monto de la oferta de compra', () => {
    const t = textoClientePorAgendar({
      ...base,
      operacion: 'VENTA',
      monto: 1500000,
      origen: 'OFERTA',
    });
    expect(t).toContain('quiere comprar');
    expect(t).toContain('oferta de compra de');
    expect(t).not.toContain('rentar');
  });
  it('si solo pidió contacto usa el monto publicado y, sin monto, no inventa uno', () => {
    expect(
      textoClientePorAgendar({
        ...base,
        operacion: 'RENTA',
        monto: 9500,
        origen: 'CONTACTO',
      }),
    ).toContain('renta publicada de');
    expect(
      textoClientePorAgendar({
        ...base,
        operacion: 'VENTA',
        monto: null,
        origen: 'CONTACTO',
      }),
    ).toBe(
      'Ana López quiere comprar la propiedad en Centro, Culiacán. Agenda su visita con Miguel Soto.',
    );
  });
});
