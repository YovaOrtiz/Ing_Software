import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class SolicitarContactoDto {
  @Type(() => Number) @IsInt() @Min(1) propiedadId!: number;
  @IsOptional() @IsString() @MaxLength(500) mensaje?: string;
}

export class ConfirmarSolicitudDto {
  /** Si se omite, se confirma al asesor de la propiedad; si se envía otro, se reasigna. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) asesorId?: number;
}
