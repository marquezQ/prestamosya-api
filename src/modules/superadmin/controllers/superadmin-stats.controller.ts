// src/modules/superadmin/controllers/superadmin-stats.controller.ts
import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Roles } from '../../../common/decorators/roles.decorator';
import { getTodayLaPaz } from '../../../common/utils/date.utils';
import { UsersService } from '../../users/users.service';
import { GetHomeDashboardUseCase } from '../../dashboard/application/use-cases/get-home-dashboard.use-case';
import { StatsService } from '../../stats/stats.service';
import { QueryMonthlyStatsDto } from '../../stats/dto/query-monthly-stats.dto';
import { QueryMonthlyHistoryDto } from '../../stats/dto/query-monthly-history.dto';
import {
  ApiSuperAdminGetUserDashboardDoc,
  ApiSuperAdminGetUserMonthlyHistoryDoc,
  ApiSuperAdminGetUserMonthlyPdfDoc,
  ApiSuperAdminGetUserMonthlyStatsDoc,
} from '../superadmin.docs';

/**
 * Endpoints de estadísticas y dashboard por prestamista para el super admin.
 *
 * REGLA ESTRICTA: SOLO LECTURA (`@Get` únicamente).
 * Todos los endpoints validan primero que `:userId` corresponde a un
 * prestamista real (`role='admin'`) y reutilizan exactamente la misma lógica
 * financiera que consume la app móvil (`GetHomeDashboardUseCase` y `StatsService`).
 *
 * No usar @ApiBearerAuth() — la seguridad JWT es global en main.ts.
 */
@ApiTags('superadmin')
@Controller('superadmin/users/:userId')
@Roles('superadmin')
export class SuperAdminStatsController {
  constructor(
    private readonly usersService: UsersService,
    private readonly getHomeDashboardUseCase: GetHomeDashboardUseCase,
    private readonly statsService: StatsService,
  ) {}

  /**
   * GET /api/superadmin/users/:userId/dashboard
   * Métricas del Home Dashboard del prestamista indicado.
   */
  @Get('dashboard')
  @ApiSuperAdminGetUserDashboardDoc()
  async getUserDashboard(@Param('userId') userId: string) {
    await this.ensureTargetAdmin(userId);
    const data = await this.getHomeDashboardUseCase.execute(userId);
    return {
      data,
      message: 'Home dashboard metrics retrieved successfully',
    };
  }

  /**
   * GET /api/superadmin/users/:userId/stats/monthly?year=2026&month=9
   * Reporte mensual completo del prestamista indicado.
   */
  @Get('stats/monthly')
  @ApiSuperAdminGetUserMonthlyStatsDoc()
  async getUserMonthlyStats(
    @Param('userId') userId: string,
    @Query() query: QueryMonthlyStatsDto,
  ) {
    await this.ensureTargetAdmin(userId);
    const { year, month } = this.resolveYearMonth(query);
    const data = await this.statsService.getMonthlyStats(userId, year, month);

    return {
      data,
      message: 'Monthly stats report generated successfully',
    };
  }

  /**
   * GET /api/superadmin/users/:userId/stats/monthly-history?months=6
   * Historial resumido en orden cronológico del prestamista indicado.
   */
  @Get('stats/monthly-history')
  @ApiSuperAdminGetUserMonthlyHistoryDoc()
  async getUserMonthlyHistory(
    @Param('userId') userId: string,
    @Query() query: QueryMonthlyHistoryDto,
  ) {
    await this.ensureTargetAdmin(userId);
    const months = query.months ?? 6;
    const data = await this.statsService.getMonthlyHistory(userId, months);

    return {
      data,
      message: 'Monthly history generated successfully',
    };
  }

  /**
   * GET /api/superadmin/users/:userId/stats/monthly-pdf?year=2026&month=9
   * Genera y descarga el PDF oficial de balance mensual del prestamista indicado.
   */
  @Get('stats/monthly-pdf')
  @ApiSuperAdminGetUserMonthlyPdfDoc()
  async getUserMonthlyPdf(
    @Param('userId') userId: string,
    @Query() query: QueryMonthlyStatsDto,
    @Res() res: Response,
  ): Promise<void> {
    await this.ensureTargetAdmin(userId);
    const { year, month } = this.resolveYearMonth(query);

    const buffer = await this.statsService.generateMonthlyPaymentsPdf(
      userId,
      year,
      month,
    );

    const monthPadded = String(month).padStart(2, '0');
    const filename = `balance-pagos-${year}-${monthPadded}.pdf`;

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': String(buffer.length),
      'Access-Control-Expose-Headers': 'Content-Disposition',
    });

    res.end(buffer);
  }

  /** Verifica que el `userId` objetivo exista y tenga `role='admin'`. */
  private async ensureTargetAdmin(userId: string): Promise<void> {
    await this.usersService.findUserById(userId);
  }

  /** Resuelve `year` y `month`, usando el mes en curso (America/La_Paz) por defecto. */
  private resolveYearMonth(query: QueryMonthlyStatsDto): {
    year: number;
    month: number;
  } {
    const today = getTodayLaPaz();
    return {
      year: query.year ?? today.getUTCFullYear(),
      month: query.month ?? today.getUTCMonth() + 1,
    };
  }
}

