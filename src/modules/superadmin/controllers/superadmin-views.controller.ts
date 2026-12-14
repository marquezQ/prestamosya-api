// src/modules/superadmin/controllers/superadmin-views.controller.ts
import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../../../common/decorators/roles.decorator';
import { UsersService } from '../../users/users.service';
import { ClientsService } from '../../clients/clients.service';
import { ListLoansUseCase } from '../../loans/application/use-cases/list-loans.use-case';
import { GetLoanDetailUseCase } from '../../loans/application/use-cases/get-loan-detail.use-case';
import { ListLoansQueryDto } from '../../loans/dto/list-loans.query.dto';
import { GuaranteesService } from '../../guarantees/guarantees.service';
import {
  ApiSuperAdminFindUserClientDetailDoc,
  ApiSuperAdminFindUserClientsDoc,
  ApiSuperAdminFindUserGuaranteesDoc,
  ApiSuperAdminFindUserLoanDetailDoc,
  ApiSuperAdminFindUserLoanInstallmentsDoc,
  ApiSuperAdminFindUserLoansDoc,
} from '../superadmin.docs';

/**
 * Endpoints de visibilidad de carteras ajenas para el super admin.
 *
 * REGLA ESTRICTA: SOLO LECTURA (`@Get` únicamente). No exponer `@Post`,
 * `@Patch`, `@Put` ni `@Delete` aquí — el super admin observa carteras pero
 * nunca opera sobre ellas.
 *
 * Todos los endpoints validan primero que `:userId` corresponde a un
 * prestamista real (`role='admin'`) y delegan en los services/use-cases
 * existentes pasando el `userId` del path param.
 *
 * No usar @ApiBearerAuth() — la seguridad JWT es global en main.ts.
 */
@ApiTags('superadmin')
@Controller('superadmin/users/:userId')
@Roles('superadmin')
export class SuperAdminViewsController {
  constructor(
    private readonly usersService: UsersService,
    private readonly clientsService: ClientsService,
    private readonly listLoansUseCase: ListLoansUseCase,
    private readonly getLoanDetailUseCase: GetLoanDetailUseCase,
    private readonly guaranteesService: GuaranteesService,
  ) {}

  /**
   * GET /api/superadmin/users/:userId/clients
   * Lista los clientes de un prestamista específico.
   */
  @Get('clients')
  @ApiSuperAdminFindUserClientsDoc()
  async findUserClients(@Param('userId') userId: string) {
    await this.ensureTargetAdmin(userId);
    return this.clientsService.findAll(userId);
  }

  /**
   * GET /api/superadmin/users/:userId/clients/:clientId
   * Perfil completo de un cliente perteneciente al prestamista.
   */
  @Get('clients/:clientId')
  @ApiSuperAdminFindUserClientDetailDoc()
  async findUserClientDetail(
    @Param('userId') userId: string,
    @Param('clientId') clientId: string,
  ) {
    await this.ensureTargetAdmin(userId);
    return this.clientsService.findOne(userId, clientId);
  }

  /**
   * GET /api/superadmin/users/:userId/loans
   * Lista los préstamos de un prestamista (soporta ?filter=&search=).
   */
  @Get('loans')
  @ApiSuperAdminFindUserLoansDoc()
  async findUserLoans(
    @Param('userId') userId: string,
    @Query() query: ListLoansQueryDto,
  ) {
    await this.ensureTargetAdmin(userId);
    const data = await this.listLoansUseCase.execute(userId, query);
    return { data };
  }

  /**
   * GET /api/superadmin/users/:userId/loans/:loanId
   * Detalle completo de un préstamo del prestamista.
   */
  @Get('loans/:loanId')
  @ApiSuperAdminFindUserLoanDetailDoc()
  async findUserLoanDetail(
    @Param('userId') userId: string,
    @Param('loanId') loanId: string,
  ) {
    await this.ensureTargetAdmin(userId);
    const data = await this.getLoanDetailUseCase.execute(userId, loanId);
    return { data };
  }

  /**
   * GET /api/superadmin/users/:userId/loans/:loanId/installments
   * Cronograma de cuotas activas de un préstamo del prestamista.
   */
  @Get('loans/:loanId/installments')
  @ApiSuperAdminFindUserLoanInstallmentsDoc()
  async findUserLoanInstallments(
    @Param('userId') userId: string,
    @Param('loanId') loanId: string,
  ) {
    await this.ensureTargetAdmin(userId);
    const data = await this.getLoanDetailUseCase.getInstallments(
      userId,
      loanId,
    );
    return { data };
  }

  /**
   * GET /api/superadmin/users/:userId/guarantees
   * Lista todas las garantías activas de los clientes del prestamista
   * (con filtro opcional ?clientId=).
   */
  @Get('guarantees')
  @ApiSuperAdminFindUserGuaranteesDoc()
  async findUserGuarantees(
    @Param('userId') userId: string,
    @Query('clientId') clientId?: string,
  ) {
    await this.ensureTargetAdmin(userId);
    const data = await this.guaranteesService.findAllByUser(userId, clientId);
    return { data };
  }

  /** Verifica que el `userId` objetivo exista y tenga `role='admin'`. */
  private async ensureTargetAdmin(userId: string): Promise<void> {
    await this.usersService.findUserById(userId);
  }
}

