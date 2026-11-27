import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  Max,
  Min,
} from 'class-validator';

const MONTO = { maxDecimalPlaces: 2 };

/** Los archivos viajan aparte (multipart); aquí solo los campos de texto. */
export class PresentarOfertaDto {
  @Type(() => Number) @IsInt() @Min(1) propiedadId!: number;

  @Type(() => Number)
  @IsNumber(MONTO, { message: 'Escribe un monto válido.' })
  @IsPositive({ message: 'El monto debe ser mayor a cero.' })
  @Max(1e12)
  monto!: number;
}

export class ResponderOfertaDto {
  @IsIn(['ACEPTAR', 'MEJORAR', 'DESISTIR'], {
    message: 'Elige qué quieres hacer con la oferta.',
  })
  accion!: 'ACEPTAR' | 'MEJORAR' | 'DESISTIR';

  @IsOptional()
  @Type(() => Number)
  @IsNumber(MONTO)
  @IsPositive({ message: 'El monto debe ser mayor a cero.' })
  @Max(1e12)
  monto?: number;
}

export class DecisionOfertaDto {
  @IsIn(['ACEPTAR', 'RECHAZAR', 'CONTRAOFERTA'], {
    message: 'Elige aceptar, rechazar o hacer una contraoferta.',
  })
  decision!: 'ACEPTAR' | 'RECHAZAR' | 'CONTRAOFERTA';

  @IsOptional()
  @Type(() => Number)
  @IsNumber(MONTO)
  @IsPositive({ message: 'El monto debe ser mayor a cero.' })
  @Max(1e12)
  monto_contraoferta?: number;
}
