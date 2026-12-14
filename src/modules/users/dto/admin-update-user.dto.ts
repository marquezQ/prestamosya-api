// src/modules/users/dto/admin-update-user.dto.ts
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/**
 * DTO para que el super admin edite un prestamista.
 *
 * Campos permitidos: name, isActive.
 * Campos NO permitidos: username (identificador de login, inmutable),
 *   role (no se cambia desde el panel en v1), password (tiene su propio endpoint).
 *
 * Todos los campos son opcionales — PATCH parcial.
 */
export class AdminUpdateUserDto {
  @ApiPropertyOptional({
    description: 'Nombre completo del prestamista',
    default: 'Juan Pérez Actualizado',
    maxLength: 100,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    description:
      'Estado de la cuenta. false = desactiva al usuario inmediatamente.',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
