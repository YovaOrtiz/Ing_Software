import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { CambiarContrasenaDto, LoginDto, RegistroDto } from './dto';
import { AuthGuard, UsuarioActual, type UsuarioToken } from './roles';

const COOKIE = 'sagi_refresh';
const opciones = (maxAge: number) => ({
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/api/auth',
  maxAge,
});

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  private entregar(
    res: Response,
    t: { access: string; refresh: string; refreshMaxAgeMs: number },
  ) {
    res.cookie(COOKIE, t.refresh, opciones(t.refreshMaxAgeMs));
    return { accessToken: t.access };
  }

  @Post('registro')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async registro(
    @Body() d: RegistroDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.entregar(res, await this.auth.registro(d));
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(
    @Body() d: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.entregar(res, await this.auth.login(d, req.ip));
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.entregar(res, await this.auth.refrescar(req.cookies?.[COOKIE]));
  }

  @Post('cambiar-contrasena')
  @UseGuards(AuthGuard)
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async cambiarContrasena(
    @UsuarioActual() u: UsuarioToken,
    @Body() d: CambiarContrasenaDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.entregar(res, await this.auth.cambiarContrasena(u.sub, d));
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[COOKIE]);
    res.clearCookie(COOKIE, { path: '/api/auth' });
  }

  @Get('yo')
  @UseGuards(AuthGuard)
  yo(@UsuarioActual() u: UsuarioToken) {
    return this.auth.perfil(u.sub);
  }
}
