import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  estadoSolicitud,
  horasDesde,
  semaforo,
  textoClientePorAgendar,
} from '../reglas';
import { ENLACE } from '../servicios/enlaces';
import { ServicioNotificaciones } from '../servicios/notificaciones.service';

const NO_ENCONTRADA = 'No encontramos esa solicitud.';
const YA_SOLICITADA =
  'Ya enviaste una solicitud por esta propiedad. Tu asesor te contactará pronto.';

const txtFecha = (d: Date) => d.toISOString().slice(0, 10);
const txtHora = (d: Date) => d.toISOString().slice(11, 16);
const ESTATUS_VISITA_ACTIVA = [
  'PROGRAMADA',
  'CONFIRMADA',
  'REPROGRAMADA',
] as const;

/**
 * DI-08 solicitarContacto: el Cliente contacta DIRECTO al asesor de la propiedad (la propiedad ya tiene asesor).
 * El Gerente de Plaza ya no es un paso obligatorio: supervisa las solicitudes de su plaza y puede reasignar al asesor.
 * La Secretaria agenda la visita del cliente (motivo VISITA_CLIENTE en la Agenda).
 */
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

  /**
   * Crea la solicitud YA confirmada (el asesor la ve de inmediato) y avisa a las secretarias que hay un cliente
   * por agendar. La usan quien pide contacto y quien presenta una oferta sin haber pedido contacto antes.
   */
  async crearConfirmada(
    tx: Prisma.TransactionClient,
    d: {
      clienteId: number;
      clienteNombre: string;
      propiedadId: number;
      asesor: { id: number; nombre: string };
      operacion: 'VENTA' | 'RENTA';
      monto?: number | null;
      origen: 'OFERTA' | 'CONTACTO';
      mensaje: string | null;
      lugar: string;
    },
  ) {
    const s = await tx.solicitud_contacto.create({
      data: {
        cliente_id: d.clienteId,
        propiedad_id: d.propiedadId,
        asesor_id: d.asesor.id,
        mensaje: d.mensaje,
        confirmada_por_gerente: true,
        fecha_confirmacion: new Date(),
      },
    });
    await this.notif.enviar(
      await this.notif.idsPorRol('SECRETARIA', tx),
      'Cliente por agendar',
      textoClientePorAgendar({
        cliente: d.clienteNombre,
        operacion: d.operacion,
        lugar: d.lugar,
        asesor: d.asesor.nombre,
        monto: d.monto,
        origen: d.origen,
      }),
      'SISTEMA',
      tx,
      ENLACE.agenda(d.asesor.id),
    );
    return s;
  }

  // ---------- Cliente ----------
  async solicitar(usuarioId: number, propiedadId: number, mensaje?: string) {
    const c = await this.cliente(usuarioId);
    const p = await this.prisma.propiedad.findFirst({
      where: { id: propiedadId, estatus: 'PUBLICADA' },
      include: {
        asesor: {
          select: { id: true, usuario_id: true, nombre: true, telefono: true },
        },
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

    const asesor = p.asesor;
    const texto = mensaje?.trim() || null;
    try {
      await this.prisma.$transaction(async (tx) => {
        const lugar = [p.colonia, p.ciudad].filter(Boolean).join(', ');
        await this.crearConfirmada(tx, {
          clienteId: c.id,
          clienteNombre: c.nombre,
          propiedadId: p.id,
          asesor,
          operacion: p.tipo_operacion,
          monto:
            Number(
              (p.tipo_operacion === 'RENTA' ? p.monto_renta : p.precio) ?? 0,
            ) || null,
          origen: 'CONTACTO',
          mensaje: texto,
          lugar,
        });
        // El asesor se entera de inmediato, con el nombre del cliente y lo que escribió.
        await this.notif.enviar(
          [asesor.usuario_id],
          'Un cliente quiere contactarte',
          `${c.nombre} pidió contacto por la propiedad en ${lugar}.${texto ? ` Dice: «${texto.slice(0, 300)}»` : ''} Contáctalo lo antes posible.`,
          'SISTEMA',
          tx,
          ENLACE.interesados,
        );
        // El cliente ve desde el inicio quién es su asesor y cómo localizarlo.
        await this.notif.enviar(
          [usuarioId],
          'Tu asesor es ' + asesor.nombre,
          `${asesor.nombre} atenderá tu solicitud por la propiedad en ${lugar}. Su teléfono: ${asesor.telefono}. La secretaria agendará tu visita y te avisaremos.`,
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
    const [ss, visitas] = await Promise.all([
      this.prisma.solicitud_contacto.findMany({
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
      }),
      this.prisma.visita.findMany({
        where: {
          cliente_id: c.id,
          motivo: 'VISITA_CLIENTE',
          estatus: { in: [...ESTATUS_VISITA_ACTIVA] },
        },
        orderBy: [{ fecha: 'asc' }, { hora: 'asc' }],
      }),
    ]);
    return ss.map((s) => {
      const v = visitas.find((x) => x.propiedad_id === s.propiedad_id);
      return {
        id: s.id,
        fecha: s.fecha,
        estado: estadoSolicitud(s),
        propiedad: s.propiedad,
        // Desde el primer momento el cliente ve a su asesor.
        asesor: s.asesor,
        // La visita que le agendó la Secretaria, si ya existe.
        visita: v
          ? {
              fecha: txtFecha(v.fecha),
              hora: txtHora(v.hora),
              estatus: v.estatus,
            }
          : null,
      };
    });
  }

  // ---------- Gerente de Plaza (supervisa) ----------
  /** Todas las solicitudes de su plaza, con su estado, el semáforo de las que esperan visita y si se pueden reasignar. */
  async solicitudesGerente(usuarioId: number) {
    const g = await this.gerente(usuarioId);
    const plazaIds = g.plaza.map((p) => p.id);
    const [ss, asesores] = await Promise.all([
      this.prisma.solicitud_contacto.findMany({
        where: { propiedad: { plaza_id: { in: plazaIds } } },
        orderBy: { fecha: 'desc' },
        take: 300,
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
    const pares = ss.map((s) => ({
      cliente_id: s.cliente_id,
      propiedad_id: s.propiedad_id,
    }));
    const [visitas, ofertas] = pares.length
      ? await Promise.all([
          this.prisma.visita.findMany({
            where: {
              motivo: 'VISITA_CLIENTE',
              estatus: { in: [...ESTATUS_VISITA_ACTIVA] },
              OR: pares,
            },
            orderBy: [{ fecha: 'asc' }, { hora: 'asc' }],
            include: { asesor: { select: { nombre: true } } },
          }),
          this.prisma.oferta.findMany({
            where: { activa: 1, OR: pares },
            select: { cliente_id: true, propiedad_id: true },
          }),
        ])
      : [[], []];
    const ahora = new Date();
    const lista = ss.map((s) => {
      const v = visitas.find(
        (x) =>
          x.cliente_id === s.cliente_id && x.propiedad_id === s.propiedad_id,
      );
      const conOferta = ofertas.some(
        (o) =>
          o.cliente_id === s.cliente_id && o.propiedad_id === s.propiedad_id,
      );
      const horas = horasDesde(s.fecha, ahora);
      // El semáforo solo importa mientras el cliente espera su visita.
      const espera = s.estatus === 'NUEVA' && !v;
      const noReasignable =
        s.estatus === 'CERRADA'
          ? 'La solicitud está cerrada.'
          : conOferta
            ? 'El cliente tiene una oferta activa: la lleva el asesor de la propiedad.'
            : v
              ? `El cliente ya tiene una visita agendada con ${v.asesor.nombre}: reprográmala o cancélala en la Agenda antes de reasignar.`
              : null;
      return {
        id: s.id,
        fecha: s.fecha,
        mensaje: s.mensaje,
        estatus: s.estatus,
        estado: estadoSolicitud(s),
        cliente: s.cliente,
        asesor: s.asesor,
        propiedad: s.propiedad,
        horas: Math.floor(horas),
        semaforo: espera ? semaforo(horas) : null,
        visita: v
          ? {
              fecha: txtFecha(v.fecha),
              hora: txtHora(v.hora),
              estatus: v.estatus,
            }
          : null,
        tieneOferta: conOferta,
        puedeReasignar: noReasignable === null,
        noReasignable,
      };
    });
    // Primero las que esperan visita (las más antiguas arriba), luego el resto, de la más reciente a la más antigua.
    const esperan = lista
      .filter((s) => s.semaforo)
      .sort((a, b) => +new Date(a.fecha) - +new Date(b.fecha));
    const resto = lista.filter((s) => !s.semaforo);
    return {
      solicitudes: [...esperan, ...resto],
      asesores: asesores.map((a) => ({
        ...a,
        saturado: a.carga_actual >= a.carga_maxima,
      })),
    };
  }

  /** El Gerente reasigna al asesor que atiende a un cliente. Avisa al asesor nuevo, al anterior y al cliente. */
  async reasignar(usuarioId: number, id: number, asesorId: number) {
    const g = await this.gerente(usuarioId);
    const plazaIds = g.plaza.map((p) => p.id);
    return this.prisma.$transaction(async (tx) => {
      const s = await tx.solicitud_contacto.findUnique({
        where: { id },
        include: {
          cliente: { select: { nombre: true, usuario_id: true } },
          asesor: { select: { id: true, usuario_id: true, nombre: true } },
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
      if (s.estatus === 'CERRADA')
        throw new ConflictException('Esta solicitud ya está cerrada.');
      if (asesorId === s.asesor_id)
        throw new ConflictException('Ese asesor ya atiende esta solicitud.');
      const nuevo = await tx.asesor.findUnique({ where: { id: asesorId } });
      if (!nuevo || nuevo.plaza_id !== s.propiedad.plaza_id)
        throw new BadRequestException('Elige un asesor de tu plaza.');

      // La negociación la lleva siempre el asesor de la propiedad (decisión del equipo).
      const oferta = await tx.oferta.findFirst({
        where: {
          cliente_id: s.cliente_id,
          propiedad_id: s.propiedad_id,
          activa: 1,
        },
        select: { id: true },
      });
      if (oferta)
        throw new BadRequestException(
          'Este cliente ya presentó una oferta: la atiende el asesor de la propiedad.',
        );
      // Una visita agendada está en el calendario del asesor actual: no se mueve a ciegas.
      const visita = await tx.visita.findFirst({
        where: {
          cliente_id: s.cliente_id,
          propiedad_id: s.propiedad_id,
          motivo: 'VISITA_CLIENTE',
          estatus: { in: [...ESTATUS_VISITA_ACTIVA] },
        },
        include: { asesor: { select: { nombre: true } } },
      });
      if (visita)
        throw new ConflictException(
          `El cliente ya tiene una visita agendada con ${visita.asesor.nombre}. Reprográmala o cancélala en la Agenda antes de reasignar.`,
        );

      // Condición en el UPDATE: dos reasignaciones simultáneas no avisan dos veces.
      const r = await tx.solicitud_contacto.updateMany({
        where: { id, asesor_id: s.asesor_id },
        data: { asesor_id: nuevo.id },
      });
      if (!r.count)
        throw new ConflictException(
          'La solicitud cambió. Actualiza la pantalla.',
        );

      const lugar = [s.propiedad.colonia, s.propiedad.ciudad]
        .filter(Boolean)
        .join(', ');
      await this.notif.enviar(
        [nuevo.usuario_id],
        'Te asignaron un cliente',
        `El Gerente te asignó a ${s.cliente.nombre}, que pidió información de la propiedad en ${lugar}. Contáctalo lo antes posible.`,
        'SISTEMA',
        tx,
        ENLACE.interesados,
      );
      await this.notif.enviar(
        [s.asesor.usuario_id],
        'Reasignaron a un cliente',
        `El Gerente reasignó a ${s.cliente.nombre} (propiedad en ${lugar}) a ${nuevo.nombre}. Ya no lo atiendes tú.`,
        'SISTEMA',
        tx,
        ENLACE.interesados,
      );
      await this.notif.enviar(
        [s.cliente.usuario_id],
        'Cambió tu asesor',
        `Tu nuevo asesor por la propiedad en ${lugar} es ${nuevo.nombre}. Su teléfono: ${nuevo.telefono}.`,
        'SISTEMA',
        tx,
        ENLACE.miActividad,
      );
      return { ok: true, asesor: nuevo.nombre };
    });
  }

  // ---------- Asesor ----------
  async interesados(usuarioId: number) {
    const a = await this.asesor(usuarioId);
    const ss = await this.prisma.solicitud_contacto.findMany({
      where: { asesor_id: a.id, estatus: { in: ['NUEVA', 'ATENDIDA'] } },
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
    const pares = ss.map((s) => ({
      cliente_id: s.cliente_id,
      propiedad_id: s.propiedad_id,
    }));
    const visitas = pares.length
      ? await this.prisma.visita.findMany({
          where: {
            motivo: 'VISITA_CLIENTE',
            estatus: { in: [...ESTATUS_VISITA_ACTIVA] },
            OR: pares,
          },
          orderBy: [{ fecha: 'asc' }, { hora: 'asc' }],
        })
      : [];
    return ss.map((s) => {
      const v = visitas.find(
        (x) =>
          x.cliente_id === s.cliente_id && x.propiedad_id === s.propiedad_id,
      );
      return {
        id: s.id,
        fecha: s.fecha,
        mensaje: s.mensaje,
        estatus: s.estatus,
        cliente: s.cliente,
        propiedad: s.propiedad,
        visita: v
          ? {
              fecha: txtFecha(v.fecha),
              hora: txtHora(v.hora),
              estatus: v.estatus,
            }
          : null,
      };
    });
  }

  async atender(usuarioId: number, id: number) {
    const a = await this.asesor(usuarioId);
    const r = await this.prisma.solicitud_contacto.updateMany({
      where: { id, asesor_id: a.id, estatus: 'NUEVA' },
      data: { estatus: 'ATENDIDA' },
    });
    if (!r.count) throw new NotFoundException(NO_ENCONTRADA);
    return { ok: true };
  }
}
