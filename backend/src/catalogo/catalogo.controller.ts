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
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AuthGuard,
  Permiso,
  UsuarioActual,
  type UsuarioToken,
} from '../autenticacion/roles';
import { CatalogoService } from './catalogo.service';
import { AlertaDto, ConsultaCatalogoDto, GuardarBusquedaDto } from './dto';

@Controller()
@UseGuards(AuthGuard)
@Permiso('catalogo.consultar')
export class CatalogoController {
  constructor(private s: CatalogoService) {}

  @Get('catalogo')
  buscar(@UsuarioActual() u: UsuarioToken, @Query() q: ConsultaCatalogoDto) {
    return this.s.buscar(u.sub, q);
  }

  // Antes de ':id' para que "ciudades" no se interprete como un número.
  @Get('catalogo/ciudades') ciudades() {
    return this.s.ciudades();
  }

  @Get('catalogo/:id')
  ficha(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.ficha(u.sub, id);
  }

  @Get('busquedas') busquedas(@UsuarioActual() u: UsuarioToken) {
    return this.s.misBusquedas(u.sub);
  }

  @Post('busquedas')
  guardar(@UsuarioActual() u: UsuarioToken, @Body() d: GuardarBusquedaDto) {
    return this.s.guardarBusqueda(u.sub, d);
  }

  @Patch('busquedas/:id')
  alerta(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
    @Body() d: AlertaDto,
  ) {
    return this.s.cambiarAlerta(u.sub, id, d.alerta_activa);
  }

  @Delete('busquedas/:id')
  @HttpCode(200)
  borrar(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.s.borrarBusqueda(u.sub, id);
  }
}
