import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';

/** Lo que el guardia deja en la solicitud: quién es y qué puede hacer, según LA BASE DE DATOS. */
export interface UsuarioToken {
  sub: number;
  /** Código del rol (p. ej. ASESOR). Viene de la base, no del token. */
  rol: string;
  permisos: ReadonlySet<string>;
}

export const PERMISO_KEY = 'permiso';

/** Cada ruta pide un permiso (tabla `permiso`); los roles los reciben en `rol_permiso`. */
export const Permiso = (codigo: string) => SetMetadata(PERMISO_KEY, codigo);

interface SolicitudAutenticada {
  headers: Record<string, string | undefined>;
  usuario?: UsuarioToken;
}

/** Entrega el usuario ya validado por AuthGuard. */
export const UsuarioActual = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UsuarioToken =>
    ctx.switchToHttp().getRequest<SolicitudAutenticada>()
      .usuario as UsuarioToken,
);

/**
 * Los permisos se leen de la base de datos, con una caché corta: un cambio de rol hecho en la base
 * (UPDATE usuario SET rol_id…, INSERT en rol_permiso…) surte efecto en segundos, sin reiniciar nada.
 */
const VIDA_CACHE_MS = Number(process.env.PERMISOS_CACHE_MS ?? 5000);
const cache = new Map<number, { hasta: number; datos: Acceso | null }>();
interface Acceso {
  rol: string;
  permisos: Set<string>;
}

/** Exige un access token válido y, si la ruta pide un @Permiso, que el rol del usuario lo tenga. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private jwt: JwtService,
    private reflector: Reflector,
    private prisma: PrismaService,
  ) {}

  private async acceso(id: number): Promise<Acceso | null> {
    const hit = cache.get(id);
    if (hit && hit.hasta > Date.now()) return hit.datos;
    const u = await this.prisma.usuario.findUnique({
      where: { id },
      select: {
        activo: true,
        rol: {
          select: {
            codigo: true,
            activo: true,
            permisos: { select: { permiso: { select: { codigo: true } } } },
          },
        },
      },
    });
    const datos =
      u?.activo && u.rol.activo
        ? {
            rol: u.rol.codigo,
            permisos: new Set(u.rol.permisos.map((p) => p.permiso.codigo)),
          }
        : null;
    cache.set(id, { hasta: Date.now() + VIDA_CACHE_MS, datos });
    return datos;
  }

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<SolicitudAutenticada>();
    const h = req.headers['authorization'];
    if (!h?.startsWith('Bearer '))
      throw new UnauthorizedException('Inicia sesión para continuar.');
    let sub: number;
    try {
      const payload = await this.jwt.verifyAsync<{ sub: number }>(h.slice(7), {
        secret: process.env.JWT_SECRET,
        algorithms: ['HS256'], // evita que se acepte otro algoritmo (p. ej. «none»)
      });
      sub = payload.sub;
    } catch {
      throw new UnauthorizedException(
        'Tu sesión expiró. Inicia sesión de nuevo.',
      );
    }
    const a = await this.acceso(sub);
    if (!a)
      throw new UnauthorizedException(
        'Tu cuenta no está activa. Contacta a un administrador.',
      );
    req.usuario = { sub, rol: a.rol, permisos: a.permisos };
    const requerido = this.reflector.getAllAndOverride<string | undefined>(
      PERMISO_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (requerido && !a.permisos.has(requerido))
      throw new ForbiddenException('No tienes permiso para ver esto.');
    return true;
  }
}
