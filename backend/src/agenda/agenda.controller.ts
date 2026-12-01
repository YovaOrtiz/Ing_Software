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
  Permiso,
  UsuarioActual,
  type UsuarioToken,
} from '../autenticacion/roles';
import { AgendaService } from './agenda.service';
import {
  AgendarVisitaClienteDto,
  AgendarVisitaDto,
  ConsultaAgendaDto,
  RangoAgendaDto,
  ReprogramarDto,
} from './dto';

@Controller()
@UseGuards(AuthGuard)
export class AgendaController {
  constructor(private s: AgendaService) {}

  @Get('agenda/asesores') @Permiso('agenda.gestionar') asesores() {
    return this.s.asesores();
  }

  @Get('agenda/visitas')
  @Permiso('agenda.gestionar')
  visitas(@Query() q: ConsultaAgendaDto) {
    return this.s.visitasDia(q.asesorId, q.fecha);
  }

  @Get('agenda/visitas-rango')
  @Permiso('agenda.gestionar')
  visitasRango(@Query() q: RangoAgendaDto) {
    return this.s.visitasRango(q.desde, q.hasta, q.asesorId);
  }

  @Get('agenda/por-agendar')
  @Permiso('agenda.gestionar')
  porAgendar(
    @Query('asesorId', new ParseIntPipe({ optional: true })) asesorId?: number,
  ) {
    return this.s.porAgendar(asesorId);
  }

  @Get('agenda/clientes-por-agendar')
  @Permiso('agenda.gestionar')
  clientesPorAgendar(
    @Query('asesorId', new ParseIntPipe({ optional: true })) asesorId?: number,
  ) {
    return this.s.clientesPorAgendar(asesorId);
  }

  @Post('visitas/cliente')
  @Permiso('agenda.gestionar')
  agendarCliente(
    @UsuarioActual() u: UsuarioToken,
    @Body() d: AgendarVisitaClienteDto,
  ) {
    return this.s.agendarCliente(u.sub, d);
  }

  @Post('visitas')
  @Permiso('agenda.gestionar')
  agendar(@UsuarioActual() u: UsuarioToken, @Body() d: AgendarVisitaDto) {
    return this.s.agendar(u.sub, d);
  }

  @Patch('visitas/:id/reprogramar')
  @Permiso('agenda.gestionar')
  @HttpCode(200)
  reprogramar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: ReprogramarDto,
  ) {
    return this.s.reprogramar(u.sub, id, d);
  }

  @Patch('visitas/:id/confirmar')
  @Permiso('agenda.gestionar')
  @HttpCode(200)
  confirmar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.confirmar(u.sub, id);
  }

  @Patch('visitas/:id/cancelar')
  @Permiso('agenda.gestionar')
  @HttpCode(200)
  cancelar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.cancelar(u.sub, id);
  }

  @Get('asesor/visitas')
  @Permiso('casos.atender')
  mias(@UsuarioActual() u: UsuarioToken) {
    return this.s.proximasDelAsesor(u.sub);
  }
}
