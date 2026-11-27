import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard, Permiso } from '../autenticacion/roles';
import { ReportesService } from './reportes.service';

@Controller('reportes')
@UseGuards(AuthGuard)
@Permiso('reportes.ver')
export class ReportesController {
  constructor(private s: ReportesService) {}

  @Get('resumen') resumen() {
    return this.s.resumen();
  }
}
