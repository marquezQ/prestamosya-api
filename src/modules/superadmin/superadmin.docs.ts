// src/modules/superadmin/superadmin.docs.ts
import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import { UserResponseDto } from '../users/dto/user-response.dto';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { AdminUpdateUserDto } from '../users/dto/admin-update-user.dto';
import { ResetPasswordDto } from '../users/dto/reset-password.dto';

export function ApiSuperAdminFindAllUsersDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Listar todos los prestamistas',
      description:
        'Devuelve la lista completa de prestamistas (role=admin). Excluye usuarios superadmin.',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Lista de prestamistas obtenida exitosamente.',
      type: UserResponseDto,
      isArray: true,
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Token ausente, expirado o inválido.',
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Acceso restringido a rol superadmin.',
    }),
  );
}

export function ApiSuperAdminCreateUserDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Crear nuevo prestamista',
      description:
        'Registra un nuevo usuario con role=admin y contraseña hasheada. Normaliza el username con trim.',
    }),
    ApiBody({ type: CreateUserDto }),
    ApiResponse({
      status: HttpStatus.CREATED,
      description: 'Prestamista creado exitosamente.',
      type: UserResponseDto,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Datos inválidos o incompletos.',
    }),
    ApiResponse({
      status: HttpStatus.CONFLICT,
      description: 'El nombre de usuario ya está en uso.',
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Token ausente, expirado o inválido.',
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Acceso restringido a rol superadmin.',
    }),
  );
}

export function ApiSuperAdminFindOneUserDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Ver perfil de un prestamista',
      description:
        'Devuelve el perfil del prestamista por su ID. No permite consultar usuarios con rol superadmin.',
    }),
    ApiParam({
      name: 'userId',
      description: 'UUID del prestamista',
      example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Perfil del prestamista.',
      type: UserResponseDto,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Prestamista no encontrado.',
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Token ausente, expirado o inválido.',
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Acceso restringido a rol superadmin.',
    }),
  );
}

export function ApiSuperAdminUpdateUserDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Editar nombre o estado de un prestamista',
      description:
        'Actualización parcial (name, isActive). Al pasar isActive=false el usuario es invalidado de inmediato en su próximo request.',
    }),
    ApiParam({
      name: 'userId',
      description: 'UUID del prestamista',
      example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    }),
    ApiBody({ type: AdminUpdateUserDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Prestamista actualizado exitosamente.',
      type: UserResponseDto,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Prestamista no encontrado.',
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Datos de actualización inválidos.',
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Token ausente, expirado o inválido.',
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Acceso restringido a rol superadmin.',
    }),
  );
}

export function ApiSuperAdminResetPasswordDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Resetear contraseña de un prestamista',
      description:
        'Fuerza una nueva contraseña para el prestamista sin necesidad de ingresar la contraseña actual.',
    }),
    ApiParam({
      name: 'userId',
      description: 'UUID del prestamista',
      example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    }),
    ApiBody({ type: ResetPasswordDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Contraseña reseteada exitosamente.',
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Prestamista no encontrado.',
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Contraseña inválida (mínimo 6 caracteres).',
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Token ausente, expirado o inválido.',
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Acceso restringido a rol superadmin.',
    }),
  );
}
