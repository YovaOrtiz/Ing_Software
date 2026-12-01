import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { ENLACE } from '../servicios/enlaces';
import { ServicioNotificaciones } from '../servicios/notificaciones.service';
import { CreditosService } from '../creditos/creditos.service';
import { RentasService } from '../rentas/rentas.service';
import { OfertasService } from '../ofertas/ofertas.service';
import { AgendaService } from '../agenda/agenda.service';
import {
  DIAS_SIN_OFERTAS,
  HORAS_ESCALAMIENTO,
  HORAS_RECORDATORIO_BORRADOR,
  ahoraLocal,
  necesitaAvisoSinOfertas,
  sumarDias,
  necesitaEscalarSolicitud,
} from '../reglas';

@Injectable()
export class TareasService {
  private log = new Logger('Tareas');
  constructor(
    private prisma: PrismaService,
    private notif: ServicioNotificaciones,
    private agenda: AgendaService,
    private ofertas: OfertasService,
    private creditos: CreditosService,
    private rentas: RentasService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async cadaHora() {
    await this.recordarBorradores();
    await this.escalarSinAsignar();
    await this.escalarSolicitudes();
    // RF-14: recordatorio de cita al Dueño o Cliente cuando falta menos de un día.
    await this.agenda.recordarVisitas();
    // Ext. 10a: oferta sin respuesta del Dueño → recordatorio al Asesor.
    await this.ofertas.recordarOfertas();
    // RNF-08: refleja lo que respondió la financiera. RF-22: marca atrasos y avisa.
    await this.creditos.actualizarPendientes();
    await this.rentas.marcarAtrasos();
    // RNF-04: recordatorio antes del vencimiento. RF-10: propiedad publicada sin ofertas.
    await this.rentas.recordarPagos();
    await this.avisarSinOfertas();
  }

  /** CU-01 ext. 1a: registro abandonado → recordatorio a las 24 h (una sola vez). */
  async recordarBorradores(ahora = new Date()) {
    const limite = new Date(
      ahora.getTime() - HORAS_RECORDATORIO_BORRADOR * 36e5,
    );
    const pendientes = await this.prisma.borrador_propiedad.findMany({
      where: { actualizado: { lt: limite }, recordatorio_enviado: false },
    });
    for (const b of pendientes) {
      await this.notif.enviar(
        [b.usuario_id],
        'Tu registro quedó a medias',
        'Guardamos tu avance. Entra y termina de registrar tu propiedad en un par de minutos.',
        'SISTEMA',
        undefined,
        ENLACE.registrarPropiedad,
      );
      await this.prisma.borrador_propiedad.update({
        where: { id: b.id },
        data: { recordatorio_enviado: true },
      });
    }
    if (pendientes.length)
      this.log.log(`${pendientes.length} recordatorio(s) de borrador`);
    return pendientes.length;
  }

  /** CU-01/02 ext. 3b: el Gerente no asignó en 24 h → se escala a Gerencia Comercial (una sola vez). */
  async escalarSinAsignar(ahora = new Date()) {
    const limite = new Date(ahora.getTime() - HORAS_ESCALAMIENTO * 36e5);
    const props = await this.prisma.propiedad.findMany({
      where: {
        estatus: 'REGISTRADA',
        asesor_id: null,
        escalada_en: null,
        fecha_registro: { lt: limite },
      },
      include: { plaza: true },
    });
    if (!props.length) return 0;
    const destinatarios = await this.notif.idsPorRol('GERENCIA_COMERCIAL');
    for (const p of props) {
      await this.notif.enviar(
        destinatarios,
        'Propiedad sin asesor por más de 24 horas',
        `La propiedad en ${p.direccion}, ${p.ciudad} lleva más de 24 h sin asignarse${p.plaza ? ` en ${p.plaza.nombre}` : ''}.`,
        'SISTEMA',
        undefined,
        p.plaza ? ENLACE.reportes : ENLACE.sinPlaza,
      );
      await this.prisma.propiedad.update({
        where: { id: p.id },
        data: { escalada_en: ahora },
      });
    }
    this.log.log(`${props.length} propiedad(es) escalada(s)`);
    return props.length;
  }

  /**
   * Un cliente que pidió contacto y lleva HORAS_ESCALAMIENTO h en NUEVA sin visita agendada: se avisa UNA sola vez al
   * Gerente de la plaza (`escalada_en` guarda cuándo). El Gerente supervisa; ya no confirma.
   */
  async escalarSolicitudes(ahora = new Date()) {
    const limite = new Date(ahora.getTime() - HORAS_ESCALAMIENTO * 36e5);
    const candidatas = await this.prisma.solicitud_contacto.findMany({
      where: { estatus: 'NUEVA', escalada_en: null, fecha: { lte: limite } },
      include: {
        cliente: { select: { nombre: true } },
        asesor: { select: { nombre: true } },
        propiedad: {
          select: {
            colonia: true,
            ciudad: true,
            plaza: {
              select: { gerente_plaza: { select: { usuario_id: true } } },
            },
          },
        },
      },
    });
    let n = 0;
    for (const s of candidatas) {
      const conVisita =
        (await this.prisma.visita.count({
          where: {
            cliente_id: s.cliente_id,
            propiedad_id: s.propiedad_id,
            motivo: 'VISITA_CLIENTE',
            estatus: { in: ['PROGRAMADA', 'CONFIRMADA', 'REPROGRAMADA'] },
          },
        })) > 0;
      if (
        !necesitaEscalarSolicitud(
          {
            estatus: s.estatus,
            fecha: s.fecha,
            escaladaEn: s.escalada_en,
            conVisita,
          },
          ahora,
        )
      )
        continue;
      const gerente = s.propiedad.plaza?.gerente_plaza.usuario_id;
      if (!gerente) continue; // sin plaza no hay a quién avisar
      // Condición en el UPDATE: si dos ejecuciones coinciden, solo una avisa.
      const r = await this.prisma.solicitud_contacto.updateMany({
        where: { id: s.id, escalada_en: null },
        data: { escalada_en: ahora },
      });
      if (!r.count) continue;
      const lugar = [s.propiedad.colonia, s.propiedad.ciudad]
        .filter(Boolean)
        .join(', ');
      await this.notif.enviar(
        [gerente],
        'Cliente sin visita agendada por más de 24 horas',
        `${s.cliente.nombre} pidió contacto por la propiedad en ${lugar} (asesor: ${s.asesor.nombre}) y lleva más de 24 h sin visita agendada.`,
        'SISTEMA',
        undefined,
        ENLACE.solicitudes,
      );
      n++;
    }
    if (n) this.log.log(`${n} solicitud(es) sin visita escalada(s)`);
    return n;
  }

  /** RF-10: propiedad publicada sin ninguna oferta tras 60 días → aviso al Asesor y al Gerente (se repite cada 60 días). */
  async avisarSinOfertas(hoy = ahoraLocal().fecha) {
    const limite = sumarDias(hoy, -DIAS_SIN_OFERTAS);
    const candidatas = await this.prisma.propiedad.findMany({
      where: {
        estatus: 'PUBLICADA',
        fecha_publicacion: { lte: new Date(`${limite}T00:00:00.000Z`) },
        oferta: { none: {} },
      },
      include: {
        asesor: {
          select: {
            usuario_id: true,
            plaza: {
              select: { gerente_plaza: { select: { usuario_id: true } } },
            },
          },
        },
      },
    });
    let n = 0;
    for (const p of candidatas) {
      const publicada = p.fecha_publicacion?.toISOString().slice(0, 10) ?? null;
      const ultimo = p.aviso_sin_ofertas_en?.toISOString().slice(0, 10) ?? null;
      if (
        !p.asesor ||
        !necesitaAvisoSinOfertas(
          { fechaPublicacion: publicada, ultimoAviso: ultimo },
          hoy,
        )
      )
        continue;
      // Condición en el UPDATE: si dos ejecuciones coinciden, solo una avisa.
      const r = await this.prisma.propiedad.updateMany({
        where: { id: p.id, aviso_sin_ofertas_en: p.aviso_sin_ofertas_en },
        data: { aviso_sin_ofertas_en: new Date() },
      });
      if (!r.count) continue;
      await this.notif.enviarA(
        [
          { ids: [p.asesor.usuario_id], enlace: ENLACE.caso(p.id) },
          {
            ids: [p.asesor.plaza.gerente_plaza.usuario_id],
            enlace: ENLACE.gerentePropiedad(p.id),
          },
        ],
        'Propiedad sin ofertas',
        `La propiedad en ${p.direccion}, ${p.ciudad} lleva más de ${DIAS_SIN_OFERTAS} días publicada sin recibir ofertas. Conviene revisar el precio, las fotos o la difusión.`,
      );
      n++;
    }
    if (n) this.log.log(`${n} propiedad(es) sin ofertas`);
    return n;
  }
}
