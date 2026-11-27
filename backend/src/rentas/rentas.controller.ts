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
import { AuthGuard, Roles } from '../autenticacion/roles';
import { RegistrarPagoDto } from './dto';
import { RentasService } from './rentas.service';

@Controller('admin')
@UseGuards(AuthGuard)
@Roles('GERENCIA_ADMIN_PROPIEDADES')
export class RentasController {
  constructor(private s: RentasService) {}

  @Get('contratos') contratos() {
    return this.s.contratos();
  }

  @Get('contratos/:id')
  detalle(@Param('id', ParseIntPipe) id: number) {
    return this.s.detalle(id);
  }

  @Post('pagos/:id/pagar')
  @HttpCode(200)
  pagar(@Param('id', ParseIntPipe) id: number, @Body() d: RegistrarPagoDto) {
    return this.s.registrarPago(id, d.fecha_pago);
  }
}
