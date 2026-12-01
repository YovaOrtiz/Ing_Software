import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './autenticacion/auth.module';
import { ServiciosModule } from './servicios/servicios.module';
import { NotificacionesController } from './servicios/notificaciones.controller';
import { PropiedadesController } from './propiedades/propiedades.controller';
import { PropiedadesService } from './propiedades/propiedades.service';
import { PlazasController } from './plazas/plazas.controller';
import { PlazasService } from './plazas/plazas.service';
import { TareasService } from './tareas/tareas.service';
import { AgendaController } from './agenda/agenda.controller';
import { AgendaService } from './agenda/agenda.service';
import { AlmacenService } from './archivos/almacen.service';
import { CatalogoController } from './catalogo/catalogo.controller';
import { CatalogoService } from './catalogo/catalogo.service';
import { ContactoController } from './contacto/contacto.controller';
import { ContactoService } from './contacto/contacto.service';
import { FabricaFinanciera } from './adaptadores/fabrica';
import { CreditosController } from './creditos/creditos.controller';
import { CreditosService } from './creditos/creditos.service';
import { SaludController } from './salud/salud.controller';
import { ReportesController } from './reportes/reportes.controller';
import { ReportesService } from './reportes/reportes.service';
import { RentasController } from './rentas/rentas.controller';
import { RentasService } from './rentas/rentas.service';
import { OfertasController } from './ofertas/ofertas.controller';
import { OfertasService } from './ofertas/ofertas.service';
import { OperacionesController } from './operaciones/operaciones.controller';
import { OperacionesService } from './operaciones/operaciones.service';
import { ValoracionController } from './valoracion/valoracion.controller';
import { ValoracionService } from './valoracion/valoracion.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    // THROTTLE_LIMIT permite subir el tope solo en pruebas de carga; en producción se deja el valor por defecto.
    ThrottlerModule.forRoot([
      { ttl: 60000, limit: Number(process.env.THROTTLE_LIMIT ?? 120) },
    ]),
    PrismaModule,
    ServiciosModule,
    AuthModule,
  ],
  controllers: [
    PropiedadesController,
    PlazasController,
    NotificacionesController,
    AgendaController,
    ValoracionController,
    CatalogoController,
    ContactoController,
    OfertasController,
    OperacionesController,
    CreditosController,
    RentasController,
    ReportesController,
    SaludController,
  ],
  providers: [
    PropiedadesService,
    PlazasService,
    AgendaService,
    AlmacenService,
    ValoracionService,
    CatalogoService,
    ContactoService,
    OfertasService,
    OperacionesService,
    FabricaFinanciera,
    CreditosService,
    RentasService,
    ReportesService,
    TareasService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
