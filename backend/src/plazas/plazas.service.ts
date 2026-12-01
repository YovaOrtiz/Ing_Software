import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  type CoberturaPlaza,
  horasDesde,
  mensajeSinPlaza,
  motivoRechazoSinPlaza,
  textoCoberturaPlazas,
} from '../reglas';
import { BitacoraEstatus } from '../servicios/bitacora-estatus.service';
import { ENLACE } from '../servicios/enlaces';
import { ServicioNotificaciones } from '../servicios/notificaciones.service';

const NO_ENCONTRADA = 'No encontramos esa propiedad.';
const num = (d: { toString(): string } | null | undefined) =>
  d == null ? null : Number(d.toString());

/**
 * Gerencia Comercial responde las solicitudes de propiedades en ciudades donde SAGI no tiene plaza:
 * las rechaza (con el aviso al dueño) o las asigna a una plaza existente (si solo escribió mal la ciudad).
 */
@Injectable()
export class PlazasService {
  constructor(
    private prisma: PrismaService,
    private notif: ServicioNotificaciones,
    private bitacora: BitacoraEstatus,
  ) {}

  /** Dónde tenemos plaza y el rango de precios de venta y de renta publicados en cada una. */
  async cobertura(): Promise<CoberturaPlaza[]> {
    const [plazas, grupos] = await Promise.all([
      this.prisma.plaza.findMany({ orderBy: { ciudad: 'asc' } }),
      this.prisma.propiedad.groupBy({
        by: ['plaza_id', 'tipo_operacion'],
        where: { estatus: 'PUBLICADA', plaza_id: { not: null } },
        _min: { precio: true, monto_renta: true },
        _max: { precio: true, monto_renta: true },
        _count: { _all: true },
      }),
    ]);
    return plazas.map((pl) => {
      const g = (op: 'VENTA' | 'RENTA') =>
        grupos.find((x) => x.plaza_id === pl.id && x.tipo_operacion === op);
      const rango = (op: 'VENTA' | 'RENTA') => {
        const x = g(op);
        const campo = op === 'VENTA' ? 'precio' : 'monto_renta';
        const desde = num(x?._min[campo]);
        const hasta = num(x?._max[campo]);
        return x && desde != null && hasta != null
          ? { desde, hasta, total: x._count._all }
          : null;
      };
      return {
        ciudad: pl.ciudad,
        nombre: pl.nombre,
        venta: rango('VENTA'),
        renta: rango('RENTA'),
      };
    });
  }

  /** Texto «Culiacán (ventas de … a …) y Mazatlán» para mostrar al dueño. */
  async textoCobertura() {
    return textoCoberturaPlazas(await this.cobertura());
  }

  /** Solicitudes sin plaza por atender, con el mensaje exacto que recibiría el dueño si se rechazan. */
  async pendientes() {
    const [props, plazas, cobertura] = await Promise.all([
      this.prisma.propiedad.findMany({
        where: { plaza_id: null, estatus: 'REGISTRADA' },
        orderBy: { fecha_registro: 'asc' },
        include: {
          cliente: { select: { nombre: true, telefono: true, correo: true } },
        },
      }),
      this.prisma.plaza.findMany({ orderBy: { ciudad: 'asc' } }),
      this.cobertura(),
    ]);
    const ahora = new Date();
    return {
      plazas: plazas.map((p) => ({
        id: p.id,
        nombre: p.nombre,
        ciudad: p.ciudad,
      })),
      cobertura: textoCoberturaPlazas(cobertura),
      solicitudes: props.map(({ cliente, ...p }) => ({
        id: p.id,
        direccion: p.direccion,
        colonia: p.colonia,
        ciudad: p.ciudad,
        tipo_inmueble: p.tipo_inmueble,
        tipo_operacion: p.tipo_operacion,
        con_administracion: p.con_administracion,
        fecha_registro: p.fecha_registro,
        horas: Math.floor(horasDesde(p.fecha_registro, ahora)),
        dueno: cliente,
        mensaje: mensajeSinPlaza({
          ciudad: p.ciudad,
          direccion: p.direccion,
          cobertura,
        }),
      })),
    };
  }

  /** Rechaza la solicitud: queda «Rechazada» y el dueño recibe el aviso con dónde sí hay plaza. */
  async rechazar(usuarioId: number, id: number, nota?: string) {
    const cobertura = await this.cobertura();
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.propiedad.findUnique({
        where: { id },
        include: { cliente: { select: { usuario_id: true } } },
      });
      if (!p) throw new NotFoundException(NO_ENCONTRADA);
      // La condición va en el UPDATE: si dos personas responden a la vez, solo una gana.
      const r = await tx.propiedad.updateMany({
        where: { id, estatus: 'REGISTRADA', plaza_id: null },
        data: { estatus: 'RECHAZADA', escalada_en: null },
      });
      if (!r.count) throw new ConflictException(this.yaAtendida(p));
      await this.bitacora.registrar(
        id,
        usuarioId,
        'REGISTRADA',
        'RECHAZADA',
        motivoRechazoSinPlaza(p.ciudad),
        tx,
      );
      await this.notif.enviar(
        [p.cliente.usuario_id],
        'Tu propiedad no está disponible',
        mensajeSinPlaza({
          ciudad: p.ciudad,
          direccion: p.direccion,
          cobertura,
          nota,
        }),
        'SISTEMA',
        tx,
        ENLACE.misPropiedades,
      );
      return { ok: true };
    });
  }

  /** La ciudad estaba mal escrita: se asigna a una plaza existente y le toca a su gerente. */
  async asignar(usuarioId: number, id: number, plazaId: number) {
    const plaza = await this.prisma.plaza.findUnique({
      where: { id: plazaId },
      include: { gerente_plaza: { select: { usuario_id: true } } },
    });
    if (!plaza) throw new BadRequestException('Elige una plaza válida.');
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.propiedad.findUnique({
        where: { id },
        include: { cliente: { select: { usuario_id: true } } },
      });
      if (!p) throw new NotFoundException(NO_ENCONTRADA);
      const r = await tx.propiedad.updateMany({
        where: { id, estatus: 'REGISTRADA', plaza_id: null },
        data: { plaza_id: plaza.id, ciudad: plaza.ciudad, escalada_en: null },
      });
      if (!r.count) throw new ConflictException(this.yaAtendida(p));
      await this.bitacora.registrar(
        id,
        usuarioId,
        'REGISTRADA',
        'REGISTRADA',
        `Gerencia Comercial la asignó a ${plaza.nombre}`,
        tx,
      );
      const accion = p.tipo_operacion === 'VENTA' ? 'venta' : 'renta';
      await this.notif.enviar(
        [plaza.gerente_plaza.usuario_id],
        'Nueva propiedad por asignar',
        `Gerencia Comercial te asignó una propiedad en ${accion} en ${plaza.ciudad} que esperaba plaza: ${p.direccion}. Asígnale un asesor.`,
        'SISTEMA',
        tx,
        ENLACE.gerentePropiedad(id),
      );
      await this.notif.enviar(
        [p.cliente.usuario_id],
        'Ya atendemos tu propiedad',
        `Tu propiedad en ${p.direccion} pertenece a ${plaza.nombre}. Pronto le asignaremos un asesor y se pondrá en contacto contigo.`,
        'SISTEMA',
        tx,
        ENLACE.misPropiedades,
      );
      return { ok: true };
    });
  }

  private yaAtendida(p: { plaza_id: number | null }) {
    return p.plaza_id
      ? 'Esta propiedad ya tiene plaza: la atiende el gerente de su plaza.'
      : 'Esta solicitud ya fue atendida.';
  }
}
