import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { AlmacenService } from '../archivos/almacen.service';
import { PlazasService } from '../plazas/plazas.service';
import { PrismaService } from '../prisma/prisma.service';
import { BitacoraEstatus } from '../servicios/bitacora-estatus.service';
import { ENLACE } from '../servicios/enlaces';
import { ServicioNotificaciones } from '../servicios/notificaciones.service';
import {
  ESTATUS_ASIGNABLES,
  ESTATUS_FOTOS_DUENO,
  MAX_FOTOS,
  NOMBRE_DOCUMENTO,
  estatusTrasAsignar,
  textoMotivoReasignacion,
  horasDesde,
  puedeRecibirCaso,
  semaforo,
} from '../reglas';
import { AsignarAsesorDto, RegistrarPropiedadDto } from './dto';

const NO_ENCONTRADA = 'No encontramos esa propiedad.';

/** ControladorPropiedad (GRASP): coordina los casos de uso CU-01 y CU-02 de captación. */
@Injectable()
export class PropiedadesService {
  constructor(
    private prisma: PrismaService,
    private notif: ServicioNotificaciones,
    private bitacora: BitacoraEstatus,
    private almacen: AlmacenService,
    private plazas: PlazasService,
  ) {}

  // ---------- Perfiles por usuario ----------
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

  // ---------- Borrador (CU-01/02 ext. 1a y 1b) ----------
  async obtenerBorrador(usuarioId: number) {
    const b = await this.prisma.borrador_propiedad.findUnique({
      where: { usuario_id: usuarioId },
    });
    return b
      ? {
          datos: JSON.parse(b.datos) as Record<string, unknown>,
          actualizado: b.actualizado,
        }
      : null;
  }

  async guardarBorrador(usuarioId: number, datos: Record<string, unknown>) {
    const json = JSON.stringify(datos);
    if (json.length > 8000)
      throw new PayloadTooLargeException('El borrador es demasiado grande.');
    await this.prisma.borrador_propiedad.upsert({
      where: { usuario_id: usuarioId },
      update: { datos: json, recordatorio_enviado: false },
      create: { usuario_id: usuarioId, datos: json },
    });
  }

  borrarBorrador(usuarioId: number) {
    return this.prisma.borrador_propiedad.deleteMany({
      where: { usuario_id: usuarioId },
    });
  }

  // ---------- DI-01 registrarPropiedad ----------
  async registrar(usuarioId: number, d: RegistrarPropiedadDto) {
    const cliente = await this.cliente(usuarioId);
    if (d.con_administracion && d.tipo_operacion !== 'RENTA')
      throw new BadRequestException(
        'La administración solo aplica cuando quieres rentar.',
      );
    const ciudad = d.ciudad.trim();

    return this.prisma.$transaction(async (tx) => {
      // La ciudad determina la plaza (RF-05). La colación del campo ignora mayúsculas y acentos.
      const plaza = await tx.plaza.findFirst({
        where: { ciudad },
        include: { gerente_plaza: { select: { usuario_id: true } } },
      });
      const p = await tx.propiedad.create({
        data: {
          dueno_id: cliente.id,
          plaza_id: plaza?.id ?? null,
          direccion: d.direccion.trim(),
          colonia: d.colonia?.trim() || null,
          ciudad: plaza?.ciudad ?? ciudad,
          tipo_inmueble: d.tipo_inmueble,
          tipo_operacion: d.tipo_operacion,
          precio:
            d.tipo_operacion === 'VENTA' ? (d.monto_esperado ?? null) : null,
          monto_renta:
            d.tipo_operacion === 'RENTA' ? (d.monto_esperado ?? null) : null,
          con_administracion:
            d.tipo_operacion === 'RENTA' && !!d.con_administracion,
          descripcion: d.descripcion?.trim() || null,
          estatus: 'REGISTRADA',
        },
      });
      await this.bitacora.registrar(
        p.id,
        usuarioId,
        null,
        'REGISTRADA',
        'El Dueño registró la propiedad',
        tx,
      );
      await tx.borrador_propiedad.deleteMany({
        where: { usuario_id: usuarioId },
      });

      const accion = d.tipo_operacion === 'VENTA' ? 'venta' : 'renta';
      if (plaza) {
        await this.notif.enviar(
          [plaza.gerente_plaza.usuario_id],
          'Nueva propiedad por asignar',
          `Hay una propiedad en ${accion} en ${plaza.ciudad} esperando asesor: ${p.direccion}.`,
          'SISTEMA',
          tx,
          ENLACE.gerentePropiedad(p.id),
        );
      } else {
        // Ext. 2a: no hay plaza para esa ciudad → Gerencia Comercial decide.
        await this.notif.enviar(
          await this.notif.idsPorRol('GERENCIA_COMERCIAL', tx),
          'Propiedad en una ciudad sin plaza',
          `Se registró una propiedad en "${ciudad}" y no existe una plaza para esa ciudad. Define la plaza responsable.`,
          'SISTEMA',
          tx,
          ENLACE.sinPlaza,
        );
      }
      await this.notif.enviar(
        [usuarioId],
        'Recibimos tu propiedad',
        'Ya la recibimos. Pronto te asignaremos un asesor que se pondrá en contacto contigo.',
        'SISTEMA',
        tx,
        ENLACE.misPropiedades,
      );
      return { id: p.id, sinPlaza: !plaza };
    });
  }

  // ---------- IU-03 Mis propiedades e historial ----------
  async misPropiedades(usuarioId: number) {
    const cliente = await this.cliente(usuarioId);
    const props = await this.prisma.propiedad.findMany({
      where: { dueno_id: cliente.id },
      orderBy: { fecha_registro: 'desc' },
      include: {
        asesor: { select: { nombre: true, telefono: true } },
        fotografia: {
          orderBy: { id: 'asc' },
          select: { id: true, descripcion: true },
        },
        cambio_estatus: {
          orderBy: { fecha: 'asc' },
          select: {
            id: true,
            fecha: true,
            estatus_anterior: true,
            estatus_nuevo: true,
            motivo: true,
          },
        },
      },
    });
    // Si alguna fue rechazada por ciudad sin plaza, se le dice dónde sí tenemos (siempre al día).
    const infoPlazas = props.some((x) => x.estatus === 'RECHAZADA')
      ? await this.plazas.textoCobertura()
      : null;
    return props.map(({ asesor, cambio_estatus, fotografia, ...p }) => ({
      ...p,
      asesor,
      infoPlazas: p.estatus === 'RECHAZADA' ? infoPlazas : null,
      fotos: fotografia,
      puedeEditarFotos: ESTATUS_FOTOS_DUENO.includes(p.estatus),
      historial: cambio_estatus,
    }));
  }

  // ---------- Fotografías del dueño ----------
  private async propiedadDelDueno(usuarioId: number, id: number) {
    const cliente = await this.cliente(usuarioId);
    const p = await this.prisma.propiedad.findFirst({
      where: { id, dueno_id: cliente.id },
      include: { asesor: { select: { usuario_id: true } } },
    });
    if (!p) throw new NotFoundException(NO_ENCONTRADA);
    if (!ESTATUS_FOTOS_DUENO.includes(p.estatus))
      throw new ConflictException(
        'Tu propiedad ya está publicada o en proceso. Pídele a tu asesor que cambie las fotos.',
      );
    return p;
  }

  async subirFoto(
    usuarioId: number,
    id: number,
    archivo: Express.Multer.File | undefined,
    descripcion?: string,
  ) {
    const p = await this.propiedadDelDueno(usuarioId, id);
    const total = await this.prisma.fotografia.count({
      where: { propiedad_id: id },
    });
    if (total >= MAX_FOTOS)
      throw new BadRequestException(
        `Una propiedad admite hasta ${MAX_FOTOS} fotografías.`,
      );
    const { nombre } = await this.almacen.guardar('fotos', archivo);
    const f = await this.prisma.fotografia.create({
      data: {
        propiedad_id: id,
        url: nombre,
        descripcion: descripcion?.trim() || null,
      },
    });
    // Un solo aviso al asesor: cuando llega la primera foto, no una por cada foto.
    if (p.asesor && total === 0)
      await this.notif.enviar(
        [p.asesor.usuario_id],
        'El dueño agregó fotos',
        `El dueño subió fotografías de la propiedad ${p.direccion}. Revísalas en tu ficha de valoración.`,
        'SISTEMA',
        undefined,
        ENLACE.caso(id),
      );
    return { id: f.id };
  }

  async quitarFoto(usuarioId: number, id: number, fotoId: number) {
    await this.propiedadDelDueno(usuarioId, id);
    const f = await this.prisma.fotografia.findFirst({
      where: { id: fotoId, propiedad_id: id },
    });
    if (!f) throw new NotFoundException('No encontramos esa foto.');
    await this.prisma.fotografia.delete({ where: { id: f.id } });
    await this.almacen.borrar('fotos', f.url);
  }

  // ---------- IU-06 y IU-12 Panel del Gerente ----------
  async panelGerente(usuarioId: number) {
    const g = await this.gerente(usuarioId);
    const plazas = await this.prisma.plaza.findMany({
      where: { gerente_id: g.id },
    });
    const plazaIds = plazas.map((p) => p.id);
    const [props, asesores] = await Promise.all([
      this.prisma.propiedad.findMany({
        where: { plaza_id: { in: plazaIds } },
        orderBy: { fecha_registro: 'asc' },
        include: {
          cliente: { select: { nombre: true } },
          asesor: { select: { id: true, nombre: true } },
          cambio_estatus: {
            orderBy: { fecha: 'desc' },
            take: 1,
            select: { fecha: true },
          },
        },
      }),
      this.prisma.asesor.findMany({
        where: { plaza_id: { in: plazaIds } },
        orderBy: { nombre: 'asc' },
      }),
    ]);
    const mapa = ({
      cliente,
      cambio_estatus,
      ...p
    }: (typeof props)[number]) => ({
      id: p.id,
      direccion: p.direccion,
      colonia: p.colonia,
      ciudad: p.ciudad,
      tipo_inmueble: p.tipo_inmueble,
      tipo_operacion: p.tipo_operacion,
      con_administracion: p.con_administracion,
      estatus: p.estatus,
      fecha_registro: p.fecha_registro,
      dueno: cliente.nombre,
      asesor: p.asesor,
      actualizada: cambio_estatus[0]?.fecha ?? p.fecha_registro,
    });
    const ahora = new Date();
    return {
      plazas: plazas.map((p) => p.nombre),
      solicitudes: props
        .filter((p) => p.estatus === 'REGISTRADA')
        .map((p) => {
          const horas = horasDesde(p.fecha_registro, ahora);
          return {
            ...mapa(p),
            horas: Math.floor(horas),
            semaforo: semaforo(horas),
          };
        }),
      propiedades: props.map(mapa),
      asesores: asesores.map((a) => ({
        id: a.id,
        nombre: a.nombre,
        plaza_id: a.plaza_id,
        carga_actual: a.carga_actual,
        carga_maxima: a.carga_maxima,
        saturado: a.carga_actual >= a.carga_maxima,
      })),
    };
  }

  // ---------- Detalle para el Gerente: la solicitud completa y el trabajo de cada asesor ----------
  private async plazasDelGerente(usuarioId: number) {
    const g = await this.gerente(usuarioId);
    const plazas = await this.prisma.plaza.findMany({
      where: { gerente_id: g.id },
      select: { id: true },
    });
    return plazas.map((p) => p.id);
  }

  /** Lo mismo que ve el asesor de su caso (dueño con contacto, ficha, fotos, documentos) más el historial completo. */
  async detallePropiedadGerente(usuarioId: number, id: number) {
    const plazaIds = await this.plazasDelGerente(usuarioId);
    const p = await this.prisma.propiedad.findFirst({
      where: { id, plaza_id: { in: plazaIds } },
      include: {
        cliente: { select: { nombre: true, telefono: true, correo: true } },
        asesor: {
          select: { id: true, nombre: true, telefono: true, correo: true },
        },
        plaza: { select: { nombre: true } },
        fotografia: {
          orderBy: { id: 'asc' },
          select: { id: true, descripcion: true },
        },
        documento: {
          orderBy: { id: 'asc' },
          select: { id: true, tipo: true, estatus: true, observaciones: true },
        },
        cambio_estatus: {
          orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            fecha: true,
            estatus_anterior: true,
            estatus_nuevo: true,
            motivo: true,
            motivo_interno: true,
          },
        },
      },
    });
    if (!p) throw new NotFoundException(NO_ENCONTRADA);
    return {
      id: p.id,
      plaza: p.plaza?.nombre ?? null,
      direccion: p.direccion,
      colonia: p.colonia,
      ciudad: p.ciudad,
      tipo_inmueble: p.tipo_inmueble,
      tipo_operacion: p.tipo_operacion,
      con_administracion: p.con_administracion,
      estatus: p.estatus,
      precio: p.precio == null ? null : Number(p.precio),
      monto_renta: p.monto_renta == null ? null : Number(p.monto_renta),
      descripcion: p.descripcion,
      condiciones: p.condiciones,
      fecha_registro: p.fecha_registro,
      fecha_publicacion: p.fecha_publicacion,
      dueno: p.cliente,
      asesor: p.asesor,
      fotos: p.fotografia,
      // Una fila por tipo de documento: la versión VIGENTE (la última que se subió). Las anteriores ya no cuentan
      // (igual que en la ficha del asesor y en la revisión de Legal); solo se avisa si una fue rechazada.
      documentos: [
        ...new Map(p.documento.map((d) => [d.tipo, d] as const)).values(),
      ].map((d) => {
        const previas = p.documento.filter(
          (x) => x.tipo === d.tipo && x.id < d.id,
        );
        const rechazada = [...previas]
          .reverse()
          .find((x) => x.estatus === 'RECHAZADO');
        return {
          id: d.id,
          tipo: d.tipo,
          nombre: NOMBRE_DOCUMENTO[d.tipo] ?? d.tipo,
          estatus: d.estatus,
          versiones: previas.length + 1,
          // Por qué Legal pidió corregir esta versión (si está rechazada ahora)
          observaciones: d.estatus === 'RECHAZADO' ? d.observaciones : null,
          // Si reemplaza una versión que Legal rechazó, qué dijo
          rechazoAnterior: rechazada
            ? (rechazada.observaciones ?? 'Sin observaciones')
            : null,
        };
      }),
      historial: p.cambio_estatus,
      puedeReasignar: (ESTATUS_ASIGNABLES as readonly string[]).includes(
        p.estatus,
      ),
    };
  }

  /** Los casos de un asesor de la plaza: activos y concluidos, con el contacto del dueño. */
  async detalleAsesorGerente(usuarioId: number, asesorId: number) {
    const plazaIds = await this.plazasDelGerente(usuarioId);
    const a = await this.prisma.asesor.findFirst({
      where: { id: asesorId, plaza_id: { in: plazaIds } },
    });
    if (!a) throw new NotFoundException('No encontramos a ese asesor.');
    const props = await this.prisma.propiedad.findMany({
      where: { asesor_id: a.id },
      orderBy: { fecha_registro: 'desc' },
      include: {
        cliente: { select: { nombre: true, telefono: true } },
        cambio_estatus: {
          orderBy: { fecha: 'desc' },
          take: 1,
          select: { fecha: true },
        },
      },
    });
    const FINALES = ['VENDIDA', 'RENTADA', 'CANCELADA'];
    return {
      asesor: {
        id: a.id,
        nombre: a.nombre,
        telefono: a.telefono,
        correo: a.correo,
        carga_actual: a.carga_actual,
        carga_maxima: a.carga_maxima,
        saturado: a.carga_actual >= a.carga_maxima,
      },
      casos: props.map(({ cliente, cambio_estatus, ...p }) => ({
        id: p.id,
        direccion: p.direccion,
        colonia: p.colonia,
        ciudad: p.ciudad,
        tipo_inmueble: p.tipo_inmueble,
        tipo_operacion: p.tipo_operacion,
        estatus: p.estatus,
        fecha_registro: p.fecha_registro,
        actualizada: cambio_estatus[0]?.fecha ?? p.fecha_registro,
        dueno: cliente,
        activo: !FINALES.includes(p.estatus),
      })),
    };
  }

  // ---------- DI-02 asignarAsesor (también reasigna, ext. 4a) ----------
  async asignar(usuarioId: number, propiedadId: number, d: AsignarAsesorDto) {
    const g = await this.gerente(usuarioId);
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.propiedad.findUnique({
        where: { id: propiedadId },
        include: { plaza: true, asesor: true },
      });
      if (!p) throw new NotFoundException(NO_ENCONTRADA);
      if (!p.plaza || p.plaza.gerente_id !== g.id)
        throw new ForbiddenException('Esta propiedad no es de tu plaza.');
      if (!(ESTATUS_ASIGNABLES as readonly string[]).includes(p.estatus))
        throw new ConflictException(
          'Esta propiedad ya no admite cambio de asesor.',
        );
      if (p.asesor_id === d.asesorId)
        throw new ConflictException('Ese asesor ya atiende esta propiedad.');

      // Cambiar de asesor exige decir por qué; asignar por primera vez, no.
      let motivoInterno: string | undefined;
      if (p.asesor_id) {
        const m = textoMotivoReasignacion(d.motivo, d.detalle);
        if (!m.ok) throw new BadRequestException(m.error);
        motivoInterno = m.texto;
      }

      const nuevo = await tx.asesor.findUnique({ where: { id: d.asesorId } });
      if (!nuevo || nuevo.plaza_id !== p.plaza_id)
        throw new BadRequestException('Elige un asesor de tu plaza.');
      if (!puedeRecibirCaso(nuevo.carga_actual, nuevo.carga_maxima, !!d.forzar))
        throw new ConflictException(
          `${nuevo.nombre} tiene la carga máxima de casos. Puedes asignarlo de todos modos confirmando que es necesario.`,
        );

      // Incremento atómico: evita que dos asignaciones simultáneas rebasen la carga máxima.
      const afectadas =
        await tx.$executeRaw`UPDATE asesor SET carga_actual = carga_actual + 1 WHERE id = ${nuevo.id} AND (carga_actual < carga_maxima OR ${d.forzar ? 1 : 0} = 1)`;
      if (!afectadas)
        throw new ConflictException(
          `${nuevo.nombre} acaba de llegar a su carga máxima. Elige otro asesor.`,
        );
      if (p.asesor_id)
        await tx.$executeRaw`UPDATE asesor SET carga_actual = GREATEST(carga_actual - 1, 0) WHERE id = ${p.asesor_id}`;

      const estatus = estatusTrasAsignar(p.estatus);
      await tx.propiedad.update({
        where: { id: p.id },
        data: { asesor_id: nuevo.id, estatus, escalada_en: null },
      });
      const motivo = p.asesor
        ? `Reasignación de ${p.asesor.nombre} a ${nuevo.nombre}`
        : `Asignación a ${nuevo.nombre}`;
      await this.bitacora.registrar(
        p.id,
        usuarioId,
        p.estatus,
        estatus,
        motivo,
        tx,
        motivoInterno,
      );

      await this.notif.enviar(
        [nuevo.usuario_id],
        'Tienes un caso nuevo',
        `Se te asignó la propiedad en ${p.direccion}, ${p.ciudad}. Contacta al dueño para coordinar la visita.`,
        'SISTEMA',
        tx,
        ENLACE.caso(p.id),
      );
      const dueno = await tx.cliente.findUnique({ where: { id: p.dueno_id } });
      if (dueno)
        await this.notif.enviar(
          [dueno.usuario_id],
          'Ya tienes asesor',
          `${nuevo.nombre} atenderá tu propiedad y se pondrá en contacto contigo.`,
          'SISTEMA',
          tx,
          ENLACE.misPropiedades,
        );
      return { ok: true, estatus };
    });
  }

  // ---------- Ext. 4a: el Asesor no puede atender el caso ----------
  async rechazarAsignacion(usuarioId: number, propiedadId: number) {
    const a = await this.asesor(usuarioId);
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.propiedad.findUnique({
        where: { id: propiedadId },
        include: { plaza: { include: { gerente_plaza: true } } },
      });
      if (!p || p.asesor_id !== a.id)
        throw new NotFoundException(NO_ENCONTRADA);
      if (p.estatus !== 'ASIGNADA')
        throw new ConflictException(
          'Solo puedes devolver casos que aún no empiezas a valorar.',
        );
      await tx.propiedad.update({
        where: { id: p.id },
        data: { asesor_id: null, estatus: 'REGISTRADA' },
      });
      await tx.$executeRaw`UPDATE asesor SET carga_actual = GREATEST(carga_actual - 1, 0) WHERE id = ${a.id}`;
      await this.bitacora.registrar(
        p.id,
        usuarioId,
        'ASIGNADA',
        'REGISTRADA',
        `${a.nombre} no pudo atender el caso; regresa al Gerente`,
        tx,
      );
      if (p.plaza)
        await this.notif.enviar(
          [p.plaza.gerente_plaza.usuario_id],
          'Un asesor devolvió un caso',
          `${a.nombre} no puede atender la propiedad en ${p.direccion}. Reasígnala a otro asesor.`,
          'SISTEMA',
          tx,
          ENLACE.gerentePropiedad(p.id),
        );
      return { ok: true };
    });
  }

  // ---------- Casos del Asesor ----------
  async casosAsesor(usuarioId: number) {
    const a = await this.asesor(usuarioId);
    const props = await this.prisma.propiedad.findMany({
      where: {
        asesor_id: a.id,
        estatus: { notIn: ['VENDIDA', 'RENTADA', 'CANCELADA'] },
      },
      orderBy: { fecha_registro: 'asc' },
      include: {
        cliente: { select: { nombre: true, telefono: true, correo: true } },
      },
    });
    return {
      carga_actual: a.carga_actual,
      carga_maxima: a.carga_maxima,
      casos: props.map(({ cliente, ...p }) => ({ ...p, dueno: cliente })),
    };
  }
}
