import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  DIAS_SIN_OFERTAS,
  ahoraLocal,
  sumarDias,
  HORAS_ESCALAMIENTO,
} from '../reglas';

const n = (d: { toString(): string } | number | null | undefined) =>
  d == null ? 0 : Number(d);
const mesDe = (d: Date) => d.toISOString().slice(0, 7);

/** Reportes básicos de solo lectura para Gerencia Comercial y Dirección General (sin datos personales). */
@Injectable()
export class ReportesService {
  constructor(private prisma: PrismaService) {}

  async resumen(meses = 6) {
    const hoy = ahoraLocal().fecha;
    const limiteSinOfertas = new Date(
      `${sumarDias(hoy, -DIAS_SIN_OFERTAS)}T00:00:00.000Z`,
    );
    const [h, m] = hoy.split('-').map(Number);
    const desde = new Date(Date.UTC(h, m - meses, 1));

    const [
      porEstatus,
      plazas,
      ofertas,
      operaciones,
      comisiones,
      formalizadasRecientes,
      atrasos,
      sinOfertas,
      sinAsignar,
      solicitudesSinVisita,
    ] = await Promise.all([
      this.prisma.propiedad.groupBy({
        by: ['estatus'],
        _count: { _all: true },
      }),
      this.prisma.plaza.findMany({
        orderBy: { nombre: 'asc' },
        select: {
          nombre: true,
          propiedad: { select: { estatus: true } },
          asesor: { select: { carga_actual: true, carga_maxima: true } },
        },
      }),
      this.prisma.oferta.groupBy({ by: ['estatus'], _count: { _all: true } }),
      this.prisma.operacion.groupBy({
        by: ['tipo', 'estatus'],
        _count: { _all: true },
      }),
      this.prisma.comision.groupBy({
        by: ['beneficiario'],
        where: { operacion: { estatus: 'FORMALIZADA' } },
        _sum: { monto: true },
      }),
      this.prisma.operacion.findMany({
        where: { estatus: 'FORMALIZADA', fecha_firma: { gte: desde } },
        select: {
          fecha_firma: true,
          comision: { select: { beneficiario: true, monto: true } },
        },
      }),
      this.prisma.pago_renta.aggregate({
        where: {
          OR: [
            { estatus: 'ATRASADO' },
            {
              estatus: 'PENDIENTE',
              fecha_limite: { lt: new Date(`${hoy}T00:00:00.000Z`) },
            },
          ],
        },
        _count: { _all: true },
        _sum: { monto: true },
      }),
      this.prisma.propiedad.count({
        where: {
          estatus: 'PUBLICADA',
          fecha_publicacion: { lte: limiteSinOfertas },
          oferta: { none: {} },
        },
      }),
      this.prisma.propiedad.count({
        where: { estatus: 'REGISTRADA', asesor_id: null },
      }),
      // Clientes que pidieron contacto, siguen en NUEVA y llevan HORAS_ESCALAMIENTO h sin una visita agendada
      // (la misma condición con la que se avisa al Gerente).
      this.prisma.$queryRaw<{ n: bigint }[]>`
        SELECT COUNT(*) AS n FROM solicitud_contacto s
        WHERE s.estatus = 'NUEVA'
          AND s.fecha <= ${new Date(Date.now() - HORAS_ESCALAMIENTO * 36e5)}
          AND NOT EXISTS (
            SELECT 1 FROM visita v
            WHERE v.cliente_id = s.cliente_id AND v.propiedad_id = s.propiedad_id
              AND v.motivo = 'VISITA_CLIENTE' AND v.estatus IN ('PROGRAMADA', 'CONFIRMADA', 'REPROGRAMADA'))
      `.then((r) => Number(r[0]?.n ?? 0)),
    ]);

    // Serie mensual: todos los meses del periodo aparecen, aunque no haya operaciones.
    const serie = new Map<
      string,
      { operaciones: number; credix: number; asesores: number }
    >();
    for (let i = meses - 1; i >= 0; i--)
      serie.set(mesDe(new Date(Date.UTC(h, m - 1 - i, 1))), {
        operaciones: 0,
        credix: 0,
        asesores: 0,
      });
    for (const o of formalizadasRecientes) {
      const fila = o.fecha_firma && serie.get(mesDe(o.fecha_firma));
      if (!fila) continue;
      fila.operaciones++;
      for (const c of o.comision) {
        if (c.beneficiario === 'CREDIX') fila.credix += n(c.monto);
        else fila.asesores += n(c.monto);
      }
    }

    const conteo = <T extends { estatus: string; _count: { _all: number } }>(
      l: T[],
    ) => Object.fromEntries(l.map((x) => [x.estatus, x._count._all]));
    const op = (tipo: string, estatus: string) =>
      operaciones.find((x) => x.tipo === tipo && x.estatus === estatus)?._count
        ._all ?? 0;

    return {
      generado: hoy,
      propiedadesPorEstatus: conteo(porEstatus),
      plazas: plazas.map((p) => ({
        plaza: p.nombre,
        propiedades: p.propiedad.length,
        publicadas: p.propiedad.filter((x) => x.estatus === 'PUBLICADA').length,
        enNegociacion: p.propiedad.filter((x) => x.estatus === 'EN_NEGOCIACION')
          .length,
        cerradas: p.propiedad.filter((x) =>
          ['VENDIDA', 'RENTADA'].includes(x.estatus),
        ).length,
        asesores: p.asesor.length,
        cargaActual: p.asesor.reduce((s, a) => s + a.carga_actual, 0),
        cargaMaxima: p.asesor.reduce((s, a) => s + a.carga_maxima, 0),
      })),
      ofertas: conteo(ofertas),
      operaciones: {
        ventas: op('VENTA', 'FORMALIZADA'),
        rentas: op('ARRENDAMIENTO', 'FORMALIZADA'),
        enProceso:
          op('VENTA', 'EN_PROCESO') + op('ARRENDAMIENTO', 'EN_PROCESO'),
        pospuestas: op('VENTA', 'POSPUESTA') + op('ARRENDAMIENTO', 'POSPUESTA'),
        canceladas: op('VENTA', 'CANCELADA') + op('ARRENDAMIENTO', 'CANCELADA'),
      },
      comisiones: {
        credix: n(
          comisiones.find((c) => c.beneficiario === 'CREDIX')?._sum.monto,
        ),
        asesores: n(
          comisiones.find((c) => c.beneficiario === 'ASESOR')?._sum.monto,
        ),
      },
      porMes: [...serie].map(([mes, v]) => ({ mes, ...v })),
      rentas: {
        pagosAtrasados: atrasos._count._all,
        adeudo: n(atrasos._sum.monto),
      },
      alertas: { sinOfertas, sinAsignar, solicitudesSinVisita },
    };
  }
}
