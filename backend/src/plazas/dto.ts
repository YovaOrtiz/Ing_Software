import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class RechazarSinPlazaDto {
  /** Nota opcional de Gerencia Comercial; se agrega al mensaje que recibe el dueño. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  nota?: string;
}

export class AsignarPlazaDto {
  @Type(() => Number)
  @IsInt({ message: 'Elige una plaza.' })
  @Min(1, { message: 'Elige una plaza.' })
  plazaId!: number;
}
