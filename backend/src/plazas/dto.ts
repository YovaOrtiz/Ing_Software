import { IsOptional, IsString, MaxLength } from 'class-validator';

export class RechazarSinPlazaDto {
  /** Nota opcional de Gerencia Comercial; se agrega al mensaje que recibe el dueño. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  nota?: string;
}
