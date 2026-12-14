// src/modules/superadmin/controllers/superadmin-users.controller.ts
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../../../common/decorators/roles.decorator';
import { UsersService } from '../../users/users.service';
import { CreateUserDto } from '../../users/dto/create-user.dto';
import { AdminUpdateUserDto } from '../../users/dto/admin-update-user.dto';
import { ResetPasswordDto } from '../../users/dto/reset-password.dto';
import { UserResponseDto } from '../../users/dto/user-response.dto';
import {
  ApiSuperAdminCreateUserDoc,
  ApiSuperAdminFindAllUsersDoc,
  ApiSuperAdminFindOneUserDoc,
  ApiSuperAdminResetPasswordDoc,
  ApiSuperAdminUpdateUserDoc,
} from '../superadmin.docs';

/**
 * Endpoints de gestión de prestamistas para el super admin.
 * Todos requieren role='superadmin' — protegido por RolesGuard global.
 *
 * No usar @ApiBearerAuth() — la seguridad JWT es global en main.ts
 * (convención del proyecto documentada en API.md).
 */
@ApiTags('superadmin')
@Controller('superadmin/users')
@Roles('superadmin')
export class SuperAdminUsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * GET /api/superadmin/users
   * Lista todos los prestamistas (role='admin'). Nunca incluye superadmins.
   */
  @Get()
  @ApiSuperAdminFindAllUsersDoc()
  async findAll(): Promise<{ data: UserResponseDto[] }> {
    const data = await this.usersService.findAllUsers();
    return { data };
  }

  /**
   * POST /api/superadmin/users
   * Crea un nuevo prestamista con role='admin'.
   */
  @Post()
  @ApiSuperAdminCreateUserDoc()
  async create(
    @Body() dto: CreateUserDto,
  ): Promise<{ data: UserResponseDto; message: string }> {
    const data = await this.usersService.createUser(dto);
    return { data, message: 'Prestamista creado correctamente' };
  }

  /**
   * GET /api/superadmin/users/:userId
   * Perfil de un prestamista por ID.
   */
  @Get(':userId')
  @ApiSuperAdminFindOneUserDoc()
  async findOne(
    @Param('userId') userId: string,
  ): Promise<{ data: UserResponseDto }> {
    const data = await this.usersService.findUserById(userId);
    return { data };
  }

  /**
   * PATCH /api/superadmin/users/:userId
   * Edita nombre y/o estado (isActive) de un prestamista.
   * Desactivar (isActive=false) expulsa al usuario en su próximo request.
   */
  @Patch(':userId')
  @ApiSuperAdminUpdateUserDoc()
  async update(
    @Param('userId') userId: string,
    @Body() dto: AdminUpdateUserDto,
  ): Promise<{ data: UserResponseDto; message: string }> {
    const data = await this.usersService.adminUpdateUser(userId, dto);
    return { data, message: 'Prestamista actualizado correctamente' };
  }

  /**
   * POST /api/superadmin/users/:userId/reset-password
   * Fuerza una nueva contraseña sin necesidad de conocer la actual.
   */
  @Post(':userId/reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiSuperAdminResetPasswordDoc()
  async resetPassword(
    @Param('userId') userId: string,
    @Body() dto: ResetPasswordDto,
  ): Promise<{ message: string }> {
    return this.usersService.resetUserPassword(userId, dto);
  }
}
