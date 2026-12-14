// src/modules/users/users.module.ts
import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

/**
 * Módulo de CUENTA de usuario: self-service (me) hoy, administración de
 * prestamistas (:/id) cuando llegue el super admin.
 *
 * UsersService se exporta para que SuperAdminModule pueda inyectarlo
 * en sus controllers sin duplicar lógica.
 *
 * No necesita imports adicionales: PrismaModule es @Global().
 */
@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
