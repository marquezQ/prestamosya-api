import { SuperAdminService } from './superadmin.service';
import {
  createPrismaMock,
  prismaServiceOf,
  PrismaServiceMock,
} from '../../testing/prisma.mock';
import { GetHomeDashboardUseCase } from '../dashboard/application/use-cases/get-home-dashboard.use-case';
import { StatsService } from '../stats/stats.service';
import { getTodayLaPaz } from '../../common/utils/date.utils';

/**
 * Unit tests de SuperAdminService (Fase 5 — vista global consolidada):
 * verifica la agregación sin duplicar lógica financiera, paginación y filtros.
 */
describe('SuperAdminService', () => {
  let service: SuperAdminService;
  let prismaMock: PrismaServiceMock;
  let dashboardUseCaseMock: { execute: jest.Mock };
  let statsServiceMock: { getMonthlyStats: jest.Mock };

  beforeEach(() => {
    prismaMock = createPrismaMock();
    dashboardUseCaseMock = { execute: jest.fn() };
    statsServiceMock = { getMonthlyStats: jest.fn() };

    service = new SuperAdminService(
      prismaServiceOf(prismaMock),
      dashboardUseCaseMock as unknown as GetHomeDashboardUseCase,
      statsServiceMock as unknown as StatsService,
    );
  });

  describe('getPlatformOverview()', () => {
    it('consolida métricas de prestamistas activos reutilizando dashboard y stats sin mezclar monedas', async () => {
      const today = getTodayLaPaz();
      const expectedYear = today.getUTCFullYear();
      const expectedMonth = today.getUTCMonth() + 1;

      prismaMock.user.findMany.mockResolvedValue([
        { id: 'u1', isActive: true },
        { id: 'u2', isActive: true },
        { id: 'u3', isActive: false },
      ]);

      dashboardUseCaseMock.execute
        .mockResolvedValueOnce({
          capitalEnCalle: { BOB: 1000.1, USD: 200 },
          loansSummary: {
            totalActive: 4,
            totalUpToDate: 3,
            totalDelinquent: 1,
          },
          clientsSummary: {
            totalClients: 5,
            currentClients: 3,
            delinquentClients: 1,
            noLoanClients: 1,
          },
        })
        .mockResolvedValueOnce({
          capitalEnCalle: { BOB: 500.2, USD: 100.55 },
          loansSummary: {
            totalActive: 6,
            totalUpToDate: 5,
            totalDelinquent: 1,
          },
          clientsSummary: {
            totalClients: 7,
            currentClients: 4,
            delinquentClients: 1,
            noLoanClients: 2,
          },
        });

      statsServiceMock.getMonthlyStats
        .mockResolvedValueOnce({
          incomeBreakdown: {
            totalCashIn: { BOB: 400, USD: 50 },
            interestCollected: { BOB: 120.1, USD: 10 },
            capitalRecovered: { BOB: 279.9, USD: 40 },
          },
          monthlyBalance: { netProfit: { BOB: 120.1, USD: 10 } },
        })
        .mockResolvedValueOnce({
          incomeBreakdown: {
            totalCashIn: { BOB: 300, USD: 25 },
            interestCollected: { BOB: 80.2, USD: 5.5 },
            capitalRecovered: { BOB: 219.8, USD: 19.5 },
          },
          monthlyBalance: { netProfit: { BOB: 80.2, USD: 5.5 } },
        });

      const res = await service.getPlatformOverview();

      expect(prismaMock.user.findMany).toHaveBeenCalledWith({
        where: { role: 'admin' },
        select: { id: true, isActive: true },
      });
      // Solo se consultan los 2 prestamistas activos (u3 inactivo no se ejecuta)
      expect(dashboardUseCaseMock.execute).toHaveBeenCalledTimes(2);
      expect(statsServiceMock.getMonthlyStats).toHaveBeenCalledWith(
        'u1',
        expectedYear,
        expectedMonth,
      );
      expect(statsServiceMock.getMonthlyStats).toHaveBeenCalledWith(
        'u2',
        expectedYear,
        expectedMonth,
      );

      expect(res.period).toEqual({ year: expectedYear, month: expectedMonth });
      expect(res.users).toEqual({ total: 3, active: 2, inactive: 1 });
      expect(res.clients).toEqual({
        total: 12,
        current: 7,
        delinquent: 2,
        noLoan: 3,
      });
      expect(res.loans).toEqual({
        active: 10,
        upToDate: 8,
        delinquent: 2,
        delinquencyRate: 20,
        capitalDeployed: { BOB: 1500.3, USD: 300.55 },
      });
      expect(res.paymentsThisMonth).toEqual({
        totalCashIn: { BOB: 700, USD: 75 },
        interestCollected: { BOB: 200.3, USD: 15.5 },
        capitalRecovered: { BOB: 499.7, USD: 59.5 },
        netProfit: { BOB: 200.3, USD: 15.5 },
      });
      expect(res.generatedAt).toBeDefined();
    });

    it('devuelve métricas en cero cuando no hay prestamistas activos', async () => {
      prismaMock.user.findMany.mockResolvedValue([
        { id: 'u1', isActive: false },
      ]);

      const res = await service.getPlatformOverview();

      expect(dashboardUseCaseMock.execute).not.toHaveBeenCalled();
      expect(statsServiceMock.getMonthlyStats).not.toHaveBeenCalled();
      expect(res.users).toEqual({ total: 1, active: 0, inactive: 1 });
      expect(res.loans.delinquencyRate).toBe(0);
      expect(res.loans.capitalDeployed).toEqual({ BOB: 0, USD: 0 });
    });

    it('procesa en lotes todos los prestamistas activos cuando superan el tamaño de lote', async () => {
      const twelveAdmins = Array.from({ length: 12 }, (_, idx) => ({
        id: `u-${idx + 1}`,
        isActive: true,
      }));
      prismaMock.user.findMany.mockResolvedValue(twelveAdmins);
      dashboardUseCaseMock.execute.mockResolvedValue({
        capitalEnCalle: { BOB: 100, USD: 0 },
        loansSummary: { totalActive: 1, totalUpToDate: 1, totalDelinquent: 0 },
        clientsSummary: {
          totalClients: 1,
          currentClients: 1,
          delinquentClients: 0,
          noLoanClients: 0,
        },
      });
      statsServiceMock.getMonthlyStats.mockResolvedValue({
        incomeBreakdown: {
          totalCashIn: { BOB: 10, USD: 0 },
          interestCollected: { BOB: 2, USD: 0 },
          capitalRecovered: { BOB: 8, USD: 0 },
        },
        monthlyBalance: { netProfit: { BOB: 2, USD: 0 } },
      });

      const res = await service.getPlatformOverview();

      expect(dashboardUseCaseMock.execute).toHaveBeenCalledTimes(12);
      expect(res.loans.capitalDeployed.BOB).toBe(1200);
      expect(res.paymentsThisMonth.interestCollected.BOB).toBe(24);
    });
  });

  describe('searchClients()', () => {
    it('pagina y mapea clientes incluyendo datos del prestamista dueño', async () => {
      const now = new Date('2026-07-21T00:00:00.000Z');
      prismaMock.client.findMany.mockResolvedValue([
        {
          id: 'c1',
          fullName: 'María Quispe',
          phone: '71234567',
          idNumber: '1234567 LP',
          phoneAlt: null,
          address: 'Av. Arce 123',
          status: 'CURRENT',
          photoUrl: null,
          createdAt: now,
          updatedAt: now,
          user: {
            id: 'u1',
            name: 'Juan Pérez',
            username: 'jperez',
            isActive: true,
          },
          _count: { loans: 2 },
        },
      ]);
      prismaMock.client.count.mockResolvedValue(25);

      const res = await service.searchClients({
        page: 2,
        limit: 10,
        search: ' Quispe ',
        status: 'CURRENT',
        userId: ' u1 ',
      });

      expect(prismaMock.client.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
          where: {
            deletedAt: null,
            user: { role: 'admin' },
            userId: 'u1',
            status: 'CURRENT',
            OR: [
              { fullName: { contains: 'Quispe', mode: 'insensitive' } },
              { idNumber: { contains: 'Quispe', mode: 'insensitive' } },
              { phone: { contains: 'Quispe', mode: 'insensitive' } },
            ],
          },
        }),
      );
      expect(res.items[0]).toEqual({
        id: 'c1',
        fullName: 'María Quispe',
        phone: '71234567',
        idNumber: '1234567 LP',
        phoneAlt: null,
        address: 'Av. Arce 123',
        status: 'CURRENT',
        photoUrl: null,
        activeLoanCount: 2,
        owner: {
          id: 'u1',
          name: 'Juan Pérez',
          username: 'jperez',
          isActive: true,
        },
        createdAt: now,
        updatedAt: now,
      });
      expect(res.meta).toEqual({
        total: 25,
        page: 2,
        limit: 10,
        totalPages: 3,
      });
    });

    it('acota limit al máximo permitido (100) como defensa en profundidad', async () => {
      prismaMock.client.findMany.mockResolvedValue([]);
      prismaMock.client.count.mockResolvedValue(0);

      const res = await service.searchClients({ page: 1, limit: 500 });

      expect(prismaMock.client.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 0, take: 100 }),
      );
      expect(res.meta).toEqual({
        total: 0,
        page: 1,
        limit: 100,
        totalPages: 0,
      });
    });
  });

  describe('listAllLoans()', () => {
    it('filtra, pagina y formatea préstamos globales con fechas calendario UTC y dueño', async () => {
      const startDate = new Date('2026-08-15T00:00:00.000Z');
      const firstDueDate = new Date('2026-09-15T00:00:00.000Z');
      const createdAt = new Date('2026-08-15T12:00:00.000Z');

      prismaMock.loan.findMany.mockResolvedValue([
        {
          id: 'l1',
          currency: 'BOB',
          mode: 'automatic',
          scheduleType: 'EQUAL_INSTALLMENTS',
          capitalAmount: { toString: () => '1000.00' },
          interestRate: { toString: () => '10.00' },
          periodType: 'monthly',
          totalInstallments: 3,
          totalAmount: { toString: () => '1300.00' },
          totalPaid: { toString: () => '433.33' },
          outstandingBalance: { toString: () => '866.67' },
          status: 'ACTIVE',
          startDate,
          firstDueDate,
          createdAt,
          client: {
            id: 'c1',
            fullName: 'María Quispe',
            idNumber: '1234567 LP',
            phone: '71234567',
            user: {
              id: 'u1',
              name: 'Juan Pérez',
              username: 'jperez',
              isActive: true,
            },
          },
        },
      ]);
      prismaMock.loan.count.mockResolvedValue(1);

      const res = await service.listAllLoans({
        status: 'ACTIVE',
        currency: 'BOB',
        userId: 'u1',
        search: 'María',
        page: 1,
        limit: 20,
      });

      expect(prismaMock.loan.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 20,
          where: {
            status: 'ACTIVE',
            currency: 'BOB',
            client: {
              deletedAt: null,
              user: { role: 'admin' },
              userId: 'u1',
              OR: [
                { fullName: { contains: 'María', mode: 'insensitive' } },
                { idNumber: { contains: 'María', mode: 'insensitive' } },
              ],
            },
          },
        }),
      );
      expect(res.items[0]).toEqual({
        id: 'l1',
        currency: 'BOB',
        mode: 'automatic',
        scheduleType: 'EQUAL_INSTALLMENTS',
        capitalAmount: 1000,
        interestRate: 10,
        periodType: 'monthly',
        totalInstallments: 3,
        totalAmount: 1300,
        totalPaid: 433.33,
        outstandingBalance: 866.67,
        status: 'ACTIVE',
        startDate: '2026-08-15',
        firstDueDate: '2026-09-15',
        client: {
          id: 'c1',
          fullName: 'María Quispe',
          idNumber: '1234567 LP',
          phone: '71234567',
        },
        owner: {
          id: 'u1',
          name: 'Juan Pérez',
          username: 'jperez',
          isActive: true,
        },
        createdAt,
      });
      expect(res.meta).toEqual({
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      });
    });
  });
});
