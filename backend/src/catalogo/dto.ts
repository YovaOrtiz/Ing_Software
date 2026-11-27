import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { TIPOS_INMUEBLE } from '../propiedades/dto';

const aBooleano = ({ value }: { value: unknown }) =>
  value === 'true' || value === true
    ? true
    : value === 'false' || value === false
      ? false
      : value;

/** Filtros del catálogo (RF-11). Todos opcionales y combinables. */
export class ConsultaCatalogoDto {
  @IsOptional() @IsIn(['VENTA', 'RENTA']) operacion?: 'VENTA' | 'RENTA';
  @IsOptional() @IsString() @MaxLength(80) ciudad?: string;
  @IsOptional() @IsIn(TIPOS_INMUEBLE) tipo?: (typeof TIPOS_INMUEBLE)[number];

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1e12)
  precioMin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1e12)
  precioMax?: number;

  @IsOptional() @Transform(aBooleano) @IsBoolean() administracion?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  pagina?: number;
}

export class GuardarBusquedaDto {
  @IsOptional() @IsIn(['VENTA', 'RENTA']) tipo_operacion?: 'VENTA' | 'RENTA';
  @IsOptional() @IsString() @MaxLength(80) ciudad?: string;
  @IsOptional()
  @IsIn(TIPOS_INMUEBLE)
  tipo_inmueble?: (typeof TIPOS_INMUEBLE)[number];
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) precio_min?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) precio_max?: number;
  @IsOptional() @IsBoolean() con_administracion?: boolean;
}

export class AlertaDto {
  @IsBoolean() alerta_activa!: boolean;
}
