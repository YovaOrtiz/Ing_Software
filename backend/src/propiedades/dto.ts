import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  Length,
  MaxLength,
  Min,
} from 'class-validator';

export const TIPOS_INMUEBLE = [
  'CASA',
  'DEPARTAMENTO',
  'TERRENO',
  'LOCAL',
  'OFICINA',
  'BODEGA',
] as const;

export class RegistrarPropiedadDto {
  @IsIn(['VENTA', 'RENTA'], { message: 'Elige si quieres vender o rentar.' })
  tipo_operacion!: 'VENTA' | 'RENTA';

  @IsOptional()
  @IsBoolean()
  con_administracion?: boolean;

  @IsIn(TIPOS_INMUEBLE, { message: 'Elige el tipo de propiedad.' })
  tipo_inmueble!: (typeof TIPOS_INMUEBLE)[number];

  @IsString()
  @Length(5, 200, { message: 'Escribe la dirección (calle y número).' })
  direccion!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  colonia?: string;

  @IsString()
  @Length(2, 80, { message: 'Escribe la ciudad.' })
  ciudad!: string;

  /** Precio o renta mensual que el Dueño espera; el Asesor lo confirma en la valoración. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Escribe solo números.' })
  @IsPositive({ message: 'El monto debe ser mayor a cero.' })
  monto_esperado?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  descripcion?: string;
}

export class GuardarBorradorDto {
  @IsObject() datos!: Record<string, unknown>;
}

export class AsignarAsesorDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  asesorId!: number;

  /** Ext. 3a: el Gerente puede asignar a un asesor saturado. */
  @IsOptional()
  @IsBoolean()
  forzar?: boolean;

  /** Al CAMBIAR de asesor es obligatorio (vacaciones, incapacidad…); al asignar por primera vez no aplica. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  motivo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  detalle?: string;
}
