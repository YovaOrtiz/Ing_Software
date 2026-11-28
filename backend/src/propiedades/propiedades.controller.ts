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
  AsignarAsesorDto,
  GuardarBorradorDto,
  RegistrarPropiedadDto,
} from './dto';
import { SubirFotoDto } from '../valoracion/dto';
import { PropiedadesService } from './propiedades.service';

// El límite real lo valida AlmacenService; este tope corta archivos absurdos antes de leerlos.
const SUBIDA = FileInterceptor('archivo', {
  limits: { fileSize: 11 * 1024 * 1024, files: 1 },
});

@Controller()
@UseGuards(AuthGuard)
export class PropiedadesController {
  constructor(private s: PropiedadesService) {}

  // Dueño
  @Post('propiedades')
  @Permiso('propiedades.registrar')
  registrar(
    @UsuarioActual() u: UsuarioToken,
    @Body() d: RegistrarPropiedadDto,
  ) {
    return this.s.registrar(u.sub, d);
  }

  @Get('propiedades/mias')
  @Permiso('propiedades.registrar')
  mias(@UsuarioActual() u: UsuarioToken) {
    return this.s.misPropiedades(u.sub);
  }

  @Get('propiedades/borrador')
  @Permiso('propiedades.registrar')
  borrador(@UsuarioActual() u: UsuarioToken) {
    return this.s.obtenerBorrador(u.sub);
  }

  @Put('propiedades/borrador')
  @Permiso('propiedades.registrar')
  @HttpCode(204)
  async guardar(
    @UsuarioActual() u: UsuarioToken,
    @Body() d: GuardarBorradorDto,
  ) {
    await this.s.guardarBorrador(u.sub, d.datos);
  }

  @Delete('propiedades/borrador')
  @Permiso('propiedades.registrar')
  @HttpCode(204)
  async descartar(@UsuarioActual() u: UsuarioToken) {
    await this.s.borrarBorrador(u.sub);
  }

  @Post('propiedades/:id/fotos')
  @Permiso('propiedades.registrar')
  @UseInterceptors(SUBIDA)
  foto(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() archivo: Express.Multer.File,
    @Body() d: SubirFotoDto,
  ) {
    return this.s.subirFoto(u.sub, id, archivo, d.descripcion);
  }

  @Delete('propiedades/:id/fotos/:fotoId')
  @Permiso('propiedades.registrar')
  @HttpCode(204)
  async quitarFoto(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Param('fotoId', ParseIntPipe) fotoId: number,
  ) {
    await this.s.quitarFoto(u.sub, id, fotoId);
  }

  // Gerente de Plaza
  @Get('gerente/plaza')
  @Permiso('plaza.administrar')
  panel(@UsuarioActual() u: UsuarioToken) {
    return this.s.panelGerente(u.sub);
  }

  @Get('gerente/propiedades/:id')
  @Permiso('plaza.administrar')
  detallePropiedad(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.detallePropiedadGerente(u.sub, id);
  }

  @Get('gerente/asesores/:id')
  @Permiso('plaza.administrar')
  detalleAsesor(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.detalleAsesorGerente(u.sub, id);
  }

  @Post('propiedades/:id/asignar')
  @Permiso('plaza.administrar')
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
  @Permiso('casos.atender')
  casos(@UsuarioActual() u: UsuarioToken) {
    return this.s.casosAsesor(u.sub);
  }

  @Post('propiedades/:id/devolver')
  @Permiso('casos.atender')
  @HttpCode(200)
  devolver(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.rechazarAsignacion(u.sub, id);
  }
}
