import { Injectable, Logger } from '@nestjs/common';
import { notificacion_canal } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type Cliente = Pick<PrismaService, 'notificacion'>;

/** Fabricación pura (GRASP): evita que el dominio dependa del correo o la mensajería. */
@Injectable()
export class ServicioNotificaciones {
  private log = new Logger('Notificaciones');
  constructor(private prisma: PrismaService) {}

  /** Registra el aviso dentro de la app. El correo real se conectará después; por ahora se simula en el log. */
  async enviar(
    usuarioIds: number[],
    asunto: string,
    mensaje: string,
    canal: notificacion_canal = 'SISTEMA',
    db: Cliente = this.prisma,
  ) {
    const ids = [...new Set(usuarioIds)];
    if (!ids.length) return;
    await db.notificacion.createMany({
      data: ids.map((usuario_id) => ({ usuario_id, asunto, mensaje, canal })),
    });
    this.log.log(`→ ${ids.length} destinatario(s): ${asunto}`);
  }

  async idsPorRol(
    codigoRol: string,
    db: Pick<PrismaService, 'usuario'> = this.prisma,
  ) {
    return (
      await db.usuario.findMany({
        where: { rol: { codigo: codigoRol, activo: true }, activo: true },
        select: { id: true },
      })
    ).map((u) => u.id);
  }

  listar(usuarioId: number) {
    return this.prisma.notificacion.findMany({
      where: { usuario_id: usuarioId },
      orderBy: { fecha: 'desc' },
      take: 50,
    });
  }

  noLeidas(usuarioId: number) {
    return this.prisma.notificacion.count({
      where: { usuario_id: usuarioId, leida: false },
    });
  }

  marcarLeida(usuarioId: number, id: number) {
    return this.prisma.notificacion.updateMany({
      where: { id, usuario_id: usuarioId },
      data: { leida: true },
    });
  }

  marcarTodas(usuarioId: number) {
    return this.prisma.notificacion.updateMany({
      where: { usuario_id: usuarioId, leida: false },
      data: { leida: true },
    });
  }
}
