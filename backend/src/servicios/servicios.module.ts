import { Global, Module } from '@nestjs/common';
import { BitacoraEstatus } from './bitacora-estatus.service';
import { ServicioNotificaciones } from './notificaciones.service';

@Global()
@Module({
  providers: [ServicioNotificaciones, BitacoraEstatus],
  exports: [ServicioNotificaciones, BitacoraEstatus],
})
export class ServiciosModule {}
