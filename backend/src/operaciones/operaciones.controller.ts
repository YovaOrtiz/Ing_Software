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
  Permiso,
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

  @Get('notarios') @Permiso('operaciones.gestionar') notarios() {
    return this.s.notarios();
  }

  @Post('asesor/ofertas/:id/operacion')
  @Permiso('operaciones.gestionar')
  iniciar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: IniciarOperacionDto,
  ) {
    return this.s.iniciar(u.sub, id, d);
  }

  @Get('asesor/operaciones/:id')
  @Permiso('operaciones.gestionar')
  ficha(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.ficha(u.sub, id);
  }

  @Post('asesor/operaciones/:id/documentos')
  @Permiso('operaciones.gestionar')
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
  @Permiso('operaciones.gestionar')
  @HttpCode(200)
  formalizar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: FormalizarDto,
  ) {
    return this.s.formalizar(u.sub, id, d.fecha_firma);
  }

  @Post('asesor/operaciones/:id/posponer')
  @Permiso('operaciones.gestionar')
  @HttpCode(200)
  posponer(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: MotivoDto,
  ) {
    return this.s.posponer(u.sub, id, d.motivo);
  }

  @Post('asesor/operaciones/:id/reanudar')
  @Permiso('operaciones.gestionar')
  @HttpCode(200)
  reanudar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.reanudar(u.sub, id);
  }

  @Post('asesor/operaciones/:id/cancelar')
  @Permiso('operaciones.gestionar')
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
  @Permiso('comisiones.consultar')
  comisiones() {
    return this.s.comisiones();
  }

  @Post('comercial/comisiones')
  @Permiso('comisiones.definir')
  @HttpCode(200)
  cambiar(@Body() d: ComisionConfigDto) {
    return this.s.cambiarComisiones(d);
  }
}
