// src/modules/superadmin/superadmin.service.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { getTodayLaPaz } from '../../common/utils/date.utils';
import { GetHomeDashboardUseCase } from '../dashboard/application/use-cases/get-home-dashboard.use-case';
import { HomeDashboardResponseDto } from '../dashboard/dto/home-dashboard-response.dto';
import { StatsService } from '../stats/stats.service';
import { MonthlyStatsResponseDto } from '../stats/dto/monthly-stats-response.dto';
import {
  CurrencyBreakdownDto,
  OwnerSummaryDto,
  PaginatedGlobalClientsResponseDto,
  PaginatedGlobalLoansResponseDto,
  PaginationMetaDto,
  PlatformOverviewResponseDto,
} from './dto/superadmin-overview-response.dto';
import { SearchGlobalClientsQueryDto } from './dto/search-global-clients.query.dto';
import { ListGlobalLoansQueryDto } from './dto/list-global-loans.query.dto';

/** Concurrencia acotada al agregar dashboards/stats por prestamista para proteger el pool de PostgreSQL. */
const OVERVIEW_BATCH_SIZE = 10;
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/** Campos públicos del dueño de cartera (nunca expone `passwordHash`). */
const OWNER_SELECT = {
  id: true,
  name: true,
  username: true,
  isActive: true,
} as const;

interface LenderSnapshot {
  dashboard: HomeDashboardResponseDto;
  monthlyStats: MonthlyStatsResponseDto;
}

/**
 * Servicio de vistas globales consolidadas para el panel del super admin.
 *
 * Regla de arquitectura: NO duplica fórmulas financieras (capital desplegado,
 * morosidad, interés cobrado ni ganancia neta). `getPlatformOverview()` agrega
 * los resultados oficiales de `GetHomeDashboardUseCase` y `StatsService`.
 */
@Injectable()
export class SuperAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly getHomeDashboardUseCase: GetHomeDashboardUseCase,
    private readonly statsService: StatsService,
  ) {}

  /**
   * Calcula los KPIs consolidados de toda la plataforma.
   *
   * - `users`: cuenta todos los prestamistas (`role='admin'`) activos e inactivos.
   * - `clients`, `loans`, `paymentsThisMonth`: agrega las carteras de todos los
   *   prestamistas activos reutilizando `GetHomeDashboardUseCase` y `StatsService`.
   */
  async getPlatformOverview(): Promise<PlatformOverviewResponseDto> {
    const today = getTodayLaPaz();
    const year = today.getUTCFullYear();
    const month = today.getUTCMonth() + 1;

    const adminUsers = await this.prisma.user.findMany({
      where: { role: 'admin' },
      select: { id: true, isActive: true },
    });

    const activeAdmins = adminUsers.filter((u) => u.isActive);
    const totalUsers = adminUsers.length;
    const activeUsersCount = activeAdmins.length;

    const snapshots = await this.runInBatches(
      activeAdmins,
      OVERVIEW_BATCH_SIZE,
      async (admin) => {
        const [dashboard, monthlyStats] = await Promise.all([
          this.getHomeDashboardUseCase.execute(admin.id),
          this.statsService.getMonthlyStats(admin.id, year, month),
        ]);
        return { dashboard, monthlyStats };
      },
    );

    const aggregated = this.aggregateSnapshots(snapshots);

    return {
      period: { year, month },
      users: {
        total: totalUsers,
        active: activeUsersCount,
        inactive: totalUsers - activeUsersCount,
      },
      ...aggregated,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Busca clientes en toda la plataforma (across todos los prestamistas `admin`),
   * con soporte de búsqueda textual, filtro por estado/prestamista y paginación.
   */
  async searchClients(
    query: SearchGlobalClientsQueryDto,
  ): Promise<PaginatedGlobalClientsResponseDto> {
    const { page, limit, skip } = this.resolvePagination(
      query.page,
      query.limit,
    );
    const searchTerm = query.search?.trim();
    const userIdFilter = query.userId?.trim();

    const where = {
      deletedAt: null,
      user: { role: 'admin' as const },
      ...(userIdFilter ? { userId: userIdFilter } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(searchTerm ? { OR: this.buildClientSearchOr(searchTerm, true) } : {}),
    };

    const [clients, total] = await Promise.all([
      this.prisma.client.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          fullName: true,
          phone: true,
          idNumber: true,
          phoneAlt: true,
          address: true,
          status: true,
          photoUrl: true,
          createdAt: true,
          updatedAt: true,
          user: { select: OWNER_SELECT },
          _count: {
            select: { loans: { where: { status: 'ACTIVE' } } },
          },
        },
      }),
      this.prisma.client.count({ where }),
    ]);

    return {
      items: clients.map((client) => ({
        id: client.id,
        fullName: client.fullName,
        phone: client.phone,
        idNumber: client.idNumber,
        phoneAlt: client.phoneAlt,
        address: client.address,
        status: client.status,
        photoUrl: client.photoUrl,
        activeLoanCount: client._count.loans,
        owner: this.mapOwnerSummary(client.user),
        createdAt: client.createdAt,
        updatedAt: client.updatedAt,
      })),
      meta: this.buildPaginationMeta(total, page, limit),
    };
  }

  /**
   * Lista préstamos consolidados de toda la plataforma con paginación y filtros
   * por estado, prestamista, moneda y búsqueda por cliente.
   */
  async listAllLoans(
    query: ListGlobalLoansQueryDto,
  ): Promise<PaginatedGlobalLoansResponseDto> {
    const { page, limit, skip } = this.resolvePagination(
      query.page,
      query.limit,
    );
    const searchTerm = query.search?.trim();
    const userIdFilter = query.userId?.trim();

    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.currency ? { currency: query.currency } : {}),
      client: {
        deletedAt: null,
        user: { role: 'admin' as const },
        ...(userIdFilter ? { userId: userIdFilter } : {}),
        ...(searchTerm
          ? { OR: this.buildClientSearchOr(searchTerm, false) }
          : {}),
      },
    };

    const [loans, total] = await Promise.all([
      this.prisma.loan.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          currency: true,
          mode: true,
          scheduleType: true,
          capitalAmount: true,
          interestRate: true,
          periodType: true,
          totalInstallments: true,
          totalAmount: true,
          totalPaid: true,
          outstandingBalance: true,
          status: true,
          startDate: true,
          firstDueDate: true,
          createdAt: true,
          client: {
            select: {
              id: true,
              fullName: true,
              idNumber: true,
              phone: true,
              user: { select: OWNER_SELECT },
            },
          },
        },
      }),
      this.prisma.loan.count({ where }),
    ]);

    return {
      items: loans.map((loan) => ({
        id: loan.id,
        currency: loan.currency,
        mode: loan.mode,
        scheduleType: loan.scheduleType,
        capitalAmount: this.decimalToNumber(loan.capitalAmount),
        interestRate: this.decimalToNumber(loan.interestRate),
        periodType: loan.periodType,
        totalInstallments: loan.totalInstallments,
        totalAmount: this.decimalToNumber(loan.totalAmount),
        totalPaid: this.decimalToNumber(loan.totalPaid),
        outstandingBalance: this.decimalToNumber(loan.outstandingBalance),
        status: loan.status,
        startDate: this.toIsoDateOnly(loan.startDate),
        firstDueDate: this.toIsoDateOnly(loan.firstDueDate),
        client: {
          id: loan.client.id,
          fullName: loan.client.fullName,
          idNumber: loan.client.idNumber,
          phone: loan.client.phone,
        },
        owner: this.mapOwnerSummary(loan.client.user),
        createdAt: loan.createdAt,
      })),
      meta: this.buildPaginationMeta(total, page, limit),
    };
  }

  // ─── Helpers privados ──────────────────────────────────────────────────────

  private aggregateSnapshots(
    snapshots: LenderSnapshot[],
  ): Pick<
    PlatformOverviewResponseDto,
    'clients' | 'loans' | 'paymentsThisMonth'
  > {
    const clients = { total: 0, current: 0, delinquent: 0, noLoan: 0 };
    const loansCounters = { active: 0, upToDate: 0, delinquent: 0 };

    const capitalDeployed = this.zeroCurrency();
    const totalCashIn = this.zeroCurrency();
    const interestCollected = this.zeroCurrency();
    const capitalRecovered = this.zeroCurrency();
    const netProfit = this.zeroCurrency();

    for (const { dashboard, monthlyStats } of snapshots) {
      clients.total += dashboard.clientsSummary.totalClients;
      clients.current += dashboard.clientsSummary.currentClients;
      clients.delinquent += dashboard.clientsSummary.delinquentClients;
      clients.noLoan += dashboard.clientsSummary.noLoanClients;

      loansCounters.active += dashboard.loansSummary.totalActive;
      loansCounters.upToDate += dashboard.loansSummary.totalUpToDate;
      loansCounters.delinquent += dashboard.loansSummary.totalDelinquent;

      this.addCurrency(capitalDeployed, dashboard.capitalEnCalle);
      this.addCurrency(totalCashIn, monthlyStats.incomeBreakdown.totalCashIn);
      this.addCurrency(
        interestCollected,
        monthlyStats.incomeBreakdown.interestCollected,
      );
      this.addCurrency(
        capitalRecovered,
        monthlyStats.incomeBreakdown.capitalRecovered,
      );
      this.addCurrency(netProfit, monthlyStats.monthlyBalance.netProfit);
    }

    const delinquencyRate =
      loansCounters.active > 0
        ? this.round2((loansCounters.delinquent / loansCounters.active) * 100)
        : 0;

    return {
      clients,
      loans: {
        ...loansCounters,
        delinquencyRate,
        capitalDeployed: this.roundCurrency(capitalDeployed),
      },
      paymentsThisMonth: {
        totalCashIn: this.roundCurrency(totalCashIn),
        interestCollected: this.roundCurrency(interestCollected),
        capitalRecovered: this.roundCurrency(capitalRecovered),
        netProfit: this.roundCurrency(netProfit),
      },
    };
  }

  private buildClientSearchOr(searchTerm: string, includePhone: boolean) {
    const containsFilter = {
      contains: searchTerm,
      mode: 'insensitive' as const,
    };
    const fields: Array<Record<string, typeof containsFilter>> = [
      { fullName: containsFilter },
      { idNumber: containsFilter },
    ];
    if (includePhone) {
      fields.push({ phone: containsFilter });
    }
    return fields;
  }

  private mapOwnerSummary(owner: OwnerSummaryDto): OwnerSummaryDto {
    return {
      id: owner.id,
      name: owner.name,
      username: owner.username,
      isActive: owner.isActive,
    };
  }

  private resolvePagination(
    rawPage?: number,
    rawLimit?: number,
  ): { page: number; limit: number; skip: number } {
    const page = Math.max(1, Number(rawPage ?? DEFAULT_PAGE));
    const limit = Math.min(
      MAX_LIMIT,
      Math.max(1, Number(rawLimit ?? DEFAULT_LIMIT)),
    );
    return { page, limit, skip: (page - 1) * limit };
  }

  private buildPaginationMeta(
    total: number,
    page: number,
    limit: number,
  ): PaginationMetaDto {
    return {
      total,
      page,
      limit,
      totalPages: total > 0 ? Math.ceil(total / limit) : 0,
    };
  }

  private zeroCurrency(): CurrencyBreakdownDto {
    return { BOB: 0, USD: 0 };
  }

  private addCurrency(
    target: CurrencyBreakdownDto,
    source: CurrencyBreakdownDto,
  ): void {
    target.BOB += source.BOB;
    target.USD += source.USD;
  }

  private roundCurrency(value: CurrencyBreakdownDto): CurrencyBreakdownDto {
    return {
      BOB: this.round2(value.BOB),
      USD: this.round2(value.USD),
    };
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private decimalToNumber(value: { toString(): string }): number {
    return Number(value.toString());
  }

  /** Formatea una fecha `@db.Date` (UTC puro) como `YYYY-MM-DD` sin desfase TZ. */
  private toIsoDateOnly(date: Date): string {
    return new Date(date).toISOString().split('T')[0];
  }

  private async runInBatches<T, R>(
    items: T[],
    batchSize: number,
    worker: (item: T) => Promise<R>,
  ): Promise<R[]> {
    const results: R[] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      const batch = items.slice(i, i + batchSize);
      const batchResults = await Promise.all(batch.map(worker));
      results.push(...batchResults);
    }
    return results;
  }
}
