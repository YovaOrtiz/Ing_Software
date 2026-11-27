import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AuthGuard,
  Roles,
  UsuarioActual,
  type UsuarioToken,
} from '../autenticacion/roles';
import { AgendaService } from './agenda.service';
import { AgendarVisitaDto, ConsultaAgendaDto, ReprogramarDto } from './dto';

@Controller()
@UseGuards(AuthGuard)
export class AgendaController {
  constructor(private s: AgendaService) {}

  @Get('agenda/asesores') @Roles('SECRETARIA') asesores() {
    return this.s.asesores();
  }

  @Get('agenda/visitas')
  @Roles('SECRETARIA')
  visitas(@Query() q: ConsultaAgendaDto) {
    return this.s.visitasDia(q.asesorId, q.fecha);
  }

  @Get('agenda/por-agendar')
  @Roles('SECRETARIA')
  porAgendar(@Query('asesorId', ParseIntPipe) asesorId: number) {
    return this.s.porAgendar(asesorId);
  }

  @Post('visitas')
  @Roles('SECRETARIA')
  agendar(@UsuarioActual() u: UsuarioToken, @Body() d: AgendarVisitaDto) {
    return this.s.agendar(u.sub, d);
  }

  @Patch('visitas/:id/reprogramar')
  @Roles('SECRETARIA')
  @HttpCode(200)
  reprogramar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: ReprogramarDto,
  ) {
    return this.s.reprogramar(u.sub, id, d);
  }

  @Patch('visitas/:id/confirmar')
  @Roles('SECRETARIA')
  @HttpCode(200)
  confirmar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.confirmar(u.sub, id);
  }

  @Patch('visitas/:id/cancelar')
  @Roles('SECRETARIA')
  @HttpCode(200)
  cancelar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.cancelar(u.sub, id);
  }

  @Get('asesor/visitas')
  @Roles('ASESOR')
  mias(@UsuarioActual() u: UsuarioToken) {
    return this.s.proximasDelAsesor(u.sub);
  }
}
