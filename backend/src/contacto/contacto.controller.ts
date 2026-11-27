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
  Roles,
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
  @Roles('DUENO_CLIENTE')
  solicitar(@UsuarioActual() u: UsuarioToken, @Body() d: SolicitarContactoDto) {
    return this.s.solicitar(u.sub, d.propiedadId, d.mensaje);
  }

  @Get('solicitudes/mias')
  @Roles('DUENO_CLIENTE')
  mias(@UsuarioActual() u: UsuarioToken) {
    return this.s.mias(u.sub);
  }

  @Get('gerente/solicitudes')
  @Roles('GERENTE_PLAZA')
  pendientes(@UsuarioActual() u: UsuarioToken) {
    return this.s.pendientesGerente(u.sub);
  }

  @Post('gerente/solicitudes/:id/confirmar')
  @Roles('GERENTE_PLAZA')
  @HttpCode(200)
  confirmar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: ConfirmarSolicitudDto,
  ) {
    return this.s.confirmar(u.sub, id, d.asesorId);
  }

  @Get('asesor/interesados')
  @Roles('ASESOR')
  interesados(@UsuarioActual() u: UsuarioToken) {
    return this.s.interesados(u.sub);
  }

  @Patch('asesor/interesados/:id/atender')
  @Roles('ASESOR')
  @HttpCode(200)
  atender(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.atender(u.sub, id);
  }
}
