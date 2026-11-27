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
import { usuario_rol } from '@prisma/client';

export interface UsuarioToken {
  sub: number;
  rol: usuario_rol;
}

export const ROLES_KEY = 'roles';

interface SolicitudAutenticada {
  headers: Record<string, string | undefined>;
  usuario?: UsuarioToken;
}

/** Entrega el usuario del token ya validado por AuthGuard. */
export const UsuarioActual = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UsuarioToken =>
    ctx.switchToHttp().getRequest<SolicitudAutenticada>()
      .usuario as UsuarioToken,
);
export const Roles = (...roles: usuario_rol[]) => SetMetadata(ROLES_KEY, roles);

/** Exige un access token válido y, si hay @Roles, que el rol coincida. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private jwt: JwtService,
    private reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<SolicitudAutenticada>();
    const h = req.headers['authorization'];
    if (!h?.startsWith('Bearer '))
      throw new UnauthorizedException('Inicia sesión para continuar.');
    let payload: UsuarioToken;
    try {
      payload = await this.jwt.verifyAsync(h.slice(7), {
        secret: process.env.JWT_SECRET,
        algorithms: ['HS256'], // evita que se acepte otro algoritmo (p. ej. «none»)
      });
    } catch {
      throw new UnauthorizedException(
        'Tu sesión expiró. Inicia sesión de nuevo.',
      );
    }
    req.usuario = payload;
    const roles = this.reflector.getAllAndOverride<usuario_rol[]>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (roles?.length && !roles.includes(payload.rol))
      throw new ForbiddenException('No tienes permiso para ver esto.');
    return true;
  }
}
