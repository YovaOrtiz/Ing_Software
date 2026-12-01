import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { esPasado, ahoraLocal, hayTraslape, horaValida } from '../reglas';
import { ENLACE } from '../servicios/enlaces';
import { ServicioNotificaciones } from '../servicios/notificaciones.service';

const aFecha = (f: string) => new Date(`${f}T00:00:00.000Z`);
const aHora = (h: string) => new Date(`1970-01-01T${h}:00.000Z`);
const txtFecha = (d: Date) => d.toISOString().slice(0, 10);
const txtHora = (d: Date) => d.toISOString().slice(11, 16);
const bonita = (f: string) =>
  new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(aFecha(f));

/** Agenda del Asesor: la Secretaria agenda, el Asesor es experto en su calendario (GRASP Experto). */
@Injectable()
export class AgendaService {
  constructor(
    private prisma: PrismaService,
    private notif: ServicioNotificaciones,
  ) {}

  private async secretaria(usuarioId: number) {
    const s = await this.prisma.secretaria.findUnique({
      where: { usuario_id: usuarioId },
    });
    if (!s)
      throw new ForbiddenException('Tu cuenta no tiene perfil de secretaria.');
    return s;
  }

  asesores() {
    return this.prisma.asesor.findMany({
      orderBy: { nombre: 'asc' },
      select: { id: true, nombre: true, plaza: { select: { nombre: true } } },
    });
  }

  async visitasDia(asesorId: number, fecha: string) {
    const vs = await this.prisma.visita.findMany({
      where: {
        asesor_id: asesorId,
        fecha: aFecha(fecha),
        estatus: { not: 'CANCELADA' },
      },
      orderBy: { hora: 'asc' },
      include: {
        propiedad: {
          select: {
            id: true,
            direccion: true,
            colonia: true,
            ciudad: true,
            cliente: { select: { nombre: true, telefono: true } },
          },
        },
      },
    });
    return vs.map((v) => ({
      id: v.id,
      hora: txtHora(v.hora),
      estatus: v.estatus,
      motivo: v.motivo,
      propiedad: {
        id: v.propiedad.id,
        direccion: v.propiedad.direccion,
        colonia: v.propiedad.colonia,
        ciudad: v.propiedad.ciudad,
      },
      dueno: v.propiedad.cliente,
    }));
  }

  /** Propiedades del asesor que aún no tienen visita de valoración vigente. */
  async porAgendar(asesorId: number) {
    return this.prisma.propiedad.findMany({
      where: {
        asesor_id: asesorId,
        estatus: 'ASIGNADA',
        visita: {
          none: { motivo: 'VALORACION', estatus: { not: 'CANCELADA' } },
        },
      },
      orderBy: { fecha_registro: 'asc' },
      select: {
        id: true,
        direccion: true,
        colonia: true,
        ciudad: true,
        tipo_inmueble: true,
        tipo_operacion: true,
        cliente: { select: { nombre: true } },
      },
    });
  }

  private mensajeTraslape(
    asesor: string,
    fecha: string,
    hora: string,
    direccion?: string,
  ) {
    return `${asesor} ya tiene una visita el ${bonita(fecha)} a las ${hora}${direccion ? ` (${direccion})` : ''}. Elige otro horario.`;
  }

  private validarHorario(fecha: string, hora: string) {
    if (Number.isNaN(aFecha(fecha).getTime()))
      throw new BadRequestException('Elige una fecha válida.');
    if (!horaValida(hora))
      throw new BadRequestException(
        'El horario de visitas es de 8:00 a 19:00, cada 30 minutos.',
      );
    if (esPasado(fecha, hora))
      throw new BadRequestException(
        'Esa fecha y hora ya pasaron. Elige un horario futuro.',
      );
  }

  private async chocaConOtra(
    asesorId: number,
    fecha: string,
    hora: string,
    ignorarId?: number,
  ) {
    const mismas = await this.prisma.visita.findMany({
      where: {
        asesor_id: asesorId,
        fecha: aFecha(fecha),
        hora: aHora(hora),
        estatus: { not: 'CANCELADA' },
        ...(ignorarId ? { id: { not: ignorarId } } : {}),
      },
      include: { propiedad: { select: { direccion: true } } },
    });
    const lista = mismas.map((v) => ({
      id: v.id,
      fecha: txtFecha(v.fecha),
      hora: txtHora(v.hora),
      estatus: v.estatus,
    }));
    return hayTraslape(lista, fecha, hora, ignorarId)
      ? mismas[0].propiedad.direccion
      : null;
  }

  // ---------- DI-03 agendarVisita ----------
  async agendar(
    usuarioId: number,
    d: { propiedadId: number; fecha: string; hora: string },
  ) {
    const sec = await this.secretaria(usuarioId);
    this.validarHorario(d.fecha, d.hora);
    const p = await this.prisma.propiedad.findUnique({
      where: { id: d.propiedadId },
      include: {
        asesor: true,
        cliente: true,
        visita: {
          where: { motivo: 'VALORACION', estatus: { not: 'CANCELADA' } },
        },
      },
    });
    if (!p) throw new NotFoundException('No encontramos esa propiedad.');
    if (!p.asesor)
      throw new ConflictException(
        'Esta propiedad aún no tiene asesor. Debe asignarla el Gerente.',
      );
    if (p.estatus !== 'ASIGNADA')
      throw new ConflictException(
        'Solo se agenda la visita de valoración de propiedades recién asignadas.',
      );
    if (p.visita.length)
      throw new ConflictException(
        'Esta propiedad ya tiene una visita agendada. Usa «Reprogramar».',
      );

    const choque = await this.chocaConOtra(p.asesor.id, d.fecha, d.hora);
    if (choque)
      throw new ConflictException(
        this.mensajeTraslape(p.asesor.nombre, d.fecha, d.hora, choque),
      );
    try {
      const v = await this.prisma.visita.create({
        data: {
          propiedad_id: p.id,
          asesor_id: p.asesor.id,
          secretaria_id: sec.id,
          fecha: aFecha(d.fecha),
          hora: aHora(d.hora),
          motivo: 'VALORACION',
          estatus: 'PROGRAMADA',
        },
      });
      await this.avisar(
        p,
        `Visita de valoración agendada`,
        `Tu visita de valoración será el ${bonita(d.fecha)} a las ${d.hora} con ${p.asesor.nombre}.`,
        `Visita agendada: ${p.direccion}, el ${bonita(d.fecha)} a las ${d.hora}.`,
      );
      return { id: v.id };
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      )
        throw new ConflictException(
          this.mensajeTraslape(p.asesor.nombre, d.fecha, d.hora),
        ); // carrera entre dos secretarias
      throw e;
    }
  }

  private async avisar(
    p: {
      cliente: { usuario_id: number };
      asesor: { usuario_id: number } | null;
    },
    asunto: string,
    paraDueno: string,
    paraAsesor: string,
  ) {
    await this.notif.enviar(
      [p.cliente.usuario_id],
      asunto,
      paraDueno,
      'SISTEMA',
      undefined,
      ENLACE.misPropiedades,
    );
    if (p.asesor)
      await this.notif.enviar(
        [p.asesor.usuario_id],
        asunto,
        paraAsesor,
        'SISTEMA',
        undefined,
        ENLACE.casos,
      );
  }

  private async cargarVisita(id: number) {
    const v = await this.prisma.visita.findUnique({
      where: { id },
      include: {
        asesor: true,
        propiedad: { include: { cliente: true, asesor: true } },
      },
    });
    if (!v) throw new NotFoundException('No encontramos esa visita.');
    return v;
  }

  // ---------- Reprogramar / confirmar / cancelar (RF-14) ----------
  async reprogramar(
    usuarioId: number,
    id: number,
    d: { fecha: string; hora: string },
  ) {
    await this.secretaria(usuarioId);
    const v = await this.cargarVisita(id);
    if (['CANCELADA', 'REALIZADA'].includes(v.estatus))
      throw new ConflictException('Esta visita ya no se puede mover.');
    this.validarHorario(d.fecha, d.hora);
    const choque = await this.chocaConOtra(v.asesor_id, d.fecha, d.hora, id);
    if (choque)
      throw new ConflictException(
        this.mensajeTraslape(v.asesor.nombre, d.fecha, d.hora, choque),
      );
    try {
      await this.prisma.visita.update({
        where: { id },
        data: {
          fecha: aFecha(d.fecha),
          hora: aHora(d.hora),
          estatus: 'REPROGRAMADA',
          recordatorio_enviado: false,
        },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      )
        throw new ConflictException(
          this.mensajeTraslape(v.asesor.nombre, d.fecha, d.hora),
        );
      throw e;
    }
    await this.avisar(
      v.propiedad,
      'Cambió tu visita',
      `Tu visita se movió al ${bonita(d.fecha)} a las ${d.hora}.`,
      `Visita reprogramada: ${v.propiedad.direccion}, ahora el ${bonita(d.fecha)} a las ${d.hora}.`,
    );
    return { ok: true };
  }

  async confirmar(usuarioId: number, id: number) {
    await this.secretaria(usuarioId);
    const v = await this.cargarVisita(id);
    if (!['PROGRAMADA', 'REPROGRAMADA'].includes(v.estatus))
      throw new ConflictException('Esta visita ya está confirmada o cerrada.');
    await this.prisma.visita.update({
      where: { id },
      data: { estatus: 'CONFIRMADA' },
    });
    const f = txtFecha(v.fecha),
      h = txtHora(v.hora);
    await this.avisar(
      v.propiedad,
      'Visita confirmada',
      `Confirmamos tu visita del ${bonita(f)} a las ${h}. ¡Te esperamos!`,
      `Visita confirmada: ${v.propiedad.direccion}, el ${bonita(f)} a las ${h}.`,
    );
    return { ok: true };
  }

  async cancelar(usuarioId: number, id: number) {
    await this.secretaria(usuarioId);
    const v = await this.cargarVisita(id);
    if (['CANCELADA', 'REALIZADA'].includes(v.estatus))
      throw new ConflictException('Esta visita ya está cerrada.');
    await this.prisma.visita.update({
      where: { id },
      data: { estatus: 'CANCELADA' },
    });
    await this.avisar(
      v.propiedad,
      'Visita cancelada',
      'Tu visita se canceló. Tu asesor te contactará para acordar otra fecha.',
      `Visita cancelada: ${v.propiedad.direccion}. Quedó libre ese horario.`,
    );
    return { ok: true };
  }

  // ---------- Vista del Asesor ----------
  async proximasDelAsesor(usuarioId: number) {
    const a = await this.prisma.asesor.findUnique({
      where: { usuario_id: usuarioId },
    });
    if (!a)
      throw new ForbiddenException('Tu cuenta no tiene perfil de asesor.');
    const hoy = ahoraLocal().fecha;
    const vs = await this.prisma.visita.findMany({
      where: {
        asesor_id: a.id,
        fecha: { gte: aFecha(hoy) },
        estatus: { in: ['PROGRAMADA', 'CONFIRMADA', 'REPROGRAMADA'] },
      },
      orderBy: [{ fecha: 'asc' }, { hora: 'asc' }],
      take: 30,
      include: {
        propiedad: {
          select: {
            id: true,
            direccion: true,
            ciudad: true,
            cliente: { select: { nombre: true, telefono: true } },
          },
        },
      },
    });
    return vs.map((v) => ({
      id: v.id,
      fecha: txtFecha(v.fecha),
      hora: txtHora(v.hora),
      estatus: v.estatus,
      propiedad: {
        id: v.propiedad.id,
        direccion: v.propiedad.direccion,
        ciudad: v.propiedad.ciudad,
      },
      dueno: v.propiedad.cliente,
    }));
  }

  // ---------- Recordatorio (cron) ----------
  async recordarVisitas(ahora = new Date()) {
    const l = ahoraLocal(ahora);
    const manana = ahoraLocal(new Date(ahora.getTime() + 864e5));
    const vs = await this.prisma.visita.findMany({
      where: {
        recordatorio_enviado: false,
        estatus: { in: ['PROGRAMADA', 'CONFIRMADA', 'REPROGRAMADA'] },
        fecha: { gte: aFecha(l.fecha), lte: aFecha(manana.fecha) },
      },
      include: { propiedad: { include: { cliente: true, asesor: true } } },
    });
    let n = 0;
    for (const v of vs) {
      const f = txtFecha(v.fecha),
        h = txtHora(v.hora);
      const faltan =
        (new Date(`${f}T${h}:00.000Z`).getTime() -
          new Date(`${l.fecha}T${l.hora}:00.000Z`).getTime()) /
        36e5;
      if (faltan <= 0 || faltan > 24) continue;
      await this.avisar(
        v.propiedad,
        'Recordatorio de visita',
        `Mañana o hoy tienes una visita: ${bonita(f)} a las ${h}.`,
        `Recordatorio: visita en ${v.propiedad.direccion}, ${bonita(f)} a las ${h}.`,
      );
      await this.prisma.visita.update({
        where: { id: v.id },
        data: { recordatorio_enviado: true },
      });
      n++;
    }
    return n;
  }
}
