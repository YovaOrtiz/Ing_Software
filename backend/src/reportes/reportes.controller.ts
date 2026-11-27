import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles } from '../autenticacion/roles';
import { ReportesService } from './reportes.service';

@Controller('reportes')
@UseGuards(AuthGuard)
@Roles('GERENCIA_COMERCIAL', 'DIRECCION_GENERAL')
export class ReportesController {
  constructor(private s: ReportesService) {}

  @Get('resumen') resumen() {
    return this.s.resumen();
  }
}
