import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

type Cliente = Pick<PrismaService, 'cambio_estatus'>;

/** RNF-01: cada cambio de estatus y cada reasignación de asesor deja huella. */
@Injectable()
export class BitacoraEstatus {
  constructor(private prisma: PrismaService) {}

  registrar(
    propiedadId: number,
    usuarioId: number,
    anterior: string | null,
    nuevo: string,
    motivo: string,
    db: Cliente = this.prisma,
    motivoInterno?: string,
  ) {
    return db.cambio_estatus.create({
      data: {
        propiedad_id: propiedadId,
        usuario_id: usuarioId,
        estatus_anterior: anterior,
        estatus_nuevo: nuevo,
        motivo: motivo.slice(0, 255),
        motivo_interno: motivoInterno?.slice(0, 255) ?? null,
      },
    });
  }
}
