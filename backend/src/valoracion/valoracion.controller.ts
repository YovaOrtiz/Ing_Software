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
  Roles,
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
  @Get('asesor/valoraciones') @Roles('ASESOR') casos(
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.s.misCasos(u.sub);
  }

  @Get('asesor/propiedades/:id')
  @Roles('ASESOR')
  ficha(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.ficha(u.sub, id);
  }

  @Put('asesor/propiedades/:id/valoracion')
  @Roles('ASESOR')
  valorar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: ValoracionDto,
  ) {
    return this.s.registrarValoracion(u.sub, id, d);
  }

  @Post('asesor/propiedades/:id/fotos')
  @Roles('ASESOR')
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
  @Roles('ASESOR')
  quitarFoto(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Param('fotoId', ParseIntPipe) fotoId: number,
  ) {
    return this.s.quitarFoto(u.sub, id, fotoId);
  }

  @Post('asesor/propiedades/:id/documentos')
  @Roles('ASESOR')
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
  @Roles('ASESOR')
  @HttpCode(200)
  pausar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: PausarDto,
  ) {
    return this.s.pausar(u.sub, id, d.motivo);
  }

  @Post('asesor/propiedades/:id/reanudar')
  @Roles('ASESOR')
  @HttpCode(200)
  reanudar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.reanudar(u.sub, id);
  }

  @Post('asesor/propiedades/:id/publicar')
  @Roles('ASESOR')
  @HttpCode(200)
  publicar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.publicar(u.sub, id);
  }

  @Patch('asesor/propiedades/:id/ficha')
  @Roles('ASESOR')
  editar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: EditarFichaDto,
  ) {
    return this.s.editarFicha(u.sub, id, d);
  }

  @Get('asesor/propiedades/:id/historial-edicion')
  @Roles('ASESOR')
  historial(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.historialEdicion(u.sub, id);
  }

  // ---- Área Legal ----
  @Get('legal/documentos') @Roles('AREA_LEGAL') cola() {
    return this.s.colaLegal();
  }

  @Patch('legal/documentos/:id')
  @Roles('AREA_LEGAL')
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
  @Roles('AREA_LEGAL', 'ASESOR', 'GERENTE_PLAZA', 'DUENO_CLIENTE')
  async verDocumento(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
    @Req() req: Request,
  ) {
    this.enviar(res, await this.s.rutaDocumento(u.sub, u.rol, id, req.ip));
  }

  @Get('fotos/:id/archivo')
  @Roles('AREA_LEGAL', 'ASESOR', 'GERENTE_PLAZA', 'DUENO_CLIENTE')
  async verFoto(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
  ) {
    this.enviar(res, await this.s.rutaFoto(u.sub, u.rol, id));
  }

  private enviar(res: Response, ruta: string) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(ruta);
  }
}
