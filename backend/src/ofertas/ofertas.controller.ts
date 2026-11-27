import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  AuthGuard,
  Permiso,
  UsuarioActual,
  type UsuarioToken,
} from '../autenticacion/roles';
import { TIPOS_DOC_OFERTA } from '../reglas';
import {
  DecisionOfertaDto,
  PresentarOfertaDto,
  ResponderOfertaDto,
} from './dto';
import { OfertasService } from './ofertas.service';

// Un archivo por tipo de documento. El tamaño y el contenido real los valida AlmacenService.
const SUBIDA = FileFieldsInterceptor(
  TIPOS_DOC_OFERTA.map((name) => ({ name, maxCount: 1 })),
  { limits: { fileSize: 11 * 1024 * 1024, files: TIPOS_DOC_OFERTA.length } },
);

@Controller()
@UseGuards(AuthGuard)
export class OfertasController {
  constructor(private s: OfertasService) {}

  @Post('ofertas')
  @Permiso('ofertas.presentar')
  @UseInterceptors(SUBIDA)
  presentar(
    @UsuarioActual() u: UsuarioToken,
    @Body() d: PresentarOfertaDto,
    @UploadedFiles() archivos: Record<string, Express.Multer.File[]>,
  ) {
    return this.s.presentar(u.sub, d.propiedadId, d.monto, archivos);
  }

  @Get('ofertas/mias')
  @Permiso('ofertas.presentar')
  mias(@UsuarioActual() u: UsuarioToken) {
    return this.s.mias(u.sub);
  }

  @Post('ofertas/:id/responder')
  @Permiso('ofertas.presentar')
  @HttpCode(200)
  responder(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: ResponderOfertaDto,
  ) {
    return this.s.responder(u.sub, id, d.accion, d.monto);
  }

  @Get('asesor/ofertas')
  @Permiso('ofertas.gestionar')
  delAsesor(@UsuarioActual() u: UsuarioToken) {
    return this.s.delAsesor(u.sub);
  }

  @Post('asesor/ofertas/:id/decision')
  @Permiso('ofertas.gestionar')
  @HttpCode(200)
  decidir(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: DecisionOfertaDto,
  ) {
    return this.s.decidir(u.sub, id, d.decision, d.monto_contraoferta);
  }
}
