// src/modules/users/users.service.ts
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { AdminUpdateUserDto } from './dto/admin-update-user.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

/**
 * Módulo de CUENTA de usuario (self-service): operaciones sobre MI usuario.
 *
 * Responsabilidades actuales:
 * - GET  /users/me           → perfil fresco desde BD
 * - PATCH /users/me/password → cambiar mi contraseña (requiere actual)
 *
 * Decisión de diseño: el nombre del usuario NO es editable por él mismo.
 * Lo gestiona el super admin vía PATCH /users/:id (futuro). El nombre
 * lo establece el super admin al crear la cuenta a petición del cliente.
 *
 * Aquí vivirán también las operaciones que el super admin hará sobre otros
 * prestamistas (crear, listar, deshabilitar, reset de contraseña).
 */
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Devuelve los datos frescos de "mi perfil" desde la BD (a diferencia de
   * `GET /auth/me`, que solo refleja el payload del JWT).
   */
  async getProfile(userId: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return user;
  }

  /**
   * Cambia la contraseña del usuario autenticado.
   *
   * Requiere la contraseña actual como verificación. Se usa
   * `BadRequestException` (400) para errores de validación de credencial
   * (a diferencia del 401 de login) para que el frontend no lo interprete
   * como una sesión expirada.
   */
  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      // Token válido pero usuario eliminado — tratar como no autorizado.
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const isCurrentPasswordValid = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );

    if (!isCurrentPasswordValid) {
      throw new BadRequestException('La contraseña actual es incorrecta');
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(
        'La nueva contraseña debe ser diferente a la actual',
      );
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    return { message: 'Contraseña actualizada correctamente' };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Métodos de administración de prestamistas — uso exclusivo del super admin
  // ─────────────────────────────────────────────────────────────────────────

  /** Selector reutilizable: campos públicos del usuario, nunca passwordHash. */
  private readonly userSelect = {
    id: true,
    name: true,
    username: true,
    role: true,
    isActive: true,
    createdAt: true,
    updatedAt: true,
  } as const;

  /**
   * Lista todos los prestamistas (role='admin').
   * Los usuarios con role='superadmin' nunca aparecen en este listado.
   */
  async findAllUsers(): Promise<UserResponseDto[]> {
    return this.prisma.user.findMany({
      where: { role: 'admin' },
      select: this.userSelect,
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Devuelve el perfil de un prestamista por ID.
   * Solo devuelve usuarios con role='admin'; lanza 404 si no existe o es superadmin.
   */
  async findUserById(userId: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, role: 'admin' },
      select: this.userSelect,
    });

    if (!user) {
      throw new NotFoundException('Prestamista no encontrado');
    }

    return user;
  }

  /**
   * Crea un nuevo prestamista con role='admin'.
   *
   * El role siempre es 'admin' — no existe en el DTO por diseño.
   * Captura P2002 (username duplicado) y lanza 409 Conflict.
   */
  async createUser(dto: CreateUserDto): Promise<UserResponseDto> {
    const passwordHash = await bcrypt.hash(dto.password, 12);

    try {
      const user = await this.prisma.user.create({
        data: {
          name: dto.name,
          username: dto.username, // ya viene con trim() del DTO
          passwordHash,
          role: 'admin',
        },
        select: this.userSelect,
      });

      return user;
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code: string }).code === 'P2002'
      ) {
        throw new ConflictException(
          `El nombre de usuario '${dto.username}' ya está en uso`,
        );
      }
      throw error;
    }
  }

  /**
   * Edita el nombre y/o estado de un prestamista.
   * No permite modificar username ni role.
   * Lanza 404 si el target no existe o es superadmin.
   */
  async adminUpdateUser(
    targetUserId: string,
    dto: AdminUpdateUserDto,
  ): Promise<UserResponseDto> {
    const existingUser = await this.findUserById(targetUserId);

    if (dto.name === undefined && dto.isActive === undefined) {
      return existingUser;
    }

    const user = await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
      select: this.userSelect,
    });

    return user;
  }

  /**
   * Fuerza una nueva contraseña a un prestamista sin requerir la actual.
   * Lanza 404 si el target no existe o es superadmin.
   */
  async resetUserPassword(
    targetUserId: string,
    dto: ResetPasswordDto,
  ): Promise<{ message: string }> {
    await this.findUserById(targetUserId);

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);

    await this.prisma.user.update({
      where: { id: targetUserId },
      data: { passwordHash },
    });

    return { message: 'Contraseña reseteada correctamente' };
  }
}
