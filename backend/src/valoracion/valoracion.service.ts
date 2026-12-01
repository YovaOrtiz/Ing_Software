import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { UsuarioToken } from '../autenticacion/roles';

/** Quién pide el archivo y qué permisos tiene su rol (las reglas de visibilidad dependen de ellos). */
type Acceso = Pick<UsuarioToken, 'rol' | 'permisos'>;
import { AlmacenService } from '../archivos/almacen.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  DOCS_EXPEDIENTE_REQUERIDOS,
  bloqueosPublicacion,
  evaluarDocumentacion,
  MAX_FOTOS,
  NOMBRE_DOCUMENTO,
  type DocResumen,
} from '../reglas';
import { CatalogoService } from '../catalogo/catalogo.service';
import { BitacoraEstatus } from '../servicios/bitacora-estatus.service';
import { ENLACE } from '../servicios/enlaces';
import { ServicioNotificaciones } from '../servicios/notificaciones.service';
import type { EditarFichaDto, ValoracionDto } from './dto';

const NO_ENCONTRADA = 'No encontramos esa propiedad.';
const SELECT_PROPIEDAD_COLA = {
  id: true,
  direccion: true,
  colonia: true,
  ciudad: true,
  tipo_operacion: true,
  estatus: true,
  asesor: { select: { nombre: true } },
} as const;
const ESTATUS_EDITABLES = ['ASIGNADA', 'VALORADA', 'EN_PAUSA'];
const ESTATUS_CON_FOTOS = [...ESTATUS_EDITABLES, 'PUBLICADA'];

const num = (d: Prisma.Decimal | number | null | undefined) =>
  d == null ? null : Number(d);

/** Valoración, revisión legal y publicación (DI-04, DI-05, DI-06). El Asesor es dueño del caso. */
@Injectable()
export class ValoracionService {
  constructor(
    private prisma: PrismaService,
    private almacen: AlmacenService,
    private notif: ServicioNotificaciones,
    private bitacora: BitacoraEstatus,
    private catalogo: CatalogoService,
  ) {}

  // ---------- Perfiles y acceso ----------
  private async asesor(usuarioId: number) {
    const a = await this.prisma.asesor.findUnique({
      where: { usuario_id: usuarioId },
    });
    if (!a)
      throw new ForbiddenException('Tu cuenta no tiene perfil de asesor.');
    return a;
  }

  /** Propiedad del Asesor; si es de otro, responde como si no existiera. */
  private async propiedadDelAsesor(usuarioId: number, id: number) {
    const a = await this.asesor(usuarioId);
    const p = await this.prisma.propiedad.findFirst({
      where: { id, asesor_id: a.id },
      include: {
        cliente: { select: { usuario_id: true, nombre: true } },
        documento: { select: { id: true, tipo: true, estatus: true } },
      },
    });
    if (!p) throw new NotFoundException(NO_ENCONTRADA);
    return p;
  }

  private docs(p: { documento: DocResumen[] }): DocResumen[] {
    return p.documento.map((d) => ({
      id: d.id,
      tipo: d.tipo,
      estatus: d.estatus,
    }));
  }

  private montoDefinido(p: {
    tipo_operacion: string;
    precio: Prisma.Decimal | null;
    monto_renta: Prisma.Decimal | null;
  }) {
    return p.tipo_operacion === 'VENTA'
      ? num(p.precio)! > 0
      : num(p.monto_renta)! > 0;
  }

  // ---------- Ficha de trabajo del Asesor (IU-08) ----------
  async ficha(usuarioId: number, id: number) {
    const base = await this.propiedadDelAsesor(usuarioId, id);
    const [p, fotos, documentos, motivoPausa] = await Promise.all([
      this.prisma.propiedad.findUniqueOrThrow({ where: { id } }),
      this.prisma.fotografia.findMany({
        where: { propiedad_id: id },
        orderBy: { id: 'asc' },
      }),
      this.prisma.documento.findMany({
        where: { propiedad_id: id },
        orderBy: { id: 'asc' },
      }),
      base.estatus === 'EN_PAUSA'
        ? this.prisma.cambio_estatus.findFirst({
            where: { propiedad_id: id, estatus_nuevo: 'EN_PAUSA' },
            orderBy: { id: 'desc' },
          })
        : null,
    ]);
    const docs = this.docs(base);
    return {
      id: p.id,
      direccion: p.direccion,
      colonia: p.colonia,
      ciudad: p.ciudad,
      tipo_inmueble: p.tipo_inmueble,
      tipo_operacion: p.tipo_operacion,
      estatus: p.estatus,
      precio: num(p.precio),
      monto_renta: num(p.monto_renta),
      descripcion: p.descripcion,
      condiciones: p.condiciones,
      dueno: base.cliente.nombre,
      motivoPausa: motivoPausa?.motivo ?? null,
      fotos: fotos.map((f) => ({ id: f.id, descripcion: f.descripcion })),
      documentos: documentos.map((d) => ({
        id: d.id,
        tipo: d.tipo,
        nombre: NOMBRE_DOCUMENTO[d.tipo] ?? d.tipo,
        estatus: d.estatus,
        observaciones: d.observaciones,
      })),
      evaluacion: evaluarDocumentacion(docs),
      bloqueos: bloqueosPublicacion({
        estatus: p.estatus,
        montoDefinido: this.montoDefinido(p),
        docs,
        fotos: fotos.length,
      }),
    };
  }

  /** Propiedades del Asesor que están en la etapa de valoración y publicación. */
  async misCasos(usuarioId: number) {
    const a = await this.asesor(usuarioId);
    return this.prisma.propiedad.findMany({
      where: {
        asesor_id: a.id,
        estatus: { in: ['ASIGNADA', 'VALORADA', 'EN_PAUSA', 'PUBLICADA'] },
      },
      orderBy: { fecha_registro: 'asc' },
      select: {
        id: true,
        direccion: true,
        colonia: true,
        ciudad: true,
        tipo_operacion: true,
        estatus: true,
      },
    });
  }

  // ---------- DI-04 registrarValoracion ----------
  async registrarValoracion(usuarioId: number, id: number, d: ValoracionDto) {
    const p = await this.propiedadDelAsesor(usuarioId, id);
    if (!ESTATUS_EDITABLES.includes(p.estatus))
      throw new ConflictException(
        'Esta propiedad ya no admite cambios de valoración.',
      );
    const esVenta = p.tipo_operacion === 'VENTA';
    const monto = esVenta ? d.precio : d.monto_renta;
    if (!monto)
      throw new BadRequestException(
        esVenta ? 'Escribe el precio de venta.' : 'Escribe la renta mensual.',
      );

    return this.prisma.$transaction(async (tx) => {
      await tx.propiedad.update({
        where: { id },
        data: {
          precio: esVenta ? monto : null,
          monto_renta: esVenta ? null : monto,
          descripcion: d.descripcion?.trim() || null,
          condiciones: d.condiciones?.trim() || null,
          estatus: p.estatus === 'ASIGNADA' ? 'VALORADA' : p.estatus,
        },
      });
      if (p.estatus === 'ASIGNADA') {
        await this.bitacora.registrar(
          id,
          usuarioId,
          'ASIGNADA',
          'VALORADA',
          'Valoración registrada por el Asesor',
          tx,
        );
        const legal = await this.notif.idsPorRol('AREA_LEGAL', tx);
        await this.notif.enviar(
          legal,
          'Propiedad lista para revisión',
          `${p.direccion}, ${p.ciudad}: ya fue valorada. Revisa su documentación cuando esté cargada.`,
          'SISTEMA',
          tx,
          ENLACE.legal(p.id),
        );
      }
      return { ok: true };
    });
  }

  // ---------- Fotografías ----------
  async subirFoto(
    usuarioId: number,
    id: number,
    archivo: Express.Multer.File | undefined,
    descripcion?: string,
  ) {
    const p = await this.propiedadDelAsesor(usuarioId, id);
    if (!ESTATUS_CON_FOTOS.includes(p.estatus))
      throw new ConflictException('Esta propiedad ya no admite fotografías.');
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
    if (p.estatus === 'PUBLICADA')
      await this.prisma.historial_edicion.create({
        data: {
          propiedad_id: id,
          usuario_id: usuarioId,
          campo: 'fotos',
          valor_anterior: null,
          valor_nuevo: 'Foto agregada',
        },
      });
    return { id: f.id };
  }

  async quitarFoto(usuarioId: number, id: number, fotoId: number) {
    const p = await this.propiedadDelAsesor(usuarioId, id);
    if (!ESTATUS_CON_FOTOS.includes(p.estatus))
      throw new ConflictException('Esta propiedad ya no admite cambios.');
    const f = await this.prisma.fotografia.findFirst({
      where: { id: fotoId, propiedad_id: id },
    });
    if (!f) throw new NotFoundException('No encontramos esa foto.');
    await this.prisma.fotografia.delete({ where: { id: f.id } });
    await this.almacen.borrar('fotos', f.url);
    if (p.estatus === 'PUBLICADA')
      await this.prisma.historial_edicion.create({
        data: {
          propiedad_id: id,
          usuario_id: usuarioId,
          campo: 'fotos',
          valor_anterior: 'Foto',
          valor_nuevo: 'Foto eliminada',
        },
      });
    return { ok: true };
  }

  // ---------- Documentos ----------
  async subirDocumento(
    usuarioId: number,
    id: number,
    tipo: 'ESCRITURA' | 'PREDIAL' | 'CERTIFICADO_GRAVAMEN' | 'OTRO',
    archivo: Express.Multer.File | undefined,
  ) {
    const p = await this.propiedadDelAsesor(usuarioId, id);
    if (!ESTATUS_EDITABLES.includes(p.estatus))
      throw new ConflictException('Esta propiedad ya no admite documentos.');
    const { nombre } = await this.almacen.guardar('documentos', archivo);
    // ¿Es la versión corregida de un documento que Legal rechazó? (la última versión de ese tipo está rechazada)
    const ultima = await this.prisma.documento.findFirst({
      where: { propiedad_id: id, tipo },
      orderBy: { id: 'desc' },
      select: { estatus: true },
    });
    const d = await this.prisma.documento.create({
      data: {
        propiedad_id: id,
        tipo,
        archivo_url: nombre,
        estatus: 'PENDIENTE',
      },
    });
    // Legal tiene que revisarlo de nuevo, y debe enterarse: un solo aviso, solo cuando reemplaza un rechazo
    // (la primera carga no avisa por cada archivo; Legal ya recibió «Propiedad lista para revisión»).
    if (ultima?.estatus === 'RECHAZADO')
      await this.notif.enviar(
        await this.notif.idsPorRol('AREA_LEGAL'),
        'Documento corregido por revisar',
        `${NOMBRE_DOCUMENTO[tipo] ?? tipo} de ${p.direccion}, ${p.ciudad}: el Asesor subió la versión corregida del documento que se rechazó.`,
        'SISTEMA',
        undefined,
        ENLACE.legal(id),
      );
    return { id: d.id };
  }

  // ---------- Archivos protegidos (visor) ----------
  private async puedeVer(
    usuarioId: number,
    acceso: Acceso,
    propiedadId: number,
  ) {
    const p = await this.prisma.propiedad.findUnique({
      where: { id: propiedadId },
      include: {
        cliente: { select: { usuario_id: true } },
        asesor: {
          select: {
            usuario_id: true,
            plaza: { select: { gerente_id: true } },
          },
        },
        plaza: { select: { gerente_id: true } },
      },
    });
    if (!p) return false;
    if (acceso.permisos.has('legal.revisar')) return true;
    if (acceso.permisos.has('ofertas.presentar'))
      return p.cliente.usuario_id === usuarioId;
    if (acceso.permisos.has('valoracion.gestionar'))
      return p.asesor?.usuario_id === usuarioId;
    if (acceso.permisos.has('plaza.administrar')) {
      const g = await this.prisma.gerente_plaza.findUnique({
        where: { usuario_id: usuarioId },
      });
      // Gerente de la plaza de la propiedad (aunque aún no tenga asesor) o de la plaza del asesor que la atiende.
      return (
        !!g &&
        (p.plaza?.gerente_id === g.id || p.asesor?.plaza.gerente_id === g.id)
      );
    }
    return false;
  }

  /**
   * Quién ve cada documento:
   * - de la propiedad: Legal, Asesor, Gerente y Dueño (puedeVer);
   * - de una oferta: solo quien la presentó, el Asesor y su Gerente (son datos financieros del Cliente;
   *   ni el Dueño ni el Área Legal los ven);
   * - del expediente de la operación: Legal, Asesor, Gerente y las dos partes.
   */
  private async puedeVerDocumento(
    usuarioId: number,
    acceso: Acceso,
    d: {
      propiedad_id: number | null;
      oferta_id: number | null;
      operacion_id: number | null;
    },
  ) {
    if (d.propiedad_id) return this.puedeVer(usuarioId, acceso, d.propiedad_id);
    const partes = {
      cliente: { select: { usuario_id: true } },
      asesor: {
        select: {
          usuario_id: true,
          plaza: { select: { gerente_id: true } },
        },
      },
    };
    let ofertante: number | null = null;
    let propiedad: {
      cliente: { usuario_id: number };
      asesor: { usuario_id: number; plaza: { gerente_id: number } } | null;
    } | null = null;
    const expediente = !!d.operacion_id;
    if (d.oferta_id) {
      const o = await this.prisma.oferta.findUnique({
        where: { id: d.oferta_id },
        select: {
          cliente: { select: { usuario_id: true } },
          propiedad: { select: partes },
        },
      });
      ofertante = o?.cliente.usuario_id ?? null;
      propiedad = o?.propiedad ?? null;
    } else if (d.operacion_id) {
      const op = await this.prisma.operacion.findUnique({
        where: { id: d.operacion_id },
        select: {
          oferta: { select: { cliente: { select: { usuario_id: true } } } },
          propiedad: { select: partes },
        },
      });
      ofertante = op?.oferta.cliente.usuario_id ?? null;
      propiedad = op?.propiedad ?? null;
    }
    if (!propiedad) return false;
    if (acceso.permisos.has('legal.revisar')) return expediente;
    if (acceso.permisos.has('ofertas.presentar'))
      return (
        ofertante === usuarioId ||
        (expediente && propiedad.cliente.usuario_id === usuarioId)
      );
    if (acceso.permisos.has('valoracion.gestionar'))
      return propiedad.asesor?.usuario_id === usuarioId;
    if (acceso.permisos.has('plaza.administrar')) {
      const g = await this.prisma.gerente_plaza.findUnique({
        where: { usuario_id: usuarioId },
      });
      return !!g && propiedad.asesor?.plaza.gerente_id === g.id;
    }
    return false;
  }

  async rutaDocumento(
    usuarioId: number,
    acceso: Acceso,
    id: number,
    ip?: string,
  ) {
    const d = await this.prisma.documento.findUnique({ where: { id } });
    if (!d || !(await this.puedeVerDocumento(usuarioId, acceso, d)))
      throw new NotFoundException('No encontramos el documento.');
    // Auditoría (sección 8): queda registrado quién abrió cada documento legal o financiero.
    await this.prisma.bitacora_acceso.create({
      data: {
        usuario_id: usuarioId,
        evento: 'ACCESO_DOCUMENTO',
        ip,
        detalle: `documento:${id} rol:${acceso.rol}`,
      },
    });
    return this.almacen.exigir('documentos', d.archivo_url);
  }

  async rutaFoto(usuarioId: number, acceso: Acceso, id: number) {
    const f = await this.prisma.fotografia.findUnique({
      where: { id },
      include: { propiedad: { select: { estatus: true } } },
    });
    if (!f) throw new NotFoundException('No encontramos la foto.');
    // Las fotos de una propiedad publicada son visibles para los clientes del catálogo;
    // los documentos legales nunca (solo pasan por puedeVer).
    const publica =
      acceso.permisos.has('catalogo.consultar') &&
      f.propiedad.estatus === 'PUBLICADA';
    if (!publica && !(await this.puedeVer(usuarioId, acceso, f.propiedad_id)))
      throw new NotFoundException('No encontramos la foto.');
    return this.almacen.exigir('fotos', f.url);
  }

  // ---------- DI-05 Revisión del Área Legal (IU-09) ----------
  async colaLegal() {
    const docs = await this.prisma.documento.findMany({
      where: {
        OR: [{ propiedad_id: { not: null } }, { operacion_id: { not: null } }],
        estatus: 'PENDIENTE',
      },
      orderBy: { id: 'asc' },
      include: {
        propiedad: { select: SELECT_PROPIEDAD_COLA },
        operacion: { select: { propiedad: { select: SELECT_PROPIEDAD_COLA } } },
      },
    });
    // Solo el documento vigente de cada tipo: uno reemplazado no se revisa.
    const dueno = (d: (typeof docs)[number]) =>
      d.operacion_id ? `op${d.operacion_id}` : `p${d.propiedad_id}`;
    const masNuevo = new Map<string, number>();
    for (const d of docs) masNuevo.set(`${dueno(d)}:${d.tipo}`, d.id);
    return docs
      .filter((d) => masNuevo.get(`${dueno(d)}:${d.tipo}`) === d.id)
      .map((d) => ({
        id: d.id,
        tipo: d.tipo,
        nombre: NOMBRE_DOCUMENTO[d.tipo] ?? d.tipo,
        origen: d.operacion_id ? 'EXPEDIENTE' : 'PROPIEDAD',
        propiedad: (d.propiedad ?? d.operacion?.propiedad)!,
      }));
  }

  async revisar(
    usuarioId: number,
    id: number,
    decision: 'APROBADO' | 'RECHAZADO',
    observaciones?: string,
  ) {
    const obs = observaciones?.trim();
    if (decision === 'RECHAZADO' && !obs)
      throw new BadRequestException(
        'Explica por qué rechazas el documento para que el Asesor pueda corregirlo.',
      );
    const d = await this.prisma.documento.findUnique({ where: { id } });
    // Los documentos de una oferta no pasan por el Área Legal.
    if (!d || (!d.propiedad_id && !d.operacion_id))
      throw new NotFoundException('No encontramos el documento.');
    if (d.estatus !== 'PENDIENTE')
      throw new ConflictException('Este documento ya fue revisado.');
    const dueno = d.operacion_id
      ? { operacion_id: d.operacion_id }
      : { propiedad_id: d.propiedad_id };

    return this.prisma.$transaction(async (tx) => {
      // Solo se revisa el documento vigente; los reemplazados quedan fuera.
      const masNuevo = await tx.documento.findFirst({
        where: { ...dueno, tipo: d.tipo, id: { gt: d.id } },
      });
      if (masNuevo)
        throw new ConflictException(
          'Se subió una versión más reciente de este documento. Revisa esa.',
        );
      await tx.documento.update({
        where: { id },
        data: {
          estatus: decision,
          observaciones: obs || null,
          revisado_por: usuarioId,
          fecha_revision: new Date(),
        },
      });
      const nombre = NOMBRE_DOCUMENTO[d.tipo] ?? d.tipo;

      // ----- Expediente de la operación (Fase 4): no pausa la propiedad -----
      if (d.operacion_id) {
        const op = await tx.operacion.findUniqueOrThrow({
          where: { id: d.operacion_id },
          include: {
            asesor: { select: { usuario_id: true } },
            propiedad: { select: { direccion: true } },
            documento: { select: { id: true, tipo: true, estatus: true } },
          },
        });
        if (decision === 'RECHAZADO')
          await this.notif.enviar(
            [op.asesor.usuario_id],
            'Documento del expediente rechazado',
            `${nombre} de la operación en ${op.propiedad.direccion} fue rechazado: ${obs}`,
            'SISTEMA',
            tx,
            ENLACE.operacion(op.id),
          );
        else if (
          evaluarDocumentacion(this.docs(op), DOCS_EXPEDIENTE_REQUERIDOS)
            .enRegla
        )
          await this.notif.enviar(
            [op.asesor.usuario_id],
            'Expediente aprobado',
            `${op.propiedad.direccion}: el expediente está aprobado. Ya puedes formalizar la operación.`,
            'SISTEMA',
            tx,
            ENLACE.operacion(op.id),
          );
        return { ok: true };
      }

      // ----- Documentación de la propiedad (Fase 2) -----
      const p = await tx.propiedad.findUniqueOrThrow({
        where: { id: d.propiedad_id! },
        include: {
          asesor: { select: { usuario_id: true } },
          documento: { select: { id: true, tipo: true, estatus: true } },
        },
      });
      const asesorUsuario = p.asesor ? [p.asesor.usuario_id] : [];

      if (decision === 'RECHAZADO') {
        if (['ASIGNADA', 'VALORADA'].includes(p.estatus)) {
          await tx.propiedad.update({
            where: { id: p.id },
            data: { estatus: 'EN_PAUSA' },
          });
          await this.bitacora.registrar(
            p.id,
            usuarioId,
            p.estatus,
            'EN_PAUSA',
            `Documento rechazado (${nombre}): ${obs}`,
            tx,
          );
        }
        await this.notif.enviar(
          asesorUsuario,
          'Documento rechazado',
          `${nombre} de ${p.direccion} fue rechazado: ${obs}`,
          'SISTEMA',
          tx,
          ENLACE.caso(p.id),
        );
      } else if (evaluarDocumentacion(this.docs(p)).enRegla) {
        await this.notif.enviar(
          asesorUsuario,
          'Documentación aprobada',
          `${p.direccion}: toda la documentación está aprobada. Ya puedes publicarla.`,
          'SISTEMA',
          tx,
          ENLACE.caso(p.id),
        );
      }
      return { ok: true };
    });
  }

  // ---------- Pausa y reanudación ----------
  /** Pausa por propiedad no habitable u otro motivo del Asesor (renta). */
  async pausar(usuarioId: number, id: number, motivo: string) {
    const p = await this.propiedadDelAsesor(usuarioId, id);
    if (!['ASIGNADA', 'VALORADA'].includes(p.estatus))
      throw new ConflictException('Esta propiedad no se puede pausar ahora.');
    await this.prisma.$transaction(async (tx) => {
      await tx.propiedad.update({
        where: { id },
        data: { estatus: 'EN_PAUSA' },
      });
      await this.bitacora.registrar(
        id,
        usuarioId,
        p.estatus,
        'EN_PAUSA',
        motivo.trim(),
        tx,
      );
      await this.notif.enviar(
        [p.cliente.usuario_id],
        'Tu propiedad está en pausa',
        `Pausamos el proceso de ${p.direccion}: ${motivo.trim()}`,
        'SISTEMA',
        tx,
        ENLACE.misPropiedades,
      );
    });
    return { ok: true };
  }

  async reanudar(usuarioId: number, id: number) {
    const p = await this.propiedadDelAsesor(usuarioId, id);
    if (p.estatus !== 'EN_PAUSA')
      throw new ConflictException('Esta propiedad no está en pausa.');
    const ev = evaluarDocumentacion(this.docs(p));
    if (ev.rechazados.length)
      throw new ConflictException(
        `Aún hay documentos rechazados: ${ev.rechazados.map((t) => NOMBRE_DOCUMENTO[t] ?? t).join(', ')}. Sube versiones corregidas.`,
      );
    const nuevo = this.montoDefinido(p) ? 'VALORADA' : 'ASIGNADA';
    await this.prisma.$transaction(async (tx) => {
      await tx.propiedad.update({ where: { id }, data: { estatus: nuevo } });
      await this.bitacora.registrar(
        id,
        usuarioId,
        'EN_PAUSA',
        nuevo,
        'Pausa resuelta por el Asesor',
        tx,
      );
    });
    return { ok: true, estatus: nuevo };
  }

  // ---------- DI-06 publicarPropiedad ----------
  async publicar(usuarioId: number, id: number) {
    const p = await this.propiedadDelAsesor(usuarioId, id);
    const bloqueos = bloqueosPublicacion({
      estatus: p.estatus,
      montoDefinido: this.montoDefinido(p),
      docs: this.docs(p),
      fotos: await this.prisma.fotografia.count({
        where: { propiedad_id: id },
      }),
    });
    if (bloqueos.length)
      throw new ConflictException({
        message: 'Todavía no se puede publicar.',
        bloqueos,
      });
    // Condición en el UPDATE: dos clics simultáneos no publican dos veces.
    const hecho = await this.prisma.$transaction(async (tx) => {
      const r = await tx.propiedad.updateMany({
        where: { id, estatus: 'VALORADA' },
        data: { estatus: 'PUBLICADA', fecha_publicacion: new Date() },
      });
      if (!r.count) return false;
      await this.bitacora.registrar(
        id,
        usuarioId,
        'VALORADA',
        'PUBLICADA',
        'Documentación aprobada; propiedad publicada',
        tx,
      );
      await this.notif.enviar(
        [p.cliente.usuario_id],
        'Tu propiedad ya está publicada',
        `${p.direccion} ya aparece en el catálogo de SAGI.`,
        'SISTEMA',
        tx,
        ENLACE.misPropiedades,
      );
      return true;
    });
    if (!hecho) throw new ConflictException('La propiedad ya fue publicada.');
    // RF-13: las alertas no deben impedir la publicación si algo falla al avisar.
    await this.catalogo.alertar(id).catch(() => undefined);
    return { ok: true };
  }

  // ---------- Edición de la ficha publicada (RF-09) ----------
  async editarFicha(usuarioId: number, id: number, d: EditarFichaDto) {
    const p = await this.propiedadDelAsesor(usuarioId, id);
    if (p.estatus !== 'PUBLICADA')
      throw new ConflictException(
        'Solo se edita la ficha de una propiedad publicada.',
      );
    const esVenta = p.tipo_operacion === 'VENTA';
    const cambios: { campo: string; antes: string | null; despues: string }[] =
      [];
    const data: Prisma.propiedadUpdateInput = {};

    const nuevoMonto = esVenta ? d.precio : d.monto_renta;
    const montoActual = esVenta ? num(p.precio) : num(p.monto_renta);
    if (nuevoMonto != null && nuevoMonto !== montoActual) {
      data[esVenta ? 'precio' : 'monto_renta'] = nuevoMonto;
      cambios.push({
        campo: esVenta ? 'precio' : 'renta',
        antes: montoActual == null ? null : String(montoActual),
        despues: String(nuevoMonto),
      });
    }
    const desc = d.descripcion?.trim();
    if (desc !== undefined && desc !== (p.descripcion ?? '')) {
      data.descripcion = desc || null;
      cambios.push({
        campo: 'descripcion',
        antes: p.descripcion,
        despues: desc,
      });
    }
    if (!cambios.length) return { ok: true, cambios: 0 };

    await this.prisma.$transaction([
      this.prisma.propiedad.update({ where: { id }, data }),
      this.prisma.historial_edicion.createMany({
        data: cambios.map((c) => ({
          propiedad_id: id,
          usuario_id: usuarioId,
          campo: c.campo,
          valor_anterior: c.antes,
          valor_nuevo: c.despues,
        })),
      }),
    ]);
    return { ok: true, cambios: cambios.length };
  }

  async historialEdicion(usuarioId: number, id: number) {
    await this.propiedadDelAsesor(usuarioId, id);
    return this.prisma.historial_edicion.findMany({
      where: { propiedad_id: id },
      orderBy: { fecha: 'desc' },
      take: 100,
      select: {
        id: true,
        fecha: true,
        campo: true,
        valor_anterior: true,
        valor_nuevo: true,
      },
    });
  }
}
