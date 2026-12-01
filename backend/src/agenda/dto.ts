import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^\d{2}:\d{2}$/;

export class AgendarVisitaDto {
  @Type(() => Number) @IsInt() @Min(1) propiedadId!: number;
  @Matches(FECHA, { message: 'Elige una fecha válida.' }) fecha!: string;
  @Matches(HORA, { message: 'Elige una hora válida.' }) hora!: string;
}

/** La Secretaria agenda la visita de un cliente que pidió contacto (se identifica por su solicitud). */
export class AgendarVisitaClienteDto {
  @Type(() => Number) @IsInt() @Min(1) solicitudId!: number;
  @Matches(FECHA, { message: 'Elige una fecha válida.' }) fecha!: string;
  @Matches(HORA, { message: 'Elige una hora válida.' }) hora!: string;
}

export class ReprogramarDto {
  @Matches(FECHA, { message: 'Elige una fecha válida.' }) fecha!: string;
  @Matches(HORA, { message: 'Elige una hora válida.' }) hora!: string;
}

export class ConsultaAgendaDto {
  @Type(() => Number) @IsInt() @Min(1) asesorId!: number;
  @IsString() @Matches(FECHA) fecha!: string;
}

/** Visitas de un rango de fechas (el mes del calendario), de un asesor o de todos. */
export class RangoAgendaDto {
  @IsString()
  @Matches(FECHA, { message: 'Elige una fecha válida.' })
  desde!: string;
  @IsString()
  @Matches(FECHA, { message: 'Elige una fecha válida.' })
  hasta!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) asesorId?: number;
}
