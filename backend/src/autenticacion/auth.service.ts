import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
  ConflictException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CambiarContrasenaDto, LoginDto, RegistroDto } from './dto';

const ACCESS_MIN = 15;
const REFRESH_DIAS = 7;
const MAX_FALLOS = 5;
const VENTANA_MIN = 15;
const sha = (t: string) => createHash('sha256').update(t).digest('hex');

@Injectable()
export class AuthService {
  // Hash de relleno: si el correo no existe se verifica igual contra este, para que el tiempo de respuesta
  // no revele si una cuenta existe.
  private relleno = argon2.hash(randomBytes(16).toString('hex'));

  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
  ) {}

  private async emitir(u: { id: number }) {
    const access = await this.jwt.signAsync(
      { sub: u.id },
      {
        secret: process.env.JWT_SECRET,
        expiresIn: `${ACCESS_MIN}m`,
        algorithm: 'HS256',
      },
    );
    const refresh = randomBytes(48).toString('base64url');
    await this.prisma.refresh_token.create({
      data: {
        usuario_id: u.id,
        hash_token: sha(refresh),
        expira: new Date(Date.now() + REFRESH_DIAS * 864e5),
      },
    });
    return { access, refresh, refreshMaxAgeMs: REFRESH_DIAS * 864e5 };
  }

  async registro(d: RegistroDto) {
    const correo = d.correo.toLowerCase().trim();
    if (await this.prisma.usuario.findUnique({ where: { correo } }))
      throw new ConflictException(
        'Ese correo ya está registrado. Intenta iniciar sesión.',
      );
    const hash = await argon2.hash(d.contrasena);
    // El registro público solo crea Dueño/Cliente (nunca roles internos).
    const u = await this.prisma.usuario.create({
      data: {
        correo,
        hash_contrasena: hash,
        rol: { connect: { codigo: 'DUENO_CLIENTE' } },
        cliente: {
          create: { nombre: d.nombre.trim(), telefono: d.telefono, correo },
        },
      },
    });
    return this.emitir(u);
  }

  async login(d: LoginDto, ip?: string) {
    const correo = d.correo.toLowerCase().trim();
    const desde = new Date(Date.now() - VENTANA_MIN * 60000);
    const fallos = await this.prisma.bitacora_acceso.count({
      where: { correo, evento: 'LOGIN_FALLIDO', fecha: { gte: desde } },
    });
    if (fallos >= MAX_FALLOS)
      throw new HttpException(
        'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
        HttpStatus.TOO_MANY_REQUESTS,
      );

    const u = await this.prisma.usuario.findUnique({ where: { correo } });
    // Siempre se verifica un hash (el de la cuenta o el de relleno): así el tiempo de respuesta no
    // revela si el correo existe.
    const coincide = u
      ? await argon2.verify(u.hash_contrasena, d.contrasena)
      : (await argon2.verify(await this.relleno, d.contrasena), false);
    const ok = u && u.activo && coincide;
    if (!ok) {
      await this.prisma.bitacora_acceso.create({
        data: {
          usuario_id: u?.id ?? null,
          correo,
          evento: 'LOGIN_FALLIDO',
          ip,
        },
      });
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }
    await this.prisma.bitacora_acceso.create({
      data: { usuario_id: u.id, correo, evento: 'LOGIN_OK', ip },
    });
    return this.emitir(u);
  }

  /**
   * Cambio de contraseña. Se pide la actual (si alguien deja una sesión abierta no puede quedarse con la
   * cuenta), se cierran TODAS las demás sesiones y se abre una nueva para quien la cambió.
   * Responde 400 (no 401) cuando la actual no coincide: un 401 haría que la interfaz intentara renovar la sesión.
   */
  async cambiarContrasena(usuarioId: number, d: CambiarContrasenaDto) {
    const u = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
    });
    if (!(await argon2.verify(u.hash_contrasena, d.actual)))
      throw new BadRequestException('La contraseña actual no es correcta.');
    if (d.nueva === d.actual)
      throw new BadRequestException(
        'La contraseña nueva debe ser distinta de la actual.',
      );
    const hash = await argon2.hash(d.nueva);
    await this.prisma.$transaction([
      this.prisma.usuario.update({
        where: { id: u.id },
        data: { hash_contrasena: hash },
      }),
      this.prisma.refresh_token.updateMany({
        where: { usuario_id: u.id, revocado: false },
        data: { revocado: true },
      }),
    ]);
    return this.emitir(u);
  }

  /** Rotación: el refresh usado se revoca y se emite uno nuevo. */
  async refrescar(token?: string) {
    if (!token)
      throw new UnauthorizedException('Inicia sesión para continuar.');
    const rt = await this.prisma.refresh_token.findUnique({
      where: { hash_token: sha(token) },
      include: { usuario: true },
    });
    if (!rt || rt.revocado || rt.expira < new Date() || !rt.usuario.activo) {
      if (rt?.revocado)
        // reutilización de un token ya usado: se cierran todas las sesiones del usuario
        await this.prisma.refresh_token.updateMany({
          where: { usuario_id: rt.usuario_id },
          data: { revocado: true },
        });
      throw new UnauthorizedException(
        'Tu sesión expiró. Inicia sesión de nuevo.',
      );
    }
    await this.prisma.refresh_token.update({
      where: { id: rt.id },
      data: { revocado: true },
    });
    return this.emitir(rt.usuario);
  }

  async logout(token?: string) {
    if (!token) return;
    const rt = await this.prisma.refresh_token.findUnique({
      where: { hash_token: sha(token) },
    });
    if (!rt) return;
    await this.prisma.refresh_token.update({
      where: { id: rt.id },
      data: { revocado: true },
    });
    await this.prisma.bitacora_acceso.create({
      data: { usuario_id: rt.usuario_id, evento: 'LOGOUT' },
    });
  }

  async perfil(id: number) {
    const u = await this.prisma.usuario.findUnique({
      where: { id },
      select: {
        id: true,
        correo: true,
        rol: {
          select: {
            codigo: true,
            nombre: true,
            descripcion: true,
            permisos: { select: { permiso: { select: { codigo: true } } } },
          },
        },
        cliente: { select: { nombre: true } },
        asesor: { select: { nombre: true } },
        gerente_plaza: { select: { nombre: true } },
        secretaria: { select: { nombre: true } },
      },
    });
    if (!u) throw new UnauthorizedException();
    const nombre =
      u.cliente?.nombre ??
      u.asesor?.nombre ??
      u.gerente_plaza?.nombre ??
      u.secretaria?.nombre ??
      u.correo;
    return {
      id: u.id,
      correo: u.correo,
      rol: u.rol.codigo,
      rolNombre: u.rol.nombre,
      rolDescripcion: u.rol.descripcion,
      permisos: u.rol.permisos.map((p) => p.permiso.codigo).sort(),
      nombre,
    };
  }
}
