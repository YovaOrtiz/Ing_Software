import { Injectable, Logger } from '@nestjs/common';
import { notificacion_canal } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { esEnlaceValido } from './enlaces';

type Cliente = Pick<PrismaService, 'notificacion'>;

/** Fabricación pura (GRASP): evita que el dominio dependa del correo o la mensajería. */
@Injectable()
export class ServicioNotificaciones {
  private log = new Logger('Notificaciones');
  constructor(private prisma: PrismaService) {}

  /**
   * Registra el aviso dentro de la app. El correo real se conectará después; por ahora se simula en el log.
   * `enlace` es la ruta de la pantalla a la que lleva el aviso al tocarlo (ver `ENLACE`).
   */
  async enviar(
    usuarioIds: number[],
    asunto: string,
    mensaje: string,
    canal: notificacion_canal = 'SISTEMA',
    db: Cliente = this.prisma,
    enlace?: string,
  ) {
    await this.enviarA(
      [{ ids: usuarioIds, enlace }],
      asunto,
      mensaje,
      canal,
      db,
    );
  }

  /**
   * El mismo aviso para personas con roles distintos: cada grupo recibe el enlace que SU rol puede abrir
   * (por ejemplo, el asesor va a su caso y el gerente a la propiedad de su plaza). Nadie recibe el aviso dos veces.
   */
  async enviarA(
    grupos: { ids: number[]; enlace?: string }[],
    asunto: string,
    mensaje: string,
    canal: notificacion_canal = 'SISTEMA',
    db: Cliente = this.prisma,
  ) {
    const vistos = new Set<number>();
    const data: {
      usuario_id: number;
      asunto: string;
      mensaje: string;
      canal: notificacion_canal;
      enlace: string | null;
    }[] = [];
    for (const g of grupos) {
      const enlace = g.enlace && esEnlaceValido(g.enlace) ? g.enlace : null;
      for (const usuario_id of new Set(g.ids)) {
        if (vistos.has(usuario_id)) continue;
        vistos.add(usuario_id);
        data.push({ usuario_id, asunto, mensaje, canal, enlace });
      }
    }
    if (!data.length) return;
    await db.notificacion.createMany({ data });
    this.log.log(`→ ${data.length} destinatario(s): ${asunto}`);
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
