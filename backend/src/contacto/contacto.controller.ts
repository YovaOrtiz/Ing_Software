import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  AuthGuard,
  Permiso,
  UsuarioActual,
  type UsuarioToken,
} from '../autenticacion/roles';
import { ContactoService } from './contacto.service';
import { ConfirmarSolicitudDto, SolicitarContactoDto } from './dto';

@Controller()
@UseGuards(AuthGuard)
export class ContactoController {
  constructor(private s: ContactoService) {}

  @Post('solicitudes')
  @Permiso('contacto.solicitar')
  solicitar(@UsuarioActual() u: UsuarioToken, @Body() d: SolicitarContactoDto) {
    return this.s.solicitar(u.sub, d.propiedadId, d.mensaje);
  }

  @Get('solicitudes/mias')
  @Permiso('contacto.solicitar')
  mias(@UsuarioActual() u: UsuarioToken) {
    return this.s.mias(u.sub);
  }

  @Get('gerente/solicitudes')
  @Permiso('solicitudes.confirmar')
  pendientes(@UsuarioActual() u: UsuarioToken) {
    return this.s.pendientesGerente(u.sub);
  }

  @Post('gerente/solicitudes/:id/confirmar')
  @Permiso('solicitudes.confirmar')
  @HttpCode(200)
  confirmar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: ConfirmarSolicitudDto,
  ) {
    return this.s.confirmar(u.sub, id, d.asesorId);
  }

  @Get('asesor/interesados')
  @Permiso('interesados.atender')
  interesados(@UsuarioActual() u: UsuarioToken) {
    return this.s.interesados(u.sub);
  }

  @Patch('asesor/interesados/:id/atender')
  @Permiso('interesados.atender')
  @HttpCode(200)
  atender(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.atender(u.sub, id);
  }
}
