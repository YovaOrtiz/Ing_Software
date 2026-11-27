import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsPositive, Max, Min } from 'class-validator';

export class SolicitarCreditoDto {
  @Type(() => Number) @IsInt() @Min(1) institucionId!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Escribe un monto válido.' })
  @IsPositive({ message: 'El monto debe ser mayor a cero.' })
  @Max(1e12)
  monto!: number;
}
