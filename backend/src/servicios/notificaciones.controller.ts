import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import {
  AuthGuard,
  UsuarioActual,
  type UsuarioToken,
} from '../autenticacion/roles';
import { ServicioNotificaciones } from './notificaciones.service';

@Controller('notificaciones')
@UseGuards(AuthGuard)
export class NotificacionesController {
  constructor(private n: ServicioNotificaciones) {}

  @Get() async listar(@UsuarioActual() u: UsuarioToken) {
    const [items, noLeidas] = await Promise.all([
      this.n.listar(u.sub),
      this.n.noLeidas(u.sub),
    ]);
    return { noLeidas, items };
  }

  @Patch('leer-todas') @HttpCode(204) async todas(
    @UsuarioActual() u: UsuarioToken,
  ) {
    await this.n.marcarTodas(u.sub);
  }

  @Patch(':id/leer')
  @HttpCode(204)
  async una(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    await this.n.marcarLeida(u.sub, id);
  }
}
