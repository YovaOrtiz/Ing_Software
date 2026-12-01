import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  DIAS_RECORDATORIO_PAGO,
  ahoraLocal,
  calendarioPagos,
  estaAtrasado,
  necesitaRecordatorioPago,
  sumarDias,
} from '../reglas';
import { ENLACE } from '../servicios/enlaces';
import { ServicioNotificaciones } from '../servicios/notificaciones.service';

const num = (d: Prisma.Decimal | number | null | undefined) =>
  d == null ? null : Number(d);
const txt = (d: Date) => d.toISOString().slice(0, 10);
const aFecha = (f: string) => new Date(`${f}T00:00:00.000Z`);
const valida = (f: string) =>
  !Number.isNaN(aFecha(f).getTime()) && txt(aFecha(f)) === f;
const dinero = (n: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(n);

type Pago = {
  id: number;
  periodo: string;
  fecha_limite: Date;
  monto: Prisma.Decimal;
  fecha_pago: Date | null;
  estatus: 'PENDIENTE' | 'PAGADO' | 'ATRASADO';
};

/** RF-22: cobro mensual de las rentas con administración de SAGI y alertas de atraso. */
@Injectable()
export class RentasService {
  private log = new Logger('Rentas');
  constructor(
    private prisma: PrismaService,
    private notif: ServicioNotificaciones,
  ) {}

  /** Un cobro por cada mes del contrato. UNIQUE(operacion_id, periodo) evita duplicados si se repite. */
  async generarCalendario(
    tx: Pick<PrismaService, 'pago_renta'>,
    operacionId: number,
    fechaInicio: Date,
    plazoMeses: number,
    monto: Prisma.Decimal | number,
  ) {
    const cal = calendarioPagos(txt(fechaInicio), plazoMeses);
    await tx.pago_renta.createMany({
      data: cal.map((c) => ({
        operacion_id: operacionId,
        periodo: c.periodo,
        fecha_limite: aFecha(c.fecha_limite),
        monto,
      })),
      skipDuplicates: true,
    });
    return cal.length;
  }

  /** Estatus que se muestra: un pago vencido se ve atrasado aunque la tarea programada aún no lo marque. */
  private visible(p: Pago, hoy: string) {
    if (p.estatus === 'PENDIENTE' && estaAtrasado(txt(p.fecha_limite), hoy))
      return 'ATRASADO' as const;
    return p.estatus;
  }

  private formato(p: Pago, hoy: string) {
    return {
      id: p.id,
      periodo: p.periodo,
      fecha_limite: txt(p.fecha_limite),
      monto: num(p.monto)!,
      fecha_pago: p.fecha_pago ? txt(p.fecha_pago) : null,
      estatus: this.visible(p, hoy),
    };
  }

  async calendario(operacionId: number) {
    const hoy = ahoraLocal().fecha;
    const ps = await this.prisma.pago_renta.findMany({
      where: { operacion_id: operacionId },
      orderBy: { fecha_limite: 'asc' },
    });
    return ps.map((p) => this.formato(p, hoy));
  }

  // ---------- Tarea programada: marcar atrasos y avisar (una sola vez por pago) ----------
  async marcarAtrasos(hoy = ahoraLocal().fecha) {
    const vencidos = await this.prisma.pago_renta.findMany({
      where: { estatus: 'PENDIENTE', fecha_limite: { lt: aFecha(hoy) } },
      orderBy: { fecha_limite: 'asc' },
      include: {
        operacion_arrendamiento: {
          include: {
            operacion: {
              include: {
                asesor: { select: { usuario_id: true } },
                propiedad: {
                  select: { direccion: true, colonia: true, ciudad: true },
                },
              },
            },
          },
        },
      },
    });
    if (!vencidos.length) return 0;

    const administradores = await this.notif.idsPorRol(
      'GERENCIA_ADMIN_PROPIEDADES',
    );
    const porContrato = new Map<number, typeof vencidos>();
    for (const v of vencidos) {
      const l = porContrato.get(v.operacion_id) ?? [];
      l.push(v);
      porContrato.set(v.operacion_id, l);
    }
    let marcados = 0;
    for (const [, pagos] of porContrato) {
      const nuevos: typeof vencidos = [];
      for (const p of pagos) {
        // Condición en el UPDATE: si dos ejecuciones coinciden, solo una marca (y avisa) cada pago.
        const r = await this.prisma.pago_renta.updateMany({
          where: { id: p.id, estatus: 'PENDIENTE' },
          data: { estatus: 'ATRASADO' },
        });
        if (r.count) nuevos.push(p);
      }
      if (!nuevos.length) continue;
      marcados += nuevos.length;
      const op = nuevos[0].operacion_arrendamiento.operacion;
      const lugar = [op.propiedad.direccion, op.propiedad.ciudad].join(', ');
      const total = nuevos.reduce((s, p) => s + Number(p.monto), 0);
      await this.notif.enviarA(
        [
          { ids: [op.asesor.usuario_id], enlace: ENLACE.operacion(op.id) },
          { ids: administradores, enlace: ENLACE.contratos },
        ],
        'Renta atrasada',
        `Renta sin pagar en ${lugar}: ${nuevos.map((p) => p.periodo).join(', ')} (${dinero(total)}).`,
      );
    }
    if (marcados)
      this.log.log(`${marcados} pago(s) marcado(s) como atrasado(s)`);
    return marcados;
  }

  // ---------- RNF-04: recordatorio de pago antes del vencimiento ----------
  async recordarPagos(hoy = ahoraLocal().fecha) {
    const hasta = sumarDias(hoy, DIAS_RECORDATORIO_PAGO);
    const proximos = await this.prisma.pago_renta.findMany({
      where: {
        estatus: 'PENDIENTE',
        recordatorio_enviado: false,
        fecha_limite: { gte: aFecha(hoy), lte: aFecha(hasta) },
        operacion_arrendamiento: { operacion: this.dondeContratos() },
      },
      include: {
        operacion_arrendamiento: {
          include: {
            operacion: {
              include: {
                oferta: {
                  include: { cliente: { select: { usuario_id: true } } },
                },
                propiedad: { select: { direccion: true, ciudad: true } },
              },
            },
          },
        },
      },
    });
    let n = 0;
    for (const p of proximos) {
      if (
        !necesitaRecordatorioPago(
          txt(p.fecha_limite),
          hoy,
          p.recordatorio_enviado,
        )
      )
        continue;
      // Condición en el UPDATE: dos ejecuciones simultáneas no mandan el recordatorio dos veces.
      const r = await this.prisma.pago_renta.updateMany({
        where: { id: p.id, recordatorio_enviado: false },
        data: { recordatorio_enviado: true },
      });
      if (!r.count) continue;
      const op = p.operacion_arrendamiento.operacion;
      await this.notif.enviar(
        [op.oferta.cliente.usuario_id],
        'Tu renta vence pronto',
        `La renta de ${p.periodo} por ${dinero(Number(p.monto))} de ${op.propiedad.direccion}, ${op.propiedad.ciudad} vence el ${txt(p.fecha_limite)}.`,
        'CORREO',
        undefined,
        ENLACE.miActividad,
      );
      n++;
    }
    if (n) this.log.log(`${n} recordatorio(s) de pago`);
    return n;
  }

  // ---------- IU-13: contratos con administración ----------
  private incluirContrato() {
    return {
      propiedad: {
        select: { id: true, direccion: true, colonia: true, ciudad: true },
      },
      oferta: {
        include: { cliente: { select: { nombre: true, telefono: true } } },
      },
      asesor: { select: { nombre: true } },
      operacion_arrendamiento: {
        include: { pago_renta: { orderBy: { fecha_limite: 'asc' as const } } },
      },
    } satisfies Prisma.operacionInclude;
  }

  private resumen(
    op: Prisma.operacionGetPayload<{
      include: ReturnType<RentasService['incluirContrato']>;
    }>,
    hoy: string,
  ) {
    const arr = op.operacion_arrendamiento!;
    const pagos = arr.pago_renta.map((p) => this.formato(p, hoy));
    const atrasados = pagos.filter((p) => p.estatus === 'ATRASADO');
    return {
      id: op.id,
      propiedad: op.propiedad,
      inquilino: op.oferta.cliente,
      asesor: op.asesor.nombre,
      monto_renta: num(arr.monto_renta)!,
      plazo_meses: arr.plazo_meses,
      fecha_inicio: txt(arr.fecha_inicio),
      pagados: pagos.filter((p) => p.estatus === 'PAGADO').length,
      atrasados: atrasados.length,
      adeudo: atrasados.reduce((s, p) => s + p.monto, 0),
      proximo: pagos.find((p) => p.estatus !== 'PAGADO') ?? null,
      pagos,
    };
  }

  private dondeContratos(): Prisma.operacionWhereInput {
    return {
      tipo: 'ARRENDAMIENTO',
      estatus: 'FORMALIZADA',
      operacion_arrendamiento: { con_administracion: true },
    };
  }

  async contratos() {
    const hoy = ahoraLocal().fecha;
    const ops = await this.prisma.operacion.findMany({
      where: this.dondeContratos(),
      orderBy: { id: 'desc' },
      include: this.incluirContrato(),
    });
    const contratos = ops
      .map((o) => this.resumen(o, hoy))
      .map(({ pagos, ...c }) => {
        void pagos;
        return c;
      })
      .sort((a, b) => b.atrasados - a.atrasados || b.id - a.id);
    return {
      resumen: {
        contratos: contratos.length,
        pagosAtrasados: contratos.reduce((s, c) => s + c.atrasados, 0),
        adeudo: contratos.reduce((s, c) => s + c.adeudo, 0),
      },
      contratos,
    };
  }

  async detalle(operacionId: number) {
    const op = await this.prisma.operacion.findFirst({
      where: { id: operacionId, ...this.dondeContratos() },
      include: this.incluirContrato(),
    });
    if (!op) throw new NotFoundException('No encontramos ese contrato.');
    return this.resumen(op, ahoraLocal().fecha);
  }

  async registrarPago(pagoId: number, fechaPago?: string) {
    const hoy = ahoraLocal().fecha;
    const fecha = fechaPago ?? hoy;
    if (!valida(fecha))
      throw new BadRequestException('Elige una fecha de pago válida.');
    if (fecha > hoy)
      throw new BadRequestException('La fecha de pago no puede ser futura.');
    const p = await this.prisma.pago_renta.findFirst({
      where: {
        id: pagoId,
        operacion_arrendamiento: { operacion: this.dondeContratos() },
      },
    });
    if (!p) throw new NotFoundException('No encontramos ese pago.');
    // Condición en el UPDATE: un doble clic no registra el pago dos veces.
    const r = await this.prisma.pago_renta.updateMany({
      where: { id: pagoId, estatus: { in: ['PENDIENTE', 'ATRASADO'] } },
      data: { estatus: 'PAGADO', fecha_pago: aFecha(fecha) },
    });
    if (!r.count) throw new ConflictException('Este pago ya está registrado.');
    return { ok: true };
  }
}
