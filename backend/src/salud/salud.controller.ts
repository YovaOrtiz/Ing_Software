import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';

/** Punto de salud para contenedores y monitoreo: responde 200 solo si la base de datos contesta. No expone datos. */
@Controller('salud')
@SkipThrottle()
export class SaludController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async salud() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { estado: 'ok' };
  }
}
