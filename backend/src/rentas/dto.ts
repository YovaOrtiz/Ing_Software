import { IsOptional, Matches } from 'class-validator';

export class RegistrarPagoDto {
  /** Si se omite, se toma el día de hoy. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Elige una fecha de pago válida.',
  })
  fecha_pago?: string;
}
