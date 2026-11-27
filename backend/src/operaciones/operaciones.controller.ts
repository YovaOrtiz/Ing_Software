import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  AuthGuard,
  Roles,
  UsuarioActual,
  type UsuarioToken,
} from '../autenticacion/roles';
import {
  ComisionConfigDto,
  FormalizarDto,
  IniciarOperacionDto,
  MotivoDto,
  SubirExpedienteDto,
} from './dto';
import { OperacionesService } from './operaciones.service';

const SUBIDA = FileInterceptor('archivo', {
  limits: { fileSize: 11 * 1024 * 1024, files: 1 },
});

@Controller()
@UseGuards(AuthGuard)
export class OperacionesController {
  constructor(private s: OperacionesService) {}

  @Get('notarios') @Roles('ASESOR') notarios() {
    return this.s.notarios();
  }

  @Post('asesor/ofertas/:id/operacion')
  @Roles('ASESOR')
  iniciar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: IniciarOperacionDto,
  ) {
    return this.s.iniciar(u.sub, id, d);
  }

  @Get('asesor/operaciones/:id')
  @Roles('ASESOR')
  ficha(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.ficha(u.sub, id);
  }

  @Post('asesor/operaciones/:id/documentos')
  @Roles('ASESOR')
  @UseInterceptors(SUBIDA)
  documento(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() archivo: Express.Multer.File,
    @Body() d: SubirExpedienteDto,
  ) {
    return this.s.subirDocumento(u.sub, id, d.tipo, archivo);
  }

  @Post('asesor/operaciones/:id/formalizar')
  @Roles('ASESOR')
  @HttpCode(200)
  formalizar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: FormalizarDto,
  ) {
    return this.s.formalizar(u.sub, id, d.fecha_firma);
  }

  @Post('asesor/operaciones/:id/posponer')
  @Roles('ASESOR')
  @HttpCode(200)
  posponer(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: MotivoDto,
  ) {
    return this.s.posponer(u.sub, id, d.motivo);
  }

  @Post('asesor/operaciones/:id/reanudar')
  @Roles('ASESOR')
  @HttpCode(200)
  reanudar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.reanudar(u.sub, id);
  }

  @Post('asesor/operaciones/:id/cancelar')
  @Roles('ASESOR')
  @HttpCode(200)
  cancelar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: MotivoDto,
  ) {
    return this.s.cancelar(u.sub, id, d.motivo);
  }

  // Porcentajes de comisión: los define Gerencia Comercial; Dirección General los consulta.
  @Get('comercial/comisiones')
  @Roles('GERENCIA_COMERCIAL', 'DIRECCION_GENERAL')
  comisiones() {
    return this.s.comisiones();
  }

  @Post('comercial/comisiones')
  @Roles('GERENCIA_COMERCIAL')
  @HttpCode(200)
  cambiar(@Body() d: ComisionConfigDto) {
    return this.s.cambiarComisiones(d);
  }
}
