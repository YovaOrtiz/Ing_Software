import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  AuthGuard,
  Permiso,
  UsuarioActual,
  type UsuarioToken,
} from '../autenticacion/roles';
import { CreditosService } from './creditos.service';
import { SolicitarCreditoDto } from './dto';

@Controller()
@UseGuards(AuthGuard)
@Permiso('creditos.gestionar')
export class CreditosController {
  constructor(private s: CreditosService) {}

  @Get('instituciones') instituciones() {
    return this.s.instituciones();
  }

  @Post('asesor/operaciones/:id/creditos')
  solicitar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: SolicitarCreditoDto,
  ) {
    return this.s.solicitar(u.sub, id, d.institucionId, d.monto);
  }

  @Post('asesor/operaciones/:id/creditos/:creditoId/actualizar')
  @HttpCode(200)
  actualizar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Param('creditoId', ParseIntPipe) creditoId: number,
  ) {
    return this.s.actualizar(u.sub, id, creditoId);
  }

  @Post('asesor/operaciones/:id/pago-contado')
  @HttpCode(200)
  contado(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.pagarDeContado(u.sub, id);
  }
}
