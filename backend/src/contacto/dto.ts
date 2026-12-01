import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class SolicitarContactoDto {
  @Type(() => Number) @IsInt() @Min(1) propiedadId!: number;
  @IsOptional() @IsString() @MaxLength(500) mensaje?: string;
}

export class ReasignarSolicitudDto {
  /** El asesor de su plaza que atenderá al cliente. */
  @Type(() => Number)
  @IsInt({ message: 'Elige un asesor.' })
  @Min(1, { message: 'Elige un asesor.' })
  asesorId!: number;
}
