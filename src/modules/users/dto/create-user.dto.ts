// src/modules/users/dto/create-user.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * DTO para que el super admin cree un nuevo prestamista (role='admin').
 *
 * El `role` NO se recibe del cliente — siempre se fuerza a 'admin' en el service.
 * El `username` se normaliza con trim() antes de validar y persistir.
 * Política de contraseñas: mínimo 6 caracteres (igual que el resto de la app).
 */
export class CreateUserDto {
  @ApiProperty({
    description: 'Nombre completo del prestamista',
    default: 'Juan Pérez',
    maxLength: 100,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({
    description: 'Nombre de usuario para login (único, se normaliza con trim)',
    default: 'jperez',
    maxLength: 50,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  username: string;

  @ApiProperty({
    description: 'Contraseña inicial (mínimo 6 caracteres)',
    default: 'pass123',
    minLength: 6,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  password: string;
}
