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
import { ReasignarSolicitudDto, SolicitarContactoDto } from './dto';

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
  solicitudes(@UsuarioActual() u: UsuarioToken) {
    return this.s.solicitudesGerente(u.sub);
  }

  @Post('gerente/solicitudes/:id/reasignar')
  @Permiso('solicitudes.confirmar')
  @HttpCode(200)
  reasignar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: ReasignarSolicitudDto,
  ) {
    return this.s.reasignar(u.sub, id, d.asesorId);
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
