import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AlmacenService } from '../archivos/almacen.service';
import { PrismaService } from '../prisma/prisma.service';
import { conReintento } from '../prisma/reintento';
import {
  NOMBRE_DOCUMENTO,
  TIPOS_DOC_OFERTA,
  decisionesPosibles,
  documentosFaltantesOferta,
  necesitaRecordatorioOferta,
  ordenarOfertas,
  respuestasPosibles,
  type DecisionDueno,
} from '../reglas';
import { BitacoraEstatus } from '../servicios/bitacora-estatus.service';
import { ENLACE } from '../servicios/enlaces';
import { ServicioNotificaciones } from '../servicios/notificaciones.service';

type Archivos = Record<string, Express.Multer.File[] | undefined> | undefined;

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
const YA_TIENES =
  'Ya tienes una oferta activa por esta propiedad. Desiste de ella si quieres presentar otra.';

/** DI-09 y DI-10: el Cliente ofrece, el Asesor transmite al Dueño y registra su decisión. */
@Injectable()
export class OfertasService {
  private log = new Logger('Ofertas');
  constructor(
    private prisma: PrismaService,
    private almacen: AlmacenService,
    private notif: ServicioNotificaciones,
    private bitacora: BitacoraEstatus,
  ) {}

  private async cliente(usuarioId: number) {
    const c = await this.prisma.cliente.findUnique({
      where: { usuario_id: usuarioId },
    });
    if (!c)
      throw new ForbiddenException('Tu cuenta no tiene perfil de cliente.');
    return c;
  }
  private async asesor(usuarioId: number) {
    const a = await this.prisma.asesor.findUnique({
      where: { usuario_id: usuarioId },
    });
    if (!a)
      throw new ForbiddenException('Tu cuenta no tiene perfil de asesor.');
    return a;
  }

  /** Usuario del Gerente de la plaza del asesor (para avisarle): el asesor pertenece a la plaza. */
  private async usuarioGerente(
    asesorId: number,
    db: Pick<PrismaService, 'asesor'> = this.prisma,
  ) {
    const a = await db.asesor.findUnique({
      where: { id: asesorId },
      select: {
        plaza: { select: { gerente_plaza: { select: { usuario_id: true } } } },
      },
    });
    return a ? [a.plaza.gerente_plaza.usuario_id] : [];
  }

  /**
   * Pares cliente-propiedad cuya solicitud de contacto ya confirmó el Gerente de Plaza.
   * El asesor solo ve, decide y recibe recordatorios de las ofertas de esos pares.
   */
  private async confirmadas(
    pares: { cliente_id: number; propiedad_id: number }[],
  ) {
    if (!pares.length) return new Set<string>();
    const ss = await this.prisma.solicitud_contacto.findMany({
      where: {
        confirmada_por_gerente: true,
        OR: pares.map((x) => ({
          cliente_id: x.cliente_id,
          propiedad_id: x.propiedad_id,
        })),
      },
      select: { cliente_id: true, propiedad_id: true },
    });
    return new Set(ss.map((s) => `${s.cliente_id}-${s.propiedad_id}`));
  }

  // ---------- DI-09 presentarOferta ----------
  async presentar(
    usuarioId: number,
    propiedadId: number,
    monto: number,
    archivos: Archivos,
  ) {
    const c = await this.cliente(usuarioId);
    const p = await this.prisma.propiedad.findFirst({
      where: { id: propiedadId, estatus: 'PUBLICADA' },
      include: {
        asesor: { select: { id: true, usuario_id: true } },
        plaza: { select: { gerente_id: true } },
      },
    });
    if (!p?.asesor)
      throw new NotFoundException('Esta propiedad ya no recibe ofertas.');
    if (p.dueno_id === c.id)
      throw new ConflictException('Esta propiedad es tuya.');

    const subidos = TIPOS_DOC_OFERTA.filter((t) => archivos?.[t]?.length);
    // RNF-03: la solicitud de renta no se envía con documentos incompletos.
    const faltan = documentosFaltantesOferta(p.tipo_operacion, subidos);
    if (faltan.length)
      throw new BadRequestException(
        `Para enviar tu solicitud faltan: ${faltan.map((t) => NOMBRE_DOCUMENTO[t]).join(', ')}.`,
      );
    const previa = await this.prisma.oferta.findFirst({
      where: { cliente_id: c.id, propiedad_id: p.id, activa: 1 },
    });
    if (previa) throw new ConflictException(YA_TIENES);

    // CU-03/04: SAGI es intermediario. Si el Gerente de Plaza aún no confirmó al asesor para este
    // cliente y esta propiedad, la oferta queda en espera y se le avisa al Gerente; el asesor la ve
    // hasta que el Gerente confirme (ContactoService.confirmar).
    const gerente = p.plaza
      ? await this.prisma.gerente_plaza.findUnique({
          where: { id: p.plaza.gerente_id },
          select: { usuario_id: true },
        })
      : null;

    // Se valida el contenido real de cada archivo antes de guardar nada en la base.
    const guardados: {
      tipo: (typeof TIPOS_DOC_OFERTA)[number];
      nombre: string;
    }[] = [];
    try {
      for (const tipo of subidos) {
        const { nombre } = await this.almacen.guardar(
          'documentos',
          archivos![tipo]![0],
        );
        guardados.push({ tipo, nombre });
      }
      const o = await this.prisma.$transaction(async (tx) => {
        const nueva = await tx.oferta.create({
          data: {
            propiedad_id: p.id,
            cliente_id: c.id,
            tipo: p.tipo_operacion,
            monto,
          },
        });
        for (const g of guardados)
          await tx.documento.create({
            data: {
              oferta_id: nueva.id,
              tipo: g.tipo,
              archivo_url: g.nombre,
              estatus: 'PENDIENTE',
            },
          });
        const lugar = [p.colonia, p.ciudad].filter(Boolean).join(', ');
        const que =
          p.tipo_operacion === 'VENTA'
            ? 'oferta de compra'
            : 'solicitud de renta';

        // Sin solicitud de contacto se crea una, igual que DI-08, para que el Gerente la confirme.
        let solicitud = await tx.solicitud_contacto.findUnique({
          where: {
            cliente_id_propiedad_id: { cliente_id: c.id, propiedad_id: p.id },
          },
          select: { confirmada_por_gerente: true },
        });
        if (!solicitud)
          solicitud = await tx.solicitud_contacto.create({
            data: {
              cliente_id: c.id,
              propiedad_id: p.id,
              asesor_id: p.asesor!.id,
              mensaje: `Presentó una ${que} por ${dinero(monto)}.`,
              // Sin gerente de plaza no hay a quién pedir confirmación: va directo al asesor.
              confirmada_por_gerente: !gerente,
              fecha_confirmacion: gerente ? null : new Date(),
            },
            select: { confirmada_por_gerente: true },
          });

        // RF-18: al dueño no se le avisa aquí; su asesor le transmite la oferta.
        if (solicitud.confirmada_por_gerente) {
          await this.notif.enviar(
            [p.asesor!.usuario_id],
            'Nueva oferta',
            `${c.nombre} presentó una ${que} por ${dinero(monto)} para la propiedad en ${lugar}. Transmítela al dueño.`,
            'SISTEMA',
            tx,
            ENLACE.ofertas,
          );
          await this.notif.enviar(
            [usuarioId],
            'Recibimos tu oferta',
            `Enviamos tu ${que} por ${dinero(monto)}. Te avisaremos cuando el dueño responda.`,
            'SISTEMA',
            tx,
            ENLACE.miActividad,
          );
        } else {
          await this.notif.enviar(
            [gerente!.usuario_id],
            'Nueva oferta por asignar',
            `${c.nombre} presentó una ${que} por ${dinero(monto)} para la propiedad en ${lugar}. Confirma al asesor en Solicitudes para que la presente al dueño.`,
            'SISTEMA',
            tx,
            ENLACE.solicitudes,
          );
          await this.notif.enviar(
            [usuarioId],
            'Recibimos tu oferta',
            `Enviamos tu ${que} por ${dinero(monto)}. En cuanto te asignemos un asesor te avisaremos con sus datos; él se la presentará al dueño.`,
            'SISTEMA',
            tx,
            ENLACE.miActividad,
          );
        }
        return nueva;
      });
      return { id: o.id };
    } catch (e) {
      // Nada queda a medias: si falló, se borran los archivos ya guardados.
      await Promise.all(
        guardados.map((g) => this.almacen.borrar('documentos', g.nombre)),
      );
      if ((e as { code?: string }).code === 'P2002')
        throw new ConflictException(YA_TIENES);
      throw e;
    }
  }

  async mias(usuarioId: number) {
    const c = await this.cliente(usuarioId);
    const os = await this.prisma.oferta.findMany({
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
        operacion: { select: { estatus: true } },
      },
    });
    return os.map((o) => ({
      id: o.id,
      fecha: o.fecha,
      tipo: o.tipo,
      estatus: o.estatus,
      monto: num(o.monto),
      monto_contraoferta: num(o.monto_contraoferta),
      propiedad: o.propiedad,
      operacion: o.operacion?.estatus ?? null,
      acciones:
        o.operacion?.estatus === 'FORMALIZADA'
          ? []
          : respuestasPosibles(o.estatus),
    }));
  }

  // ---------- Cliente responde (contraoferta, mejora o desistimiento) ----------
  responder(
    usuarioId: number,
    id: number,
    accion: 'ACEPTAR' | 'MEJORAR' | 'DESISTIR',
    monto?: number,
  ) {
    return conReintento(() =>
      this.responderUnaVez(usuarioId, id, accion, monto),
    );
  }

  private async responderUnaVez(
    usuarioId: number,
    id: number,
    accion: 'ACEPTAR' | 'MEJORAR' | 'DESISTIR',
    monto?: number,
  ) {
    const c = await this.cliente(usuarioId);
    const o = await this.prisma.oferta.findFirst({
      where: { id, cliente_id: c.id },
      include: {
        propiedad: {
          select: {
            id: true,
            direccion: true,
            colonia: true,
            ciudad: true,
            asesor_id: true,
            asesor: { select: { usuario_id: true } },
            cliente: { select: { usuario_id: true } },
          },
        },
        operacion: { select: { id: true, estatus: true } },
      },
    });
    if (!o) throw new NotFoundException('No encontramos esa oferta.');
    if (o.operacion?.estatus === 'FORMALIZADA')
      throw new ConflictException('La operación ya fue formalizada.');
    if (!respuestasPosibles(o.estatus).includes(accion))
      throw new ConflictException(
        'Esta oferta ya no admite esa acción. Actualiza la pantalla.',
      );
    const lugar = [o.propiedad.colonia, o.propiedad.ciudad]
      .filter(Boolean)
      .join(', ');
    const avisoAsesor = o.propiedad.asesor
      ? [o.propiedad.asesor.usuario_id]
      : [];

    try {
      return await this.prisma.$transaction(async (tx) => {
        if (accion === 'MEJORAR') {
          if (!monto) throw new BadRequestException('Escribe tu nuevo monto.');
          // Reinicia el ciclo de negociación (RF-18): vuelve a quedar pendiente de respuesta.
          const r = await tx.oferta.updateMany({
            where: { id, estatus: 'CONTRAOFERTA' },
            data: {
              estatus: 'PENDIENTE',
              monto,
              monto_contraoferta: null,
              fecha: new Date(),
              fecha_ultimo_recordatorio: null,
            },
          });
          if (!r.count)
            throw new ConflictException(
              'La oferta cambió. Actualiza la pantalla.',
            );
          await this.notif.enviar(
            avisoAsesor,
            'El cliente mejoró su oferta',
            `Nueva oferta por ${dinero(monto)} para la propiedad en ${lugar}. Transmítela al dueño.`,
            'SISTEMA',
            tx,
            ENLACE.ofertas,
          );
          return { ok: true };
        }

        if (accion === 'ACEPTAR') {
          // El cliente acepta la contraoferta del Dueño: ese monto es el pactado.
          const r = await tx.oferta.updateMany({
            where: { id, estatus: 'CONTRAOFERTA' },
            data: { estatus: 'ACEPTADA', monto: o.monto_contraoferta! },
          });
          if (!r.count)
            throw new ConflictException(
              'La oferta cambió. Actualiza la pantalla.',
            );
          await this.ponerEnNegociacion(
            tx,
            o.propiedad.id,
            usuarioId,
            'El cliente aceptó la contraoferta',
          );
          await this.notif.enviarA(
            [
              { ids: avisoAsesor, enlace: ENLACE.ofertas },
              {
                ids: [o.propiedad.cliente.usuario_id],
                enlace: ENLACE.misPropiedades,
              },
            ],
            'Contraoferta aceptada',
            `El cliente aceptó la contraoferta de ${dinero(num(o.monto_contraoferta))} por la propiedad en ${lugar}. Sigue la formalización.`,
            'SISTEMA',
            tx,
          );
          return { ok: true };
        }

        // DESISTIR: la propiedad regresa a PUBLICADA y se cancela la operación en curso.
        const r = await tx.oferta.updateMany({
          where: {
            id,
            estatus: { in: ['PENDIENTE', 'CONTRAOFERTA', 'ACEPTADA'] },
          },
          data: { estatus: 'DESISTIDA' },
        });
        if (!r.count)
          throw new ConflictException(
            'La oferta cambió. Actualiza la pantalla.',
          );
        if (o.estatus === 'ACEPTADA') {
          await this.regresarAPublicada(
            tx,
            o.propiedad.id,
            usuarioId,
            'El cliente desistió de la oferta',
          );
          if (o.operacion)
            await tx.operacion.updateMany({
              where: {
                id: o.operacion.id,
                estatus: { in: ['EN_PROCESO', 'POSPUESTA'] },
              },
              data: {
                estatus: 'CANCELADA',
                motivo_cancelacion: 'El cliente desistió de la oferta',
              },
            });
        }
        const gerente = o.propiedad.asesor_id
          ? await this.usuarioGerente(o.propiedad.asesor_id, tx)
          : [];
        await this.notif.enviarA(
          [
            { ids: avisoAsesor, enlace: ENLACE.ofertas },
            { ids: gerente, enlace: ENLACE.gerentePropiedad(o.propiedad.id) },
            {
              ids: [o.propiedad.cliente.usuario_id],
              enlace: ENLACE.misPropiedades,
            },
          ],
          'El cliente desistió de su oferta',
          `La oferta por la propiedad en ${lugar} fue retirada${o.estatus === 'ACEPTADA' ? '; la propiedad vuelve a estar publicada' : ''}.`,
          'SISTEMA',
          tx,
        );
        return { ok: true };
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002')
        throw new ConflictException(
          'Esta propiedad ya tiene otra oferta aceptada.',
        );
      throw e;
    }
  }

  private async ponerEnNegociacion(
    tx: Prisma.TransactionClient,
    propiedadId: number,
    usuarioId: number,
    motivo: string,
  ) {
    // Condición en el UPDATE: dos aceptaciones simultáneas no pasan ambas.
    const r = await tx.propiedad.updateMany({
      where: { id: propiedadId, estatus: 'PUBLICADA' },
      data: { estatus: 'EN_NEGOCIACION' },
    });
    if (!r.count)
      throw new ConflictException(
        'Esta propiedad ya tiene una oferta aceptada o dejó de estar publicada.',
      );
    await this.bitacora.registrar(
      propiedadId,
      usuarioId,
      'PUBLICADA',
      'EN_NEGOCIACION',
      motivo,
      tx,
    );
  }

  private async regresarAPublicada(
    tx: Prisma.TransactionClient,
    propiedadId: number,
    usuarioId: number,
    motivo: string,
  ) {
    const r = await tx.propiedad.updateMany({
      where: { id: propiedadId, estatus: 'EN_NEGOCIACION' },
      data: { estatus: 'PUBLICADA' },
    });
    if (r.count)
      await this.bitacora.registrar(
        propiedadId,
        usuarioId,
        'EN_NEGOCIACION',
        'PUBLICADA',
        motivo,
        tx,
      );
  }

  // ---------- RF-17 listado para el Asesor (IU-10) ----------
  async delAsesor(usuarioId: number) {
    const a = await this.asesor(usuarioId);
    const props = await this.prisma.propiedad.findMany({
      where: {
        asesor_id: a.id,
        oferta: {
          some: { estatus: { in: ['PENDIENTE', 'CONTRAOFERTA', 'ACEPTADA'] } },
        },
      },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        direccion: true,
        colonia: true,
        ciudad: true,
        tipo_operacion: true,
        estatus: true,
        precio: true,
        monto_renta: true,
        oferta: {
          where: { estatus: { in: ['PENDIENTE', 'CONTRAOFERTA', 'ACEPTADA'] } },
          include: {
            cliente: { select: { nombre: true, telefono: true, correo: true } },
            documento: { select: { id: true, tipo: true } },
            operacion: { select: { id: true, estatus: true } },
          },
        },
      },
    });
    const ok = await this.confirmadas(
      props.flatMap((p) =>
        p.oferta.map((o) => ({ cliente_id: o.cliente_id, propiedad_id: p.id })),
      ),
    );
    return props
      .map((p) => ({
        ...p,
        oferta: p.oferta.filter((o) => ok.has(`${o.cliente_id}-${p.id}`)),
      }))
      .filter((p) => p.oferta.length)
      .map((p) => ({
        propiedad: {
          id: p.id,
          direccion: p.direccion,
          colonia: p.colonia,
          ciudad: p.ciudad,
          tipo_operacion: p.tipo_operacion,
          estatus: p.estatus,
          precio: num(p.precio),
          monto_renta: num(p.monto_renta),
        },
        ofertas: ordenarOfertas(
          p.oferta.map((o) => ({ ...o, monto: Number(o.monto) })),
        ).map((o) => ({
          id: o.id,
          fecha: o.fecha,
          estatus: o.estatus,
          monto: o.monto,
          monto_contraoferta: num(o.monto_contraoferta),
          cliente: o.cliente,
          documentos: o.documento.map((d) => ({
            id: d.id,
            tipo: d.tipo,
            nombre: NOMBRE_DOCUMENTO[d.tipo] ?? d.tipo,
          })),
          operacion: o.operacion,
          // Con otra oferta ya aceptada, aceptar esta se bloquea: el motivo se muestra en pantalla.
          decisiones:
            p.estatus === 'PUBLICADA' || o.estatus !== 'PENDIENTE'
              ? decisionesPosibles(o.estatus)
              : decisionesPosibles(o.estatus).filter((d) => d !== 'ACEPTAR'),
        })),
      }));
  }

  // ---------- DI-10 registrarDecision ----------
  decidir(
    usuarioId: number,
    id: number,
    decision: DecisionDueno,
    montoContra?: number,
  ) {
    return conReintento(() =>
      this.decidirUnaVez(usuarioId, id, decision, montoContra),
    );
  }

  private async decidirUnaVez(
    usuarioId: number,
    id: number,
    decision: DecisionDueno,
    montoContra?: number,
  ) {
    const a = await this.asesor(usuarioId);
    const o = await this.prisma.oferta.findFirst({
      where: { id, propiedad: { asesor_id: a.id } },
      include: {
        propiedad: {
          select: {
            id: true,
            colonia: true,
            ciudad: true,
            cliente: { select: { usuario_id: true } },
          },
        },
        cliente: { select: { usuario_id: true } },
      },
    });
    if (
      !o ||
      !(await this.confirmadas([o])).has(`${o.cliente_id}-${o.propiedad_id}`)
    )
      throw new NotFoundException('No encontramos esa oferta.');
    if (!decisionesPosibles(o.estatus).includes(decision))
      throw new ConflictException(
        'Esta oferta ya no admite esa decisión. Actualiza la pantalla.',
      );
    if (decision === 'CONTRAOFERTA' && !montoContra)
      throw new BadRequestException('Escribe el monto de la contraoferta.');
    const lugar = [o.propiedad.colonia, o.propiedad.ciudad]
      .filter(Boolean)
      .join(', ');

    try {
      await this.prisma.$transaction(async (tx) => {
        if (decision === 'ACEPTAR') {
          const r = await tx.oferta.updateMany({
            where: { id, estatus: 'PENDIENTE' },
            data: { estatus: 'ACEPTADA' },
          });
          if (!r.count)
            throw new ConflictException(
              'La oferta cambió. Actualiza la pantalla.',
            );
          await this.ponerEnNegociacion(
            tx,
            o.propiedad.id,
            usuarioId,
            `Oferta aceptada por ${dinero(num(o.monto))}`,
          );
          await this.notif.enviar(
            [o.cliente.usuario_id],
            '¡Tu oferta fue aceptada!',
            `El dueño aceptó tu oferta de ${dinero(num(o.monto))} por la propiedad en ${lugar}. Tu asesor te guiará en la formalización.`,
            'SISTEMA',
            tx,
            ENLACE.miActividad,
          );
        } else if (decision === 'RECHAZAR') {
          const r = await tx.oferta.updateMany({
            where: { id, estatus: { in: ['PENDIENTE', 'CONTRAOFERTA'] } },
            data: { estatus: 'RECHAZADA' },
          });
          if (!r.count)
            throw new ConflictException(
              'La oferta cambió. Actualiza la pantalla.',
            );
          await this.notif.enviar(
            [o.cliente.usuario_id],
            'Tu oferta no fue aceptada',
            `El dueño no aceptó tu oferta por la propiedad en ${lugar}. La propiedad sigue disponible: puedes presentar otra.`,
            'SISTEMA',
            tx,
            ENLACE.miActividad,
          );
        } else {
          const r = await tx.oferta.updateMany({
            where: { id, estatus: 'PENDIENTE' },
            data: { estatus: 'CONTRAOFERTA', monto_contraoferta: montoContra },
          });
          if (!r.count)
            throw new ConflictException(
              'La oferta cambió. Actualiza la pantalla.',
            );
          await this.notif.enviar(
            [o.cliente.usuario_id],
            'El dueño te hizo una contraoferta',
            `Para la propiedad en ${lugar} el dueño propone ${dinero(montoContra!)}. Puedes aceptarla, mejorar tu oferta o desistir.`,
            'SISTEMA',
            tx,
            ENLACE.miActividad,
          );
        }
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002')
        throw new ConflictException(
          'Esta propiedad ya tiene otra oferta aceptada.',
        );
      throw e;
    }
    return { ok: true };
  }

  // ---------- Ext. 10a: recordatorio al Asesor (cron) ----------
  async recordarOfertas(ahora = new Date()) {
    const candidatas = await this.prisma.oferta.findMany({
      where: { estatus: 'PENDIENTE' },
      include: {
        propiedad: {
          select: {
            colonia: true,
            ciudad: true,
            asesor: { select: { usuario_id: true } },
          },
        },
      },
    });
    const ok = await this.confirmadas(candidatas);
    let n = 0;
    for (const o of candidatas) {
      if (
        !o.propiedad.asesor ||
        // Mientras el Gerente no confirme, la oferta no es del asesor todavía.
        !ok.has(`${o.cliente_id}-${o.propiedad_id}`) ||
        !necesitaRecordatorioOferta(
          {
            estatus: o.estatus,
            fecha: o.fecha,
            ultimoRecordatorio: o.fecha_ultimo_recordatorio,
          },
          ahora,
        )
      )
        continue;
      await this.notif.enviar(
        [o.propiedad.asesor.usuario_id],
        'Oferta sin respuesta del dueño',
        `La oferta de ${dinero(num(o.monto))} por la propiedad en ${[o.propiedad.colonia, o.propiedad.ciudad].filter(Boolean).join(', ')} sigue pendiente. Da seguimiento al dueño.`,
        'SISTEMA',
        undefined,
        ENLACE.ofertas,
      );
      await this.prisma.oferta.update({
        where: { id: o.id },
        data: { fecha_ultimo_recordatorio: ahora },
      });
      n++;
    }
    if (n) this.log.log(`${n} recordatorio(s) de oferta`);
    return n;
  }
}
