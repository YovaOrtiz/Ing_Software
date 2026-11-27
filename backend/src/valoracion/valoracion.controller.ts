import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import {
  AuthGuard,
  Permiso,
  UsuarioActual,
  type UsuarioToken,
} from '../autenticacion/roles';
import {
  EditarFichaDto,
  PausarDto,
  RevisarDocumentoDto,
  SubirDocumentoDto,
  SubirFotoDto,
  ValoracionDto,
} from './dto';
import { ValoracionService } from './valoracion.service';

// El límite real por tipo lo valida AlmacenService; este tope corta archivos absurdos antes de leerlos.
const SUBIDA = FileInterceptor('archivo', {
  limits: { fileSize: 11 * 1024 * 1024, files: 1 },
});

@Controller()
@UseGuards(AuthGuard)
export class ValoracionController {
  constructor(private s: ValoracionService) {}

  // ---- Asesor: casos y ficha de trabajo ----
  @Get('asesor/valoraciones') @Permiso('valoracion.gestionar') casos(
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.s.misCasos(u.sub);
  }

  @Get('asesor/propiedades/:id')
  @Permiso('valoracion.gestionar')
  ficha(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.ficha(u.sub, id);
  }

  @Put('asesor/propiedades/:id/valoracion')
  @Permiso('valoracion.gestionar')
  valorar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: ValoracionDto,
  ) {
    return this.s.registrarValoracion(u.sub, id, d);
  }

  @Post('asesor/propiedades/:id/fotos')
  @Permiso('valoracion.gestionar')
  @UseInterceptors(SUBIDA)
  foto(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() archivo: Express.Multer.File,
    @Body() d: SubirFotoDto,
  ) {
    return this.s.subirFoto(u.sub, id, archivo, d.descripcion);
  }

  @Delete('asesor/propiedades/:id/fotos/:fotoId')
  @Permiso('valoracion.gestionar')
  quitarFoto(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Param('fotoId', ParseIntPipe) fotoId: number,
  ) {
    return this.s.quitarFoto(u.sub, id, fotoId);
  }

  @Post('asesor/propiedades/:id/documentos')
  @Permiso('valoracion.gestionar')
  @UseInterceptors(SUBIDA)
  documento(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() archivo: Express.Multer.File,
    @Body() d: SubirDocumentoDto,
  ) {
    return this.s.subirDocumento(u.sub, id, d.tipo, archivo);
  }

  @Post('asesor/propiedades/:id/pausar')
  @Permiso('valoracion.gestionar')
  @HttpCode(200)
  pausar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: PausarDto,
  ) {
    return this.s.pausar(u.sub, id, d.motivo);
  }

  @Post('asesor/propiedades/:id/reanudar')
  @Permiso('valoracion.gestionar')
  @HttpCode(200)
  reanudar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.reanudar(u.sub, id);
  }

  @Post('asesor/propiedades/:id/publicar')
  @Permiso('valoracion.gestionar')
  @HttpCode(200)
  publicar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.publicar(u.sub, id);
  }

  @Patch('asesor/propiedades/:id/ficha')
  @Permiso('valoracion.gestionar')
  editar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: EditarFichaDto,
  ) {
    return this.s.editarFicha(u.sub, id, d);
  }

  @Get('asesor/propiedades/:id/historial-edicion')
  @Permiso('valoracion.gestionar')
  historial(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.historialEdicion(u.sub, id);
  }

  // ---- Área Legal ----
  @Get('legal/documentos') @Permiso('legal.revisar') cola() {
    return this.s.colaLegal();
  }

  @Patch('legal/documentos/:id')
  @Permiso('legal.revisar')
  @HttpCode(200)
  revisar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: RevisarDocumentoDto,
  ) {
    return this.s.revisar(u.sub, id, d.decision, d.observaciones);
  }

  // ---- Visor de archivos (con permiso por pertenencia) ----
  @Get('documentos/:id/archivo')
  @Permiso('archivos.ver')
  async verDocumento(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
    @Req() req: Request,
  ) {
    this.enviar(res, await this.s.rutaDocumento(u.sub, u, id, req.ip));
  }

  @Get('fotos/:id/archivo')
  @Permiso('archivos.ver')
  async verFoto(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
  ) {
    this.enviar(res, await this.s.rutaFoto(u.sub, u, id));
  }

  private enviar(res: Response, ruta: string) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(ruta);
  }
}
