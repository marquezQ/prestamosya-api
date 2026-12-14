// src/modules/superadmin/controllers/superadmin-auth.controller.ts
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../auth/decorators/public.decorator';
import { AuthService } from '../../auth/auth.service';
import { LoginDto } from '../../auth/dto/login.dto';
import { AuthResponseDto } from '../../auth/dto/auth-response.dto';
import { ApiSuperAdminLoginDoc } from '../superadmin.docs';

/**
 * Autenticación exclusiva del panel web para el super admin.
 * Marcado con `@Public()` (no exige JWT previo ni `@Roles()`),
 * pero `AuthService.loginSuperAdmin()` rechaza cualquier usuario cuyo
 * `role` no sea `'superadmin'`.
 */
@ApiTags('superadmin')
@Controller('superadmin/auth')
export class SuperAdminAuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiSuperAdminLoginDoc()
  login(@Body() loginDto: LoginDto): Promise<AuthResponseDto> {
    return this.authService.loginSuperAdmin(loginDto);
  }
}
