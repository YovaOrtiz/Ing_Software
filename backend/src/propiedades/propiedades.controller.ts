import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  AuthGuard,
  Roles,
  UsuarioActual,
  type UsuarioToken,
} from '../autenticacion/roles';
import {
  AsignarAsesorDto,
  GuardarBorradorDto,
  RegistrarPropiedadDto,
} from './dto';
import { PropiedadesService } from './propiedades.service';

@Controller()
@UseGuards(AuthGuard)
export class PropiedadesController {
  constructor(private s: PropiedadesService) {}

  // Dueño
  @Post('propiedades')
  @Roles('DUENO_CLIENTE')
  registrar(
    @UsuarioActual() u: UsuarioToken,
    @Body() d: RegistrarPropiedadDto,
  ) {
    return this.s.registrar(u.sub, d);
  }

  @Get('propiedades/mias')
  @Roles('DUENO_CLIENTE')
  mias(@UsuarioActual() u: UsuarioToken) {
    return this.s.misPropiedades(u.sub);
  }

  @Get('propiedades/borrador')
  @Roles('DUENO_CLIENTE')
  borrador(@UsuarioActual() u: UsuarioToken) {
    return this.s.obtenerBorrador(u.sub);
  }

  @Put('propiedades/borrador')
  @Roles('DUENO_CLIENTE')
  @HttpCode(204)
  async guardar(
    @UsuarioActual() u: UsuarioToken,
    @Body() d: GuardarBorradorDto,
  ) {
    await this.s.guardarBorrador(u.sub, d.datos);
  }

  @Delete('propiedades/borrador')
  @Roles('DUENO_CLIENTE')
  @HttpCode(204)
  async descartar(@UsuarioActual() u: UsuarioToken) {
    await this.s.borrarBorrador(u.sub);
  }

  // Gerente de Plaza
  @Get('gerente/plaza')
  @Roles('GERENTE_PLAZA')
  panel(@UsuarioActual() u: UsuarioToken) {
    return this.s.panelGerente(u.sub);
  }

  @Post('propiedades/:id/asignar')
  @Roles('GERENTE_PLAZA')
  @HttpCode(200)
  asignar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: AsignarAsesorDto,
  ) {
    return this.s.asignar(u.sub, id, d);
  }

  // Asesor
  @Get('asesor/casos')
  @Roles('ASESOR')
  casos(@UsuarioActual() u: UsuarioToken) {
    return this.s.casosAsesor(u.sub);
  }

  @Post('propiedades/:id/devolver')
  @Roles('ASESOR')
  @HttpCode(200)
  devolver(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.rechazarAsignacion(u.sub, id);
  }
}
