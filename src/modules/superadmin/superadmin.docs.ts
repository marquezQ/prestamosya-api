// src/modules/superadmin/superadmin.docs.ts
import { applyDecorators, HttpStatus } from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
} from '@nestjs/swagger';
import { UserResponseDto } from '../users/dto/user-response.dto';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { AdminUpdateUserDto } from '../users/dto/admin-update-user.dto';
import { ResetPasswordDto } from '../users/dto/reset-password.dto';
import {
  ClientListResponseDto,
  ClientProfileResponseDto,
} from '../clients/dto/client-response.dto';
import { LoanListItemDto } from '../loans/dto/loan-list-item.dto';
import { UserGuaranteeResponseDto } from '../guarantees/dto/guarantee-response.dto';

const USER_ID_PARAM = {
  name: 'userId',
  description: 'UUID del prestamista',
  example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
} as const;

function ApiSuperAdminAuthResponses() {
  return applyDecorators(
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

// ─────────────────────────────────────────────────────────────────────────────
// Fase 2: Gestión de prestamistas
// ─────────────────────────────────────────────────────────────────────────────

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
    ApiSuperAdminAuthResponses(),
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
    ApiSuperAdminAuthResponses(),
  );
}

export function ApiSuperAdminFindOneUserDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Ver perfil de un prestamista',
      description:
        'Devuelve el perfil del prestamista por su ID. No permite consultar usuarios con rol superadmin.',
    }),
    ApiParam(USER_ID_PARAM),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Perfil del prestamista.',
      type: UserResponseDto,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Prestamista no encontrado.',
    }),
    ApiSuperAdminAuthResponses(),
  );
}

export function ApiSuperAdminUpdateUserDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Editar nombre o estado de un prestamista',
      description:
        'Actualización parcial (name, isActive). Al pasar isActive=false el usuario es invalidado de inmediato en su próximo request.',
    }),
    ApiParam(USER_ID_PARAM),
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
    ApiSuperAdminAuthResponses(),
  );
}

export function ApiSuperAdminResetPasswordDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Resetear contraseña de un prestamista',
      description:
        'Fuerza una nueva contraseña para el prestamista sin necesidad de ingresar la contraseña actual.',
    }),
    ApiParam(USER_ID_PARAM),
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
    ApiSuperAdminAuthResponses(),
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Fase 3: Visibilidad de carteras ajenas (solo lectura)
// ─────────────────────────────────────────────────────────────────────────────

export function ApiSuperAdminFindUserClientsDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Listar clientes de un prestamista',
      description:
        'Solo lectura. Devuelve todos los clientes activos pertenecientes al prestamista indicado.',
    }),
    ApiParam(USER_ID_PARAM),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Lista de clientes del prestamista.',
      type: ClientListResponseDto,
      isArray: true,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Prestamista no encontrado.',
    }),
    ApiSuperAdminAuthResponses(),
  );
}

export function ApiSuperAdminFindUserClientDetailDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Ver perfil de un cliente de un prestamista',
      description:
        'Solo lectura. Devuelve el perfil completo del cliente (préstamos activos/completados y garantías).',
    }),
    ApiParam(USER_ID_PARAM),
    ApiParam({
      name: 'clientId',
      description: 'UUID del cliente',
      example: 'b2c3d4e5-f6a7-8901-bcde-f12345678901',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Perfil del cliente.',
      type: ClientProfileResponseDto,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Prestamista o cliente no encontrado.',
    }),
    ApiSuperAdminAuthResponses(),
  );
}

export function ApiSuperAdminFindUserLoansDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Listar préstamos de un prestamista',
      description:
        'Solo lectura. Retorna los préstamos del prestamista filtrables por estado de cartera y búsqueda.',
    }),
    ApiParam(USER_ID_PARAM),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Lista de préstamos del prestamista.',
      type: LoanListItemDto,
      isArray: true,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Prestamista no encontrado.',
    }),
    ApiSuperAdminAuthResponses(),
  );
}

export function ApiSuperAdminFindUserLoanDetailDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Ver detalle de un préstamo de un prestamista',
      description:
        'Solo lectura. Devuelve cabecera del préstamo, cuotas activas, garantías vinculadas y pagos.',
    }),
    ApiParam(USER_ID_PARAM),
    ApiParam({
      name: 'loanId',
      description: 'UUID del préstamo',
      example: 'c3d4e5f6-a7b8-9012-cdef-123456789012',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Detalle completo del préstamo.',
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Prestamista o préstamo no encontrado.',
    }),
    ApiSuperAdminAuthResponses(),
  );
}

export function ApiSuperAdminFindUserLoanInstallmentsDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Listar cuotas activas de un préstamo de un prestamista',
      description:
        'Solo lectura. Devuelve el cronograma de cuotas activas (archived=false) del préstamo.',
    }),
    ApiParam(USER_ID_PARAM),
    ApiParam({
      name: 'loanId',
      description: 'UUID del préstamo',
      example: 'c3d4e5f6-a7b8-9012-cdef-123456789012',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Lista de cuotas activas del préstamo.',
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Prestamista o préstamo no encontrado.',
    }),
    ApiSuperAdminAuthResponses(),
  );
}

export function ApiSuperAdminFindUserGuaranteesDoc() {
  return applyDecorators(
    ApiOperation({
      summary: 'Listar todas las garantías de un prestamista',
      description:
        'Solo lectura. Devuelve todas las garantías activas de los clientes del prestamista (incluye clientName). Permite filtrar opcionalmente por clientId.',
    }),
    ApiParam(USER_ID_PARAM),
    ApiQuery({
      name: 'clientId',
      required: false,
      description: 'UUID del cliente para filtrar sus garantías',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Lista de garantías del prestamista.',
      type: UserGuaranteeResponseDto,
      isArray: true,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Prestamista no encontrado.',
    }),
    ApiSuperAdminAuthResponses(),
  );
}
