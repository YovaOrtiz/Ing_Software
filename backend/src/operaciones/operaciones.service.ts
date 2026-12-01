import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AlmacenService } from '../archivos/almacen.service';
import { PrismaService } from '../prisma/prisma.service';
import { conReintento } from '../prisma/reintento';
import { RentasService } from '../rentas/rentas.service';
import {
  DOCS_EXPEDIENTE_REQUERIDOS,
  NOMBRE_DOCUMENTO,
  ahoraLocal,
  bloqueosFormalizacion,
  calcularComisiones,
  evaluarDocumentacion,
  type DocResumen,
} from '../reglas';
import { BitacoraEstatus } from '../servicios/bitacora-estatus.service';
import { ENLACE } from '../servicios/enlaces';
import { ServicioNotificaciones } from '../servicios/notificaciones.service';
import type { ComisionConfigDto, IniciarOperacionDto } from './dto';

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
const aFecha = (f: string) => new Date(`${f}T00:00:00.000Z`);
const valida = (f: string) =>
  !Number.isNaN(aFecha(f).getTime()) &&
  aFecha(f).toISOString().slice(0, 10) === f;
const NO_ENCONTRADA = 'No encontramos esa operación.';
const ABIERTAS = ['EN_PROCESO', 'POSPUESTA'] as const;

/** DI-11: expediente, formalización ante Notario, comisiones y cierre (RF-19, RF-20). */
@Injectable()
export class OperacionesService {
  constructor(
    private prisma: PrismaService,
    private almacen: AlmacenService,
    private notif: ServicioNotificaciones,
    private bitacora: BitacoraEstatus,
    private rentas: RentasService,
  ) {}

  private async asesor(usuarioId: number) {
    const a = await this.prisma.asesor.findUnique({
      where: { usuario_id: usuarioId },
    });
    if (!a)
      throw new ForbiddenException('Tu cuenta no tiene perfil de asesor.');
    return a;
  }

  /** Operación del Asesor; si es de otro, responde como si no existiera. */
  private async propia(usuarioId: number, id: number) {
    const a = await this.asesor(usuarioId);
    const op = await this.prisma.operacion.findFirst({
      where: { id, asesor_id: a.id },
      include: {
        oferta: { include: { cliente: true } },
        propiedad: { include: { cliente: true } },
        notario: true,
        operacion_venta: {
          include: {
            solicitud_credito: {
              orderBy: { id: 'desc' },
              include: { institucion_financiera: true },
            },
          },
        },
        operacion_arrendamiento: true,
        comision: true,
        documento: { orderBy: { id: 'asc' } },
        asesor: {
          select: {
            plaza: {
              select: { gerente_plaza: { select: { usuario_id: true } } },
            },
          },
        },
      },
    });
    if (!op) throw new NotFoundException(NO_ENCONTRADA);
    return op;
  }

  /** Estado del crédito para decidir si la venta se puede formalizar (RF-21). */
  private credito(op: Awaited<ReturnType<OperacionesService['propia']>>) {
    return {
      ultimo: op.operacion_venta?.solicitud_credito[0]?.estatus ?? null,
      contado: op.operacion_venta?.pago_contado ?? false,
    };
  }

  private partes(op: Awaited<ReturnType<OperacionesService['propia']>>) {
    return {
      gerente: [op.asesor.plaza.gerente_plaza.usuario_id],
      cliente: [op.oferta.cliente.usuario_id],
      dueno: [op.propiedad.cliente.usuario_id],
      lugar: [op.propiedad.colonia, op.propiedad.ciudad]
        .filter(Boolean)
        .join(', '),
    };
  }

  notarios() {
    return this.prisma.notario.findMany({
      orderBy: [{ tipo: 'asc' }, { nombre: 'asc' }],
      select: { id: true, nombre: true, tipo: true, telefono: true },
    });
  }

  // ---------- Inicio de la formalización ----------
  async iniciar(usuarioId: number, ofertaId: number, d: IniciarOperacionDto) {
    const a = await this.asesor(usuarioId);
    const o = await this.prisma.oferta.findFirst({
      where: { id: ofertaId, propiedad: { asesor_id: a.id } },
      include: { propiedad: true, operacion: { select: { id: true } } },
    });
    if (!o) throw new NotFoundException('No encontramos esa oferta.');
    if (o.estatus !== 'ACEPTADA')
      throw new ConflictException(
        'Solo se formaliza una oferta que el dueño aceptó.',
      );
    if (o.operacion)
      throw new ConflictException(
        'Esta oferta ya tiene una operación en curso.',
      );
    if (!d.notarioId && !d.notarioNuevo)
      throw new BadRequestException(
        'Elige el notario que formalizará la operación.',
      );

    const esRenta = o.tipo === 'RENTA';
    if (esRenta) {
      if (!d.fecha_inicio || !valida(d.fecha_inicio))
        throw new BadRequestException('Elige la fecha de inicio del contrato.');
      if (!d.plazo_meses)
        throw new BadRequestException(
          'Escribe el plazo del contrato en meses.',
        );
    }

    try {
      const op = await this.prisma.$transaction(async (tx) => {
        let notarioId = d.notarioId;
        if (notarioId) {
          if (!(await tx.notario.findUnique({ where: { id: notarioId } })))
            throw new BadRequestException('Ese notario no existe.');
        } else {
          // Notario aportado por las partes: se registra como APORTADO.
          const n = await tx.notario.create({
            data: {
              nombre: d.notarioNuevo!.nombre.trim(),
              telefono: d.notarioNuevo!.telefono?.trim() || null,
              tipo: 'APORTADO',
            },
          });
          notarioId = n.id;
        }
        const nueva = await tx.operacion.create({
          data: {
            oferta_id: o.id,
            propiedad_id: o.propiedad_id,
            asesor_id: a.id,
            notario_id: notarioId,
            tipo: esRenta ? 'ARRENDAMIENTO' : 'VENTA',
          },
        });
        if (esRenta)
          await tx.operacion_arrendamiento.create({
            data: {
              operacion_id: nueva.id,
              fecha_inicio: aFecha(d.fecha_inicio!),
              monto_renta: o.monto,
              plazo_meses: d.plazo_meses!,
              deposito: d.deposito ?? null,
              con_administracion: o.propiedad.con_administracion,
            },
          });
        else
          await tx.operacion_venta.create({
            data: { operacion_id: nueva.id, precio_pactado: o.monto },
          });
        return nueva;
      });
      return { id: op.id };
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002')
        throw new ConflictException(
          'Esta oferta ya tiene una operación en curso.',
        );
      throw e;
    }
  }

  // ---------- Ficha (IU-11) ----------
  async ficha(usuarioId: number, id: number) {
    const op = await this.propia(usuarioId, id);
    const docs: DocResumen[] = op.documento.map((x) => ({
      id: x.id,
      tipo: x.tipo,
      estatus: x.estatus,
    }));
    return {
      id: op.id,
      tipo: op.tipo,
      estatus: op.estatus,
      fecha_firma: op.fecha_firma,
      motivo_posposicion: op.motivo_posposicion,
      motivo_cancelacion: op.motivo_cancelacion,
      notario: op.notario,
      propiedad: {
        id: op.propiedad.id,
        direccion: op.propiedad.direccion,
        colonia: op.propiedad.colonia,
        ciudad: op.propiedad.ciudad,
        estatus: op.propiedad.estatus,
      },
      dueno: {
        nombre: op.propiedad.cliente.nombre,
        telefono: op.propiedad.cliente.telefono,
      },
      cliente: {
        nombre: op.oferta.cliente.nombre,
        telefono: op.oferta.cliente.telefono,
      },
      monto: num(
        op.operacion_venta?.precio_pactado ??
          op.operacion_arrendamiento?.monto_renta,
      ),
      arrendamiento: op.operacion_arrendamiento
        ? {
            fecha_inicio: op.operacion_arrendamiento.fecha_inicio,
            plazo_meses: op.operacion_arrendamiento.plazo_meses,
            deposito: num(op.operacion_arrendamiento.deposito),
            con_administracion: op.operacion_arrendamiento.con_administracion,
          }
        : null,
      documentos: op.documento.map((x) => ({
        id: x.id,
        tipo: x.tipo,
        nombre: NOMBRE_DOCUMENTO[x.tipo] ?? x.tipo,
        estatus: x.estatus,
        observaciones: x.observaciones,
      })),
      evaluacion: evaluarDocumentacion(docs, DOCS_EXPEDIENTE_REQUERIDOS),
      bloqueos: bloqueosFormalizacion({
        estatus: op.estatus,
        docs,
        credito: this.credito(op),
      }),
      creditos: (op.operacion_venta?.solicitud_credito ?? []).map((c) => ({
        id: c.id,
        institucion: c.institucion_financiera.nombre,
        monto: num(c.monto),
        estatus: c.estatus,
        folio: c.folio_externo,
        requiere_coacreditado: c.requiere_coacreditado,
        fecha_envio: c.fecha_envio,
      })),
      pago_contado: op.operacion_venta?.pago_contado ?? false,
      pagos:
        op.operacion_arrendamiento?.con_administracion &&
        op.estatus === 'FORMALIZADA'
          ? await this.rentas.calendario(op.id)
          : [],
      comisiones: op.comision.map((c) => ({
        beneficiario: c.beneficiario,
        porcentaje: num(c.porcentaje),
        monto: num(c.monto),
      })),
    };
  }

  // ---------- Expediente legal (RF-19) ----------
  async subirDocumento(
    usuarioId: number,
    id: number,
    tipo: 'CONTRATO' | 'IDENTIFICACION' | 'OTRO',
    archivo: Express.Multer.File | undefined,
  ) {
    const op = await this.propia(usuarioId, id);
    if (op.estatus !== 'EN_PROCESO')
      throw new ConflictException('Esta operación ya no admite documentos.');
    const { nombre } = await this.almacen.guardar('documentos', archivo);
    const d = await this.prisma.documento.create({
      data: {
        operacion_id: id,
        tipo,
        archivo_url: nombre,
        estatus: 'PENDIENTE',
      },
    });
    const legal = await this.notif.idsPorRol('AREA_LEGAL');
    await this.notif.enviar(
      legal,
      'Documento de expediente por revisar',
      `${NOMBRE_DOCUMENTO[tipo]} de la operación en ${op.propiedad.direccion}, ${op.propiedad.ciudad}.`,
      'SISTEMA',
      undefined,
      ENLACE.legal(op.propiedad_id),
    );
    return { id: d.id };
  }

  // ---------- DI-11 formalizarOperacion ----------
  formalizar(usuarioId: number, id: number, fechaFirma: string) {
    return conReintento(() => this.formalizarUnaVez(usuarioId, id, fechaFirma));
  }

  private async formalizarUnaVez(
    usuarioId: number,
    id: number,
    fechaFirma: string,
  ) {
    const op = await this.propia(usuarioId, id);
    const docs: DocResumen[] = op.documento.map((x) => ({
      id: x.id,
      tipo: x.tipo,
      estatus: x.estatus,
    }));
    const bloqueos = bloqueosFormalizacion({
      estatus: op.estatus,
      docs,
      credito: this.credito(op),
    });
    if (bloqueos.length)
      throw new ConflictException({
        message: 'Todavía no se puede formalizar.',
        bloqueos,
      });
    if (!valida(fechaFirma))
      throw new BadRequestException('Elige una fecha de firma válida.');
    const hoy = ahoraLocal().fecha;
    const limite = new Date(aFecha(hoy).getTime() + 366 * 864e5)
      .toISOString()
      .slice(0, 10);
    if (fechaFirma > limite)
      throw new BadRequestException(
        'La fecha de firma no puede ser más de un año adelante.',
      );

    const config = await this.prisma.configuracion_comision.findFirst({
      where: { vigente_desde: { lte: aFecha(hoy) } },
      orderBy: [{ vigente_desde: 'desc' }, { id: 'desc' }],
    });
    if (!config)
      throw new ConflictException(
        'Aún no hay porcentajes de comisión configurados. Avisa a Gerencia Comercial.',
      );
    // Base: precio pactado en venta; en renta, una mensualidad (tema abierto con SAGI).
    const base = num(
      op.operacion_venta?.precio_pactado ??
        op.operacion_arrendamiento?.monto_renta,
    )!;
    const pa = Number(config.porcentaje_asesor);
    const pc = Number(config.porcentaje_credix);
    const c = calcularComisiones(base, pa, pc);
    const cierre = op.tipo === 'VENTA' ? 'VENDIDA' : 'RENTADA';
    const p = this.partes(op);

    await this.prisma.$transaction(async (tx) => {
      // Condición en el UPDATE: dos formalizaciones simultáneas no crean dos pares de comisiones.
      const r = await tx.operacion.updateMany({
        where: { id, estatus: 'EN_PROCESO' },
        data: { estatus: 'FORMALIZADA', fecha_firma: aFecha(fechaFirma) },
      });
      if (!r.count)
        throw new ConflictException(
          'La operación cambió. Actualiza la pantalla.',
        );
      // RF-22: una renta con administración de SAGI genera su calendario de cobros mensuales.
      if (op.operacion_arrendamiento?.con_administracion)
        await this.rentas.generarCalendario(
          tx,
          id,
          op.operacion_arrendamiento.fecha_inicio,
          op.operacion_arrendamiento.plazo_meses,
          op.operacion_arrendamiento.monto_renta,
        );
      await tx.comision.createMany({
        data: [
          {
            operacion_id: id,
            beneficiario: 'ASESOR',
            asesor_id: op.asesor_id,
            porcentaje: pa,
            monto: c.asesor,
          },
          {
            operacion_id: id,
            beneficiario: 'CREDIX',
            asesor_id: null,
            porcentaje: pc,
            monto: c.credix,
          },
        ],
      });
      const prop = await tx.propiedad.updateMany({
        where: { id: op.propiedad_id, estatus: 'EN_NEGOCIACION' },
        data: { estatus: cierre },
      });
      if (!prop.count)
        throw new ConflictException('La propiedad ya no está en negociación.');
      // El caso se cierra: el asesor recupera un lugar en su carga de trabajo (RF-06).
      await tx.$executeRaw`UPDATE asesor SET carga_actual = GREATEST(carga_actual - 1, 0) WHERE id = ${op.asesor_id}`;
      await this.bitacora.registrar(
        op.propiedad_id,
        usuarioId,
        'EN_NEGOCIACION',
        cierre,
        `Operación formalizada ante notario el ${fechaFirma}`,
        tx,
      );
      // Las demás ofertas ya no aplican: se cierran y se avisa a quienes las presentaron.
      const otras = await tx.oferta.findMany({
        where: {
          propiedad_id: op.propiedad_id,
          id: { not: op.oferta_id },
          estatus: { in: ['PENDIENTE', 'CONTRAOFERTA'] },
        },
        include: { cliente: { select: { usuario_id: true } } },
      });
      if (otras.length) {
        await tx.oferta.updateMany({
          where: { id: { in: otras.map((x) => x.id) } },
          data: { estatus: 'RECHAZADA' },
        });
        await this.notif.enviar(
          otras.map((x) => x.cliente.usuario_id),
          'La propiedad ya no está disponible',
          `La propiedad en ${p.lugar} ya fue ${op.tipo === 'VENTA' ? 'vendida' : 'rentada'}, así que tu oferta se cerró. Revisa otras propiedades en el catálogo.`,
          'SISTEMA',
          tx,
          ENLACE.buscar,
        );
      }
      await this.notif.enviar(
        p.gerente,
        'Operación formalizada',
        `${op.tipo === 'VENTA' ? 'Venta' : 'Renta'} en ${p.lugar} por ${dinero(base)}. Comisión del asesor: ${dinero(c.asesor)}; SAGI: ${dinero(c.credix)}. El expediente quedó cerrado.`,
        'SISTEMA',
        tx,
        ENLACE.gerentePropiedad(op.propiedad_id),
      );
      await this.notif.enviarA(
        [
          { ids: p.dueno, enlace: ENLACE.misPropiedades },
          { ids: p.cliente, enlace: ENLACE.miActividad },
        ],
        'Operación formalizada',
        `La ${op.tipo === 'VENTA' ? 'venta' : 'renta'} de la propiedad en ${p.lugar} quedó formalizada ante notario. ¡Felicidades!`,
        'SISTEMA',
        tx,
      );
    });
    return { ok: true, comisiones: c, estatus: cierre };
  }

  // ---------- Posposición y cancelación (ext. 13b) ----------
  async posponer(usuarioId: number, id: number, motivo: string) {
    const op = await this.propia(usuarioId, id);
    const p = this.partes(op);
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.operacion.updateMany({
        where: { id, estatus: 'EN_PROCESO' },
        data: { estatus: 'POSPUESTA', motivo_posposicion: motivo.trim() },
      });
      if (!r.count)
        throw new ConflictException(
          'Solo se pospone una operación en proceso.',
        );
      await this.notif.enviarA(
        [
          { ids: p.gerente, enlace: ENLACE.gerentePropiedad(op.propiedad_id) },
          { ids: p.cliente, enlace: ENLACE.miActividad },
        ],
        'Cierre pospuesto',
        `Se pospuso el cierre de la operación en ${p.lugar}: ${motivo.trim()}`,
        'SISTEMA',
        tx,
      );
    });
    return { ok: true };
  }

  async reanudar(usuarioId: number, id: number) {
    await this.propia(usuarioId, id);
    const r = await this.prisma.operacion.updateMany({
      where: { id, estatus: 'POSPUESTA' },
      data: { estatus: 'EN_PROCESO', motivo_posposicion: null },
    });
    if (!r.count)
      throw new ConflictException('Esta operación no está pospuesta.');
    return { ok: true };
  }

  cancelar(usuarioId: number, id: number, motivo: string) {
    return conReintento(() => this.cancelarUnaVez(usuarioId, id, motivo));
  }

  private async cancelarUnaVez(usuarioId: number, id: number, motivo: string) {
    const op = await this.propia(usuarioId, id);
    const p = this.partes(op);
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.operacion.updateMany({
        where: { id, estatus: { in: [...ABIERTAS] } },
        data: { estatus: 'CANCELADA', motivo_cancelacion: motivo.trim() },
      });
      if (!r.count)
        throw new ConflictException('Esta operación ya no se puede cancelar.');
      // La oferta deja de contar y la propiedad vuelve al catálogo.
      await tx.oferta.update({
        where: { id: op.oferta_id },
        data: { estatus: 'DESISTIDA' },
      });
      const prop = await tx.propiedad.updateMany({
        where: { id: op.propiedad_id, estatus: 'EN_NEGOCIACION' },
        data: { estatus: 'PUBLICADA' },
      });
      if (prop.count)
        await this.bitacora.registrar(
          op.propiedad_id,
          usuarioId,
          'EN_NEGOCIACION',
          'PUBLICADA',
          `Operación cancelada: ${motivo.trim()}`,
          tx,
        );
      await this.notif.enviarA(
        [
          { ids: p.gerente, enlace: ENLACE.gerentePropiedad(op.propiedad_id) },
          { ids: p.dueno, enlace: ENLACE.misPropiedades },
          { ids: p.cliente, enlace: ENLACE.miActividad },
        ],
        'Operación cancelada',
        `Se canceló la operación en ${p.lugar}: ${motivo.trim()}. La propiedad vuelve a estar publicada.`,
        'SISTEMA',
        tx,
      );
    });
    return { ok: true };
  }

  // ---------- Porcentajes de comisión configurables (RF-20) ----------
  async comisiones() {
    const hoy = aFecha(ahoraLocal().fecha);
    const todas = await this.prisma.configuracion_comision.findMany({
      orderBy: [{ vigente_desde: 'desc' }, { id: 'desc' }],
      take: 20,
    });
    const vigente = todas.find((c) => c.vigente_desde <= hoy) ?? null;
    const fmt = (c: (typeof todas)[number]) => ({
      id: c.id,
      porcentaje_asesor: Number(c.porcentaje_asesor),
      porcentaje_credix: Number(c.porcentaje_credix),
      vigente_desde: c.vigente_desde,
    });
    return {
      vigente: vigente ? fmt(vigente) : null,
      historial: todas.map(fmt),
    };
  }

  /** Los porcentajes nuevos solo aplican a operaciones futuras; las ya formalizadas conservan los suyos. */
  async cambiarComisiones(d: ComisionConfigDto) {
    const hoy = aFecha(ahoraLocal().fecha);
    await this.prisma.configuracion_comision.create({
      data: {
        porcentaje_asesor: d.porcentaje_asesor,
        porcentaje_credix: d.porcentaje_credix,
        vigente_desde: hoy,
      },
    });
    return this.comisiones();
  }
}
