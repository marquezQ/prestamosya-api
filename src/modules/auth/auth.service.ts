import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthResponseDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { JwtPayload } from './interfaces/jwt-payload.interface';

interface AuthenticatedUserRecord {
  id: string;
  name: string;
  username: string;
  role: string;
  isActive: boolean;
  passwordHash: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  /**
   * Login exclusivo de la app móvil (APK) para prestamistas.
   * Rechaza cuentas `superadmin` con 403 después de verificar credenciales
   * para no revelar roles sin autenticación válida.
   */
  async login(dto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.validateCredentials(dto);

    if (user.role === 'superadmin') {
      throw new ForbiddenException(
        'Acceso exclusivo para prestamistas en la app móvil',
      );
    }

    return this.buildAuthResponse(user);
  }

  /**
   * Login exclusivo del panel web de super administración.
   * Solo permite usuarios activos con `role='superadmin'`.
   */
  async loginSuperAdmin(dto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.validateCredentials(dto);

    if (user.role !== 'superadmin') {
      throw new ForbiddenException(
        'Acceso restringido al panel de super administración',
      );
    }

    return this.buildAuthResponse(user);
  }

  logout(): { message: string } {
    // En V1 sin estado, el logout ocurre eliminando el token en el cliente.
    // Se deja este método listo para cuando en V2 necesitemos invalidar registros en la BD.
    return { message: 'Sesión cerrada correctamente' };
  }

  private async validateCredentials(
    dto: LoginDto,
  ): Promise<AuthenticatedUserRecord> {
    const username = dto.username?.trim();

    const user = await this.prisma.user.findUnique({
      where: { username },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    return user;
  }

  private buildAuthResponse(user: AuthenticatedUserRecord): AuthResponseDto {
    const payload: JwtPayload = {
      sub: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
    };

    return {
      accessToken: this.jwtService.sign(payload),
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
      },
    };
  }
}
