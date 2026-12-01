import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { estadoSolicitud, horasDesde, semaforo } from '../reglas';
import { ENLACE } from '../servicios/enlaces';
import { ServicioNotificaciones } from '../servicios/notificaciones.service';
const dinero = (n: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(n);

const NO_ENCONTRADA = 'No encontramos esa solicitud.';

/** DI-08 solicitarContacto: el Cliente pide, el Gerente confirma o reasigna, y solo entonces se avisa al Asesor. */
@Injectable()
export class ContactoService {
  constructor(
    private prisma: PrismaService,
    private notif: ServicioNotificaciones,
  ) {}

  private async cliente(usuarioId: number) {
    const c = await this.prisma.cliente.findUnique({
      where: { usuario_id: usuarioId },
    });
    if (!c)
      throw new ForbiddenException('Tu cuenta no tiene perfil de cliente.');
    return c;
  }
  private async gerente(usuarioId: number) {
    const g = await this.prisma.gerente_plaza.findUnique({
      where: { usuario_id: usuarioId },
      include: { plaza: { select: { id: true } } },
    });
    if (!g)
      throw new ForbiddenException('Tu cuenta no tiene perfil de gerente.');
    return g;
  }
  private async asesor(usuarioId: number) {
    const a = await this.prisma.asesor.findUnique({
      where: { usuario_id: usuarioId },
    });
    if (!a)
      throw new ForbiddenException('Tu cuenta no tiene perfil de asesor.');
    return a;
  }

  // ---------- Cliente ----------
  async solicitar(usuarioId: number, propiedadId: number, mensaje?: string) {
    const c = await this.cliente(usuarioId);
    const p = await this.prisma.propiedad.findFirst({
      where: { id: propiedadId, estatus: 'PUBLICADA' },
      include: {
        asesor: { select: { id: true, usuario_id: true, nombre: true } },
        plaza: { select: { gerente_id: true, nombre: true } },
      },
    });
    if (!p?.asesor)
      throw new NotFoundException('Esta propiedad ya no está disponible.');
    if (p.dueno_id === c.id)
      throw new ConflictException(
        'Esta propiedad es tuya; no necesitas contactar a un asesor.',
      );
    const previa = await this.prisma.solicitud_contacto.findUnique({
      where: {
        cliente_id_propiedad_id: { cliente_id: c.id, propiedad_id: p.id },
      },
    });
    if (previa) throw new ConflictException(YA_SOLICITADA);

    const gerente = p.plaza
      ? await this.prisma.gerente_plaza.findUnique({
          where: { id: p.plaza.gerente_id },
        })
      : null;
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.solicitud_contacto.create({
          data: {
            cliente_id: c.id,
            propiedad_id: p.id,
            asesor_id: p.asesor!.id,
            mensaje: mensaje?.trim() || null,
            // Sin gerente de plaza no hay a quién pedir confirmación: se avisa directo al asesor.
            confirmada_por_gerente: !gerente,
            fecha_confirmacion: gerente ? null : new Date(),
          },
        });
        const lugar = [p.colonia, p.ciudad].filter(Boolean).join(', ');
        if (gerente)
          await this.notif.enviar(
            [gerente.usuario_id],
            'Nueva solicitud de contacto',
            `${c.nombre} quiere contactar a un asesor por la propiedad en ${lugar}. Confirma al asesor o reasigna.`,
            'SISTEMA',
            tx,
            ENLACE.solicitudes,
          );
        else
          await this.notif.enviar(
            [p.asesor!.usuario_id],
            'Un cliente quiere contactarte',
            `${c.nombre} pidió contacto por la propiedad en ${lugar}.`,
            'SISTEMA',
            tx,
            ENLACE.interesados,
          );
        await this.notif.enviar(
          [usuarioId],
          'Recibimos tu solicitud',
          `Tu solicitud por la propiedad en ${lugar} está en revisión. Te avisaremos cuando un asesor te contacte.`,
          'SISTEMA',
          tx,
          ENLACE.miActividad,
        );
      });
    } catch (e) {
      // Respaldo de la restricción única: dos clics simultáneos guardan una sola solicitud.
      if ((e as { code?: string }).code === 'P2002')
        throw new ConflictException(YA_SOLICITADA);
      throw e;
    }
    return { ok: true };
  }

  async mias(usuarioId: number) {
    const c = await this.cliente(usuarioId);
    const ss = await this.prisma.solicitud_contacto.findMany({
      where: { cliente_id: c.id },
      orderBy: { fecha: 'desc' },
      include: {
        propiedad: {
          select: {
            id: true,
            colonia: true,
            ciudad: true,
            tipo_inmueble: true,
            tipo_operacion: true,
            estatus: true,
          },
        },
        asesor: { select: { nombre: true, telefono: true } },
      },
    });
    return ss.map((s) => {
      const estado = estadoSolicitud(s);
      return {
        id: s.id,
        fecha: s.fecha,
        estado,
        propiedad: s.propiedad,
        // El contacto del asesor se muestra solo cuando el Gerente ya lo confirmó.
        asesor: estado === 'EN_REVISION' ? null : s.asesor,
      };
    });
  }

  // ---------- Gerente de Plaza ----------
  async pendientesGerente(usuarioId: number) {
    const g = await this.gerente(usuarioId);
    const plazaIds = g.plaza.map((p) => p.id);
    const [ss, asesores] = await Promise.all([
      this.prisma.solicitud_contacto.findMany({
        where: {
          confirmada_por_gerente: false,
          propiedad: { plaza_id: { in: plazaIds } },
        },
        orderBy: { fecha: 'asc' },
        include: {
          cliente: { select: { nombre: true, telefono: true } },
          asesor: { select: { id: true, nombre: true } },
          propiedad: {
            select: {
              id: true,
              direccion: true,
              colonia: true,
              ciudad: true,
              tipo_operacion: true,
            },
          },
        },
      }),
      this.prisma.asesor.findMany({
        where: { plaza_id: { in: plazaIds } },
        orderBy: { nombre: 'asc' },
        select: {
          id: true,
          nombre: true,
          carga_actual: true,
          carga_maxima: true,
        },
      }),
    ]);
    return {
      solicitudes: ss.map((s) => {
        const horas = horasDesde(s.fecha);
        return {
          id: s.id,
          fecha: s.fecha,
          mensaje: s.mensaje,
          cliente: s.cliente,
          asesor: s.asesor,
          propiedad: s.propiedad,
          horas: Math.floor(horas),
          semaforo: semaforo(horas),
        };
      }),
      asesores: asesores.map((a) => ({
        ...a,
        saturado: a.carga_actual >= a.carga_maxima,
      })),
    };
  }

  async confirmar(usuarioId: number, id: number, asesorId?: number) {
    const g = await this.gerente(usuarioId);
    const plazaIds = g.plaza.map((p) => p.id);
    return this.prisma.$transaction(async (tx) => {
      const s = await tx.solicitud_contacto.findUnique({
        where: { id },
        include: {
          cliente: { select: { nombre: true, usuario_id: true } },
          propiedad: {
            select: { colonia: true, ciudad: true, plaza_id: true },
          },
        },
      });
      if (
        !s ||
        !s.propiedad.plaza_id ||
        !plazaIds.includes(s.propiedad.plaza_id)
      )
        throw new NotFoundException(NO_ENCONTRADA);
      if (s.confirmada_por_gerente)
        throw new ConflictException('Esta solicitud ya fue confirmada.');

      // Ofertas del cliente por esta propiedad que esperaban la confirmación del Gerente.
      const ofertas = await tx.oferta.findMany({
        where: {
          cliente_id: s.cliente_id,
          propiedad_id: s.propiedad_id,
          activa: 1,
        },
        select: { monto: true, tipo: true },
      });

      let destino = s.asesor_id;
      if (asesorId && asesorId !== s.asesor_id) {
        // La negociación la lleva siempre el asesor de la propiedad (decisión del equipo).
        if (ofertas.length)
          throw new BadRequestException(
            'Este cliente ya presentó una oferta: la atiende el asesor de la propiedad. Confírmalo sin cambiar de asesor.',
          );
        const nuevo = await tx.asesor.findUnique({ where: { id: asesorId } });
        if (!nuevo || nuevo.plaza_id !== s.propiedad.plaza_id)
          throw new BadRequestException('Elige un asesor de tu plaza.');
        destino = nuevo.id;
      }
      // Condición en el UPDATE: dos confirmaciones simultáneas no avisan dos veces al asesor.
      const r = await tx.solicitud_contacto.updateMany({
        where: { id, confirmada_por_gerente: false },
        data: {
          asesor_id: destino,
          confirmada_por_gerente: true,
          fecha_confirmacion: new Date(),
        },
      });
      if (!r.count)
        throw new ConflictException('Esta solicitud ya fue confirmada.');

      const a = await tx.asesor.findUniqueOrThrow({ where: { id: destino } });
      const lugar = [s.propiedad.colonia, s.propiedad.ciudad]
        .filter(Boolean)
        .join(', ');
      await this.notif.enviar(
        [a.usuario_id],
        'Un cliente quiere contactarte',
        `${s.cliente.nombre} pidió información de la propiedad en ${lugar}. Contáctalo lo antes posible.`,
        'SISTEMA',
        tx,
        ENLACE.interesados,
      );
      for (const o of ofertas)
        await this.notif.enviar(
          [a.usuario_id],
          'Nueva oferta',
          `${s.cliente.nombre} presentó una ${o.tipo === 'VENTA' ? 'oferta de compra' : 'solicitud de renta'} por ${dinero(Number(o.monto))} para la propiedad en ${lugar}. Transmítela al dueño.`,
          'SISTEMA',
          tx,
          ENLACE.ofertas,
        );
      await this.notif.enviar(
        [s.cliente.usuario_id],
        'Un asesor te va a contactar',
        `${a.nombre} atenderá tu solicitud por la propiedad en ${lugar}. Su teléfono: ${a.telefono}.`,
        'SISTEMA',
        tx,
        ENLACE.miActividad,
      );
      return { ok: true, asesor: a.nombre };
    });
  }

  // ---------- Asesor ----------
  async interesados(usuarioId: number) {
    const a = await this.asesor(usuarioId);
    const ss = await this.prisma.solicitud_contacto.findMany({
      where: {
        asesor_id: a.id,
        confirmada_por_gerente: true,
        estatus: { in: ['NUEVA', 'ATENDIDA'] },
      },
      orderBy: [{ estatus: 'asc' }, { fecha: 'asc' }],
      include: {
        cliente: { select: { nombre: true, telefono: true, correo: true } },
        propiedad: {
          select: {
            id: true,
            direccion: true,
            colonia: true,
            ciudad: true,
            tipo_operacion: true,
          },
        },
      },
    });
    return ss.map((s) => ({
      id: s.id,
      fecha: s.fecha,
      mensaje: s.mensaje,
      estatus: s.estatus,
      cliente: s.cliente,
      propiedad: s.propiedad,
    }));
  }

  async atender(usuarioId: number, id: number) {
    const a = await this.asesor(usuarioId);
    const r = await this.prisma.solicitud_contacto.updateMany({
      where: {
        id,
        asesor_id: a.id,
        confirmada_por_gerente: true,
        estatus: 'NUEVA',
      },
      data: { estatus: 'ATENDIDA' },
    });
    if (!r.count) throw new NotFoundException(NO_ENCONTRADA);
    return { ok: true };
  }
}

const YA_SOLICITADA =
  'Ya enviaste una solicitud por esta propiedad. Tu asesor te contactará pronto.';
