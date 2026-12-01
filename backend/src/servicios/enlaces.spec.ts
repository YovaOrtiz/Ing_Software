import { ENLACE, esEnlaceValido } from './enlaces';

describe('enlaces de los avisos', () => {
  it('todas las rutas son internas y válidas', () => {
    const rutas = [
      ENLACE.misPropiedades,
      ENLACE.registrarPropiedad,
      ENLACE.miActividad,
      ENLACE.buscar,
      ENLACE.fichaCatalogo(7),
      ENLACE.casos,
      ENLACE.caso(12),
      ENLACE.interesados,
      ENLACE.ofertas,
      ENLACE.operacion(3),
      ENLACE.gerentePropiedad(12),
      ENLACE.solicitudes,
      ENLACE.legal(),
      ENLACE.legal(12),
      ENLACE.sinPlaza,
      ENLACE.reportes,
      ENLACE.contratos,
      ENLACE.agenda(),
      ENLACE.agenda(7),
    ];
    for (const r of rutas) expect(esEnlaceValido(r)).toBe(true);
  });

  it('arma la ruta con el id correcto', () => {
    expect(ENLACE.caso(12)).toBe('/casos/12');
    expect(ENLACE.agenda()).toBe('/agenda');
    expect(ENLACE.agenda(7)).toBe('/agenda?asesor=7');
    expect(ENLACE.gerentePropiedad(12)).toBe('/gerente/propiedades/12');
    expect(ENLACE.operacion(3)).toBe('/operaciones/3');
    expect(ENLACE.fichaCatalogo(7)).toBe('/buscar/7');
  });

  it('Legal abre la revisión y destaca la propiedad', () => {
    expect(ENLACE.legal()).toBe('/legal');
    expect(ENLACE.legal(12)).toBe('/legal?propiedad=12');
  });

  it('rechaza lo que no es una ruta interna (nada de dominios ni esquemas)', () => {
    for (const mala of [
      'https://malo.com',
      '//malo.com',
      'javascript:alert(1)',
      'casos',
      '/a b',
      '',
      '/' + 'x'.repeat(250),
    ])
      expect(esEnlaceValido(mala)).toBe(false);
  });
});
