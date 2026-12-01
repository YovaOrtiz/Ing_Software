import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  AuthGuard,
  Permiso,
  UsuarioActual,
  type UsuarioToken,
} from '../autenticacion/roles';
import { AsignarPlazaDto, RechazarSinPlazaDto } from './dto';
import { PlazasService } from './plazas.service';

@Controller('comercial/sin-plaza')
@UseGuards(AuthGuard)
@Permiso('plazas.resolver')
export class PlazasController {
  constructor(private s: PlazasService) {}

  @Get()
  pendientes() {
    return this.s.pendientes();
  }

  @Post(':id/rechazar')
  @HttpCode(200)
  rechazar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: RechazarSinPlazaDto,
  ) {
    return this.s.rechazar(u.sub, id, d.nota);
  }

  @Post(':id/asignar')
  @HttpCode(200)
  asignar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: AsignarPlazaDto,
  ) {
    return this.s.asignar(u.sub, id, d.plazaId);
  }
}
