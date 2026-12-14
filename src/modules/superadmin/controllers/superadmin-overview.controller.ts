// src/modules/superadmin/controllers/superadmin-overview.controller.ts
import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../../../common/decorators/roles.decorator';
import { SuperAdminService } from '../superadmin.service';
import { SearchGlobalClientsQueryDto } from '../dto/search-global-clients.query.dto';
import { ListGlobalLoansQueryDto } from '../dto/list-global-loans.query.dto';
import {
  ApiSuperAdminListGlobalLoansDoc,
  ApiSuperAdminPlatformOverviewDoc,
  ApiSuperAdminSearchGlobalClientsDoc,
} from '../superadmin.docs';

/**
 * Endpoints globales consolidados de toda la plataforma para el super admin.
 *
 * REGLA ESTRICTA: SOLO LECTURA (`@Get` únicamente).
 * Todos requieren `role='superadmin'` — protegido por `RolesGuard` global.
 * No usar @ApiBearerAuth() — la seguridad JWT es global en main.ts.
 */
@ApiTags('superadmin')
@Controller('superadmin')
@Roles('superadmin')
export class SuperAdminOverviewController {
  constructor(private readonly superAdminService: SuperAdminService) {}

  /**
   * GET /api/superadmin/overview
   * KPIs consolidados de toda la plataforma (prestamistas, clientes,
   * capital desplegado BOB/USD, mora e ingresos del mes en curso).
   */
  @Get('overview')
  @ApiSuperAdminPlatformOverviewDoc()
  async getPlatformOverview() {
    const data = await this.superAdminService.getPlatformOverview();
    return {
      data,
      message: 'Platform overview retrieved successfully',
    };
  }

  /**
   * GET /api/superadmin/clients?search=&status=&userId=&page=1&limit=20
   * Búsqueda global paginada de clientes across todos los prestamistas.
   */
  @Get('clients')
  @ApiSuperAdminSearchGlobalClientsDoc()
  async searchClients(@Query() query: SearchGlobalClientsQueryDto) {
    const data = await this.superAdminService.searchClients(query);
    return { data };
  }

  /**
   * GET /api/superadmin/loans?status=&userId=&currency=&search=&page=1&limit=20
   * Listado global paginado de préstamos across toda la plataforma.
   */
  @Get('loans')
  @ApiSuperAdminListGlobalLoansDoc()
  async listAllLoans(@Query() query: ListGlobalLoansQueryDto) {
    const data = await this.superAdminService.listAllLoans(query);
    return { data };
  }
}
