import {
  IsEmail,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegistroDto {
  @IsString()
  @Length(2, 120, { message: 'Escribe tu nombre completo.' })
  nombre!: string;

  @IsEmail({}, { message: 'Escribe un correo válido.' })
  @MaxLength(120)
  correo!: string;

  @Matches(/^\d{10}$/, { message: 'Escribe un teléfono de 10 dígitos.' })
  telefono!: string;

  @IsString()
  @MinLength(10, {
    message: 'La contraseña debe tener al menos 10 caracteres.',
  })
  @MaxLength(128)
  contrasena!: string;
}

export class CambiarContrasenaDto {
  @IsString() @MaxLength(128) actual!: string;

  @IsString()
  @MinLength(10, {
    message: 'La contraseña nueva debe tener al menos 10 caracteres.',
  })
  @MaxLength(128)
  nueva!: string;
}

export class LoginDto {
  @IsEmail({}, { message: 'Escribe un correo válido.' }) correo!: string;
  @IsString() @MaxLength(128) contrasena!: string;
}
