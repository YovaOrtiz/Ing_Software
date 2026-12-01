import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  DOCS_OFERTA_REQUERIDOS,
  TAM_PAGINA_CATALOGO,
  TIPOS_DOC_OFERTA,
  coincideBusqueda,
  estadoSolicitud,
  normalizarTexto,
  type PropiedadBuscable,
} from '../reglas';
import { ENLACE } from '../servicios/enlaces';
import { ServicioNotificaciones } from '../servicios/notificaciones.service';
import type { ConsultaCatalogoDto, GuardarBusquedaDto } from './dto';

const MAX_BUSQUEDAS = 20;
const num = (d: Prisma.Decimal | number | null | undefined) =>
  d == null ? null : Number(d);

type Filtro = 'operacion' | 'ciudad' | 'tipo' | 'precio' | 'administracion';
const ETIQUETA_FILTRO: Record<Filtro, string> = {
  operacion: 'el tipo de operación',
  ciudad: 'la ciudad',
  tipo: 'el tipo de propiedad',
  precio: 'el rango de precio',
  administracion: 'la administración de SAGI',
};

/** Catálogo público de propiedades publicadas. Nunca expone al Dueño ni la dirección exacta (restricción 2.4). */
@Injectable()
export class CatalogoService {
  private log = new Logger('Catalogo');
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

  /** Construye el filtro de la base de datos; `omitir` quita un criterio para calcular sugerencias. */
  private donde(
    f: ConsultaCatalogoDto,
    omitir?: Filtro,
  ): Prisma.propiedadWhereInput {
    const w: Prisma.propiedadWhereInput = { estatus: 'PUBLICADA' };
    if (f.operacion && omitir !== 'operacion') w.tipo_operacion = f.operacion;
    if (f.ciudad?.trim() && omitir !== 'ciudad') w.ciudad = f.ciudad.trim();
    if (f.tipo && omitir !== 'tipo') w.tipo_inmueble = f.tipo;
    if (f.administracion != null && omitir !== 'administracion')
      w.con_administracion = f.administracion;
    if ((f.precioMin != null || f.precioMax != null) && omitir !== 'precio') {
      const rango = {
        ...(f.precioMin != null ? { gte: f.precioMin } : {}),
        ...(f.precioMax != null ? { lte: f.precioMax } : {}),
      };
      const venta = { tipo_operacion: 'VENTA' as const, precio: rango };
      const renta = { tipo_operacion: 'RENTA' as const, monto_renta: rango };
      w.AND = [
        {
          OR:
            f.operacion === 'VENTA'
              ? [venta]
              : f.operacion === 'RENTA'
                ? [renta]
                : [venta, renta],
        },
      ];
    }
    return w;
  }

  // ---------- DI-07 buscarPropiedades ----------
  async buscar(usuarioId: number, f: ConsultaCatalogoDto) {
    await this.cliente(usuarioId);
    if (f.precioMin != null && f.precioMax != null && f.precioMin > f.precioMax)
      throw new BadRequestException(
        'El precio mínimo no puede ser mayor al máximo.',
      );
    const pagina = f.pagina ?? 1;
    const where = this.donde(f);
    const [total, filas] = await Promise.all([
      this.prisma.propiedad.count({ where }),
      this.prisma.propiedad.findMany({
        where,
        orderBy: [{ fecha_publicacion: 'desc' }, { id: 'desc' }],
        skip: (pagina - 1) * TAM_PAGINA_CATALOGO,
        take: TAM_PAGINA_CATALOGO,
        select: {
          id: true,
          tipo_operacion: true,
          tipo_inmueble: true,
          colonia: true,
          ciudad: true,
          precio: true,
          monto_renta: true,
          con_administracion: true,
          fecha_publicacion: true,
          fotografia: { orderBy: { id: 'asc' }, take: 1, select: { id: true } },
        },
      }),
    ]);
    return {
      total,
      pagina,
      paginas: Math.max(1, Math.ceil(total / TAM_PAGINA_CATALOGO)),
      items: filas.map((p) => ({
        id: p.id,
        tipo_operacion: p.tipo_operacion,
        tipo_inmueble: p.tipo_inmueble,
        colonia: p.colonia,
        ciudad: p.ciudad,
        precio: num(p.precio),
        monto_renta: num(p.monto_renta),
        con_administracion: p.con_administracion,
        fotoId: p.fotografia[0]?.id ?? null,
      })),
      sugerencias: total === 0 ? await this.sugerencias(f) : [],
    };
  }

  /** Sin resultados: qué criterio conviene quitar para encontrar propiedades (IU-04). */
  private async sugerencias(f: ConsultaCatalogoDto) {
    const activos: Filtro[] = [];
    if (f.operacion) activos.push('operacion');
    if (f.ciudad?.trim()) activos.push('ciudad');
    if (f.tipo) activos.push('tipo');
    if (f.precioMin != null || f.precioMax != null) activos.push('precio');
    if (f.administracion != null) activos.push('administracion');
    if (activos.length < 1) return [];
    const conteos = await Promise.all(
      activos.map(async (k) => ({
        quitar: k,
        texto: ETIQUETA_FILTRO[k],
        cantidad: await this.prisma.propiedad.count({
          where: this.donde(f, k),
        }),
      })),
    );
    return conteos
      .filter((c) => c.cantidad > 0)
      .sort((a, b) => b.cantidad - a.cantidad);
  }

  /** Las ciudades donde SAGI tiene plaza (siempre) más las de propiedades publicadas, sin repetir. */
  async ciudades() {
    const [plazas, publicadas] = await Promise.all([
      this.prisma.plaza.findMany({ select: { ciudad: true } }),
      this.prisma.propiedad.findMany({
        where: { estatus: 'PUBLICADA' },
        distinct: ['ciudad'],
        select: { ciudad: true },
      }),
    ]);
    // Si coinciden (ignorando mayúsculas y acentos) gana la escritura oficial de la plaza.
    const vistas = new Map<string, string>();
    for (const { ciudad } of [...plazas, ...publicadas]) {
      const clave = normalizarTexto(ciudad);
      if (!vistas.has(clave)) vistas.set(clave, ciudad);
    }
    return [...vistas.values()].sort((a, b) => a.localeCompare(b, 'es'));
  }

  // ---------- Ficha (IU-05) ----------
  async ficha(usuarioId: number, id: number) {
    const c = await this.cliente(usuarioId);
    const prop = await this.prisma.propiedad.findFirst({
      where: { id, estatus: 'PUBLICADA' },
      select: {
        id: true,
        dueno_id: true,
        tipo_operacion: true,
        tipo_inmueble: true,
        colonia: true,
        ciudad: true,
        precio: true,
        monto_renta: true,
        con_administracion: true,
        descripcion: true,
        condiciones: true,
        fecha_publicacion: true,
        asesor: { select: { nombre: true } },
        fotografia: {
          orderBy: { id: 'asc' },
          select: { id: true, descripcion: true },
        },
      },
    });
    if (!prop)
      throw new NotFoundException('Esta propiedad ya no está disponible.');
    const sol = await this.prisma.solicitud_contacto.findUnique({
      where: {
        cliente_id_propiedad_id: { cliente_id: c.id, propiedad_id: id },
      },
    });
    const oferta = await this.prisma.oferta.findFirst({
      where: { cliente_id: c.id, propiedad_id: id, activa: 1 },
      select: {
        id: true,
        estatus: true,
        monto: true,
        monto_contraoferta: true,
      },
    });
    return {
      id: prop.id,
      tipo_operacion: prop.tipo_operacion,
      tipo_inmueble: prop.tipo_inmueble,
      colonia: prop.colonia,
      ciudad: prop.ciudad,
      precio: num(prop.precio),
      monto_renta: num(prop.monto_renta),
      con_administracion: prop.con_administracion,
      descripcion: prop.descripcion,
      condiciones: prop.condiciones,
      fecha_publicacion: prop.fecha_publicacion,
      asesor: prop.asesor?.nombre ?? null,
      fotos: prop.fotografia,
      esMia: prop.dueno_id === c.id,
      oferta: oferta
        ? {
            id: oferta.id,
            estatus: oferta.estatus,
            monto: num(oferta.monto),
            monto_contraoferta: num(oferta.monto_contraoferta),
          }
        : null,
      documentosOferta: {
        requeridos: DOCS_OFERTA_REQUERIDOS[prop.tipo_operacion],
        permitidos: [...TIPOS_DOC_OFERTA],
      },
      solicitud: sol
        ? { estado: estadoSolicitud(sol), fecha: sol.fecha }
        : null,
    };
  }

  // ---------- RF-13 búsquedas guardadas ----------
  async misBusquedas(usuarioId: number) {
    const c = await this.cliente(usuarioId);
    return this.prisma.busqueda_guardada.findMany({
      where: { cliente_id: c.id },
      orderBy: { id: 'desc' },
    });
  }

  async guardarBusqueda(usuarioId: number, d: GuardarBusquedaDto) {
    const c = await this.cliente(usuarioId);
    const hayCriterio =
      d.tipo_operacion ||
      d.ciudad?.trim() ||
      d.tipo_inmueble ||
      d.precio_min != null ||
      d.precio_max != null ||
      d.con_administracion != null;
    if (!hayCriterio)
      throw new BadRequestException(
        'Elige al menos un filtro para guardar la búsqueda.',
      );
    if (
      d.precio_min != null &&
      d.precio_max != null &&
      d.precio_min > d.precio_max
    )
      throw new BadRequestException(
        'El precio mínimo no puede ser mayor al máximo.',
      );
    const total = await this.prisma.busqueda_guardada.count({
      where: { cliente_id: c.id },
    });
    if (total >= MAX_BUSQUEDAS)
      throw new ConflictException(
        `Puedes guardar hasta ${MAX_BUSQUEDAS} búsquedas. Borra alguna para agregar otra.`,
      );
    const b = await this.prisma.busqueda_guardada.create({
      data: {
        cliente_id: c.id,
        tipo_operacion: d.tipo_operacion ?? null,
        ciudad: d.ciudad?.trim() || null,
        tipo_inmueble: d.tipo_inmueble ?? null,
        precio_min: d.precio_min ?? null,
        precio_max: d.precio_max ?? null,
        con_administracion: d.con_administracion ?? null,
        alerta_activa: true,
      },
    });
    return { id: b.id };
  }

  async cambiarAlerta(usuarioId: number, id: number, activa: boolean) {
    const c = await this.cliente(usuarioId);
    const r = await this.prisma.busqueda_guardada.updateMany({
      where: { id, cliente_id: c.id },
      data: { alerta_activa: activa },
    });
    if (!r.count) throw new NotFoundException('No encontramos esa búsqueda.');
    return { ok: true };
  }

  async borrarBusqueda(usuarioId: number, id: number) {
    const c = await this.cliente(usuarioId);
    const r = await this.prisma.busqueda_guardada.deleteMany({
      where: { id, cliente_id: c.id },
    });
    if (!r.count) throw new NotFoundException('No encontramos esa búsqueda.');
    return { ok: true };
  }

  /** Al publicar una propiedad, avisa a quienes tienen una alerta que coincide (una sola vez por persona). */
  async alertar(propiedadId: number) {
    const p = await this.prisma.propiedad.findUnique({
      where: { id: propiedadId },
    });
    if (!p || p.estatus !== 'PUBLICADA') return 0;
    const buscable: PropiedadBuscable = {
      tipo_operacion: p.tipo_operacion,
      tipo_inmueble: p.tipo_inmueble,
      ciudad: p.ciudad,
      precio: num(p.precio),
      monto_renta: num(p.monto_renta),
      con_administracion: p.con_administracion,
    };
    const candidatas = await this.prisma.busqueda_guardada.findMany({
      where: {
        alerta_activa: true,
        cliente_id: { not: p.dueno_id },
        AND: [
          {
            OR: [
              { tipo_operacion: null },
              { tipo_operacion: p.tipo_operacion },
            ],
          },
          { OR: [{ tipo_inmueble: null }, { tipo_inmueble: p.tipo_inmueble }] },
        ],
      },
      include: { cliente: { select: { usuario_id: true } } },
    });
    const usuarios = new Set<number>();
    for (const b of candidatas)
      if (coincideBusqueda(buscable, b as never))
        usuarios.add(b.cliente.usuario_id);
    if (!usuarios.size) return 0;
    const monto = num(p.tipo_operacion === 'VENTA' ? p.precio : p.monto_renta);
    const dinero = monto
      ? new Intl.NumberFormat('es-MX', {
          style: 'currency',
          currency: 'MXN',
          maximumFractionDigits: 0,
        }).format(monto)
      : '';
    await this.notif.enviar(
      [...usuarios],
      'Nueva propiedad que te puede interesar',
      `Se publicó ${p.tipo_operacion === 'VENTA' ? 'una propiedad en venta' : 'una propiedad en renta'} en ${[p.colonia, p.ciudad].filter(Boolean).join(', ')}${dinero ? ` por ${dinero}` : ''}. Búscala en el catálogo.`,
      'SISTEMA',
      undefined,
      ENLACE.fichaCatalogo(p.id),
    );
    this.log.log(`${usuarios.size} alerta(s) por la propiedad ${p.id}`);
    return usuarios.size;
  }
}
