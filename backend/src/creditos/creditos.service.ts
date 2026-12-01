import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { FabricaFinanciera } from '../adaptadores/fabrica';
import { PrismaService } from '../prisma/prisma.service';
import { conReintento } from '../prisma/reintento';
import { creditoEnTramite } from '../reglas';
import { ENLACE } from '../servicios/enlaces';
import { ServicioNotificaciones } from '../servicios/notificaciones.service';

const num = (d: Prisma.Decimal | number | null | undefined) =>
  d == null ? null : Number(d);
const dinero = (n: number | null) =>
  n == null
    ? ''
    : new Intl.NumberFormat('es-MX', {
        style: 'currency',
        currency: 'MXN',
        maximumFractionDigits: 0,
      }).format(n);
const YA_EN_TRAMITE =
  'Ya hay una solicitud de crédito en trámite. Espera la respuesta antes de enviar otra.';

/** DI-12 iniciarSolicitudCredito: la financiera se consulta siempre a través de AdaptadorFinanciera. */
@Injectable()
export class CreditosService {
  private log = new Logger('Creditos');
  constructor(
    private prisma: PrismaService,
    private fabrica: FabricaFinanciera,
    private notif: ServicioNotificaciones,
  ) {}

  private async asesor(usuarioId: number) {
    const a = await this.prisma.asesor.findUnique({
      where: { usuario_id: usuarioId },
    });
    if (!a)
      throw new ForbiddenException('Tu cuenta no tiene perfil de asesor.');
    return a;
  }

  /** Venta del Asesor; si es de otro, responde como si no existiera. */
  private async venta(usuarioId: number, operacionId: number) {
    const a = await this.asesor(usuarioId);
    const op = await this.prisma.operacion.findFirst({
      where: { id: operacionId, asesor_id: a.id },
      include: {
        operacion_venta: true,
        oferta: { include: { cliente: true } },
        propiedad: { select: { direccion: true, ciudad: true } },
      },
    });
    if (!op) throw new NotFoundException('No encontramos esa operación.');
    if (op.tipo !== 'VENTA' || !op.operacion_venta)
      throw new ConflictException(
        'El crédito hipotecario solo aplica a ventas.',
      );
    return { ...op, venta: op.operacion_venta };
  }

  instituciones() {
    return this.prisma.institucion_financiera.findMany({
      orderBy: [{ tipo: 'asc' }, { nombre: 'asc' }],
      select: { id: true, nombre: true, tipo: true },
    });
  }

  // ---------- Nueva solicitud ----------
  async solicitar(
    usuarioId: number,
    operacionId: number,
    institucionId: number,
    monto: number,
  ) {
    const op = await this.venta(usuarioId, operacionId);
    if (op.estatus !== 'EN_PROCESO')
      throw new ConflictException(
        'Solo se solicita crédito en una operación en proceso.',
      );
    const precio = num(op.venta.precio_pactado)!;
    if (monto > precio)
      throw new BadRequestException(
        `El crédito no puede ser mayor al precio pactado (${dinero(precio)}).`,
      );
    const inst = await this.prisma.institucion_financiera.findUnique({
      where: { id: institucionId },
    });
    if (!inst) throw new BadRequestException('Elige una institución válida.');
    const previas = await this.prisma.solicitud_credito.findMany({
      where: { operacion_id: operacionId },
    });
    if (previas.some((s) => creditoEnTramite(s.estatus)))
      throw new ConflictException(YA_EN_TRAMITE);
    if (previas.some((s) => s.estatus === 'APROBADA'))
      throw new ConflictException(
        'El crédito de esta operación ya fue aprobado.',
      );

    // Primero se reserva el lugar en la base (las restricciones únicas frenan clics dobles) y solo
    // después se llama a la financiera: nunca se consulta a un tercero dentro de una transacción.
    let id: number;
    try {
      const s = await this.prisma.$transaction(async (tx) => {
        const nueva = await tx.solicitud_credito.create({
          data: {
            operacion_id: operacionId,
            institucion_id: inst.id,
            monto,
            estatus: 'ENVIADA',
          },
        });
        // Una nueva solicitud reemplaza la decisión de pagar de contado.
        await tx.operacion_venta.update({
          where: { operacion_id: operacionId },
          data: { pago_contado: false },
        });
        return nueva;
      });
      id = s.id;
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002')
        throw new ConflictException(YA_EN_TRAMITE);
      throw e;
    }

    try {
      const r = await this.fabrica.para(inst.tipo).enviarSolicitud({
        monto,
        referencia: `${op.propiedad.direccion}, ${op.propiedad.ciudad}`,
        cliente: {
          nombre: op.oferta.cliente.nombre,
          correo: op.oferta.cliente.correo,
          telefono: op.oferta.cliente.telefono,
        },
      });
      await this.prisma.solicitud_credito.update({
        where: { id },
        data: {
          folio_externo: r.folio,
          estatus: r.estatus,
          requiere_coacreditado: r.requiereCoacreditado,
        },
      });
      return {
        id,
        folio: r.folio,
        requiereCoacreditado: r.requiereCoacreditado,
      };
    } catch (e) {
      // La financiera no respondió: se deshace la reserva para poder reintentar.
      this.log.warn(
        `La financiera falló al enviar la solicitud ${id}: ${String(e)}`,
      );
      await this.prisma.solicitud_credito.delete({ where: { id } });
      throw new ServiceUnavailableException(
        'La financiera no respondió. Inténtalo de nuevo en unos minutos.',
      );
    }
  }

  // ---------- Seguimiento del estatus ----------
  /** Consulta a la financiera y refleja el resultado; avisa solo cuando hay una resolución. */
  private async refrescar(id: number) {
    const s = await this.prisma.solicitud_credito.findUnique({
      where: { id },
      include: {
        institucion_financiera: true,
        operacion_venta: {
          include: {
            operacion: {
              include: {
                asesor: { select: { usuario_id: true } },
                oferta: {
                  include: { cliente: { select: { usuario_id: true } } },
                },
                propiedad: { select: { colonia: true, ciudad: true } },
              },
            },
          },
        },
      },
    });
    if (!s) throw new NotFoundException('No encontramos esa solicitud.');
    if (!creditoEnTramite(s.estatus) || !s.folio_externo)
      return { estatus: s.estatus, cambio: false };

    const r = await this.fabrica
      .para(s.institucion_financiera.tipo)
      .consultarEstatus({
        folio: s.folio_externo,
        estatusActual: s.estatus,
        monto: Number(s.monto),
      })
      .catch(() => {
        throw new ServiceUnavailableException(
          'No pudimos consultar a la financiera. Inténtalo más tarde.',
        );
      });
    if (r.estatus === s.estatus) return { estatus: r.estatus, cambio: false };

    // Condición en el UPDATE: dos consultas simultáneas no avisan dos veces.
    const hecho = await this.prisma.solicitud_credito.updateMany({
      where: { id, estatus: s.estatus },
      data: { estatus: r.estatus },
    });
    if (!hecho.count) return { estatus: r.estatus, cambio: false };

    if (r.estatus === 'APROBADA' || r.estatus === 'RECHAZADA') {
      const op = s.operacion_venta.operacion;
      const lugar = [op.propiedad.colonia, op.propiedad.ciudad]
        .filter(Boolean)
        .join(', ');
      const aprobada = r.estatus === 'APROBADA';
      await this.notif.enviarA(
        [
          { ids: [op.asesor.usuario_id], enlace: ENLACE.operacion(op.id) },
          { ids: [op.oferta.cliente.usuario_id], enlace: ENLACE.miActividad },
        ],
        aprobada
          ? 'Crédito hipotecario aprobado'
          : 'Crédito hipotecario rechazado',
        aprobada
          ? `${s.institucion_financiera.nombre} aprobó el crédito de ${dinero(Number(s.monto))} para la compra en ${lugar} (folio ${s.folio_externo}).`
          : `${s.institucion_financiera.nombre} rechazó el crédito de ${dinero(Number(s.monto))} para la compra en ${lugar} (folio ${s.folio_externo}). Pueden hacer una nueva solicitud, pagar de contado o cancelar la operación.`,
      );
    }
    return { estatus: r.estatus, cambio: true };
  }

  async actualizar(usuarioId: number, operacionId: number, id: number) {
    await this.venta(usuarioId, operacionId);
    const s = await this.prisma.solicitud_credito.findFirst({
      where: { id, operacion_id: operacionId },
    });
    if (!s) throw new NotFoundException('No encontramos esa solicitud.');
    return conReintento(() => this.refrescar(id));
  }

  /** Tarea programada: refleja en el sistema lo que respondió la financiera (RNF-08). */
  async actualizarPendientes() {
    const pendientes = await this.prisma.solicitud_credito.findMany({
      where: { estatus: { in: ['ENVIADA', 'EN_EVALUACION'] } },
      select: { id: true },
    });
    let n = 0;
    for (const p of pendientes) {
      try {
        if ((await this.refrescar(p.id)).cambio) n++;
      } catch (e) {
        this.log.warn(`No se pudo actualizar el crédito ${p.id}: ${String(e)}`);
      }
    }
    if (n) this.log.log(`${n} crédito(s) actualizado(s)`);
    return n;
  }

  // ---------- Crédito rechazado: pagar de contado ----------
  async pagarDeContado(usuarioId: number, operacionId: number) {
    const op = await this.venta(usuarioId, operacionId);
    if (op.estatus !== 'EN_PROCESO')
      throw new ConflictException('Esta operación ya no admite ese cambio.');
    const ultima = await this.prisma.solicitud_credito.findFirst({
      where: { operacion_id: operacionId },
      orderBy: { id: 'desc' },
    });
    if (ultima?.estatus !== 'RECHAZADA')
      throw new ConflictException(
        'Solo se cambia a pago de contado cuando el crédito fue rechazado.',
      );
    await this.prisma.operacion_venta.update({
      where: { operacion_id: operacionId },
      data: { pago_contado: true },
    });
    return { ok: true };
  }
}
