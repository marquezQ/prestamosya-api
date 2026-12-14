// src/modules/users/dto/reset-password.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

/**
 * DTO para que el super admin fuerce una nueva contraseña a un prestamista.
 *
 * A diferencia de ChangePasswordDto (self-service), aquí NO se requiere la
 * contraseña actual — el super admin tiene autoridad para resetearla directamente.
 * Política: mínimo 6 caracteres (igual que el resto de la app).
 */
export class ResetPasswordDto {
  @ApiProperty({
    description: 'Nueva contraseña para el prestamista (mínimo 6 caracteres)',
    default: 'nueva123',
    minLength: 6,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  newPassword: string;
}
