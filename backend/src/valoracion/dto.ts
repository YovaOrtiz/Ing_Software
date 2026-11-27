import { Type } from 'class-transformer';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';

/** Documentos que el Dueño aporta de la propiedad (los de oferta y operación son de la Fase 4). */
export const TIPOS_DOC_PROPIEDAD = [
  'ESCRITURA',
  'PREDIAL',
  'CERTIFICADO_GRAVAMEN',
  'OTRO',
] as const;

export class ValoracionDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Escribe un precio válido.' })
  @IsPositive({ message: 'El precio debe ser mayor a cero.' })
  precio?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Escribe una renta válida.' })
  @IsPositive({ message: 'La renta debe ser mayor a cero.' })
  monto_renta?: number;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  descripcion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  condiciones?: string;
}

export class EditarFichaDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'El precio debe ser mayor a cero.' })
  precio?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'La renta debe ser mayor a cero.' })
  monto_renta?: number;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  descripcion?: string;
}

export class SubirDocumentoDto {
  @IsIn([...TIPOS_DOC_PROPIEDAD], {
    message: 'Elige qué documento estás subiendo.',
  })
  tipo!: (typeof TIPOS_DOC_PROPIEDAD)[number];
}

export class SubirFotoDto {
  @IsOptional() @IsString() @MaxLength(200) descripcion?: string;
}

export class RevisarDocumentoDto {
  @IsIn(['APROBADO', 'RECHAZADO'], {
    message: 'Elige si apruebas o rechazas el documento.',
  })
  decision!: 'APROBADO' | 'RECHAZADO';

  @IsOptional() @IsString() @MaxLength(500) observaciones?: string;
}

export class PausarDto {
  @IsString()
  @Length(5, 255, { message: 'Explica el motivo (mínimo 5 caracteres).' })
  motivo!: string;
}
