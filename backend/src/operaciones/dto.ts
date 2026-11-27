import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { TIPOS_DOC_EXPEDIENTE } from '../reglas';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export class NotarioNuevoDto {
  @IsString()
  @Length(3, 120, { message: 'Escribe el nombre del notario.' })
  nombre!: string;
  @IsOptional() @IsString() @MaxLength(20) telefono?: string;
}

export class IniciarOperacionDto {
  /** Notario de SAGI ya registrado; o bien uno aportado por las partes. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) notarioId?: number;
  @IsOptional()
  @ValidateNested()
  @Type(() => NotarioNuevoDto)
  notarioNuevo?: NotarioNuevoDto;

  // Solo para arrendamiento
  @IsOptional()
  @Matches(FECHA, { message: 'Elige la fecha de inicio del contrato.' })
  fecha_inicio?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(120)
  plazo_meses?: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1e9)
  deposito?: number;
}

export class SubirExpedienteDto {
  @IsIn([...TIPOS_DOC_EXPEDIENTE], {
    message: 'Elige qué documento estás subiendo.',
  })
  tipo!: (typeof TIPOS_DOC_EXPEDIENTE)[number];
}

export class FormalizarDto {
  @Matches(FECHA, { message: 'Elige la fecha de firma ante el notario.' })
  fecha_firma!: string;
}

export class MotivoDto {
  @IsString()
  @Length(5, 255, { message: 'Explica el motivo (mínimo 5 caracteres).' })
  motivo!: string;
}

export class ComisionConfigDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'El porcentaje no puede ser negativo.' })
  @Max(25, { message: 'El porcentaje no puede pasar de 25 %.' })
  porcentaje_asesor!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'El porcentaje no puede ser negativo.' })
  @Max(25, { message: 'El porcentaje no puede pasar de 25 %.' })
  porcentaje_credix!: number;
}
