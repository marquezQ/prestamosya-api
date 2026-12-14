import { NotFoundException } from '@nestjs/common';
import { Response } from 'express';
import { SuperAdminStatsController } from './superadmin-stats.controller';
import { UsersService } from '../../users/users.service';
import { GetHomeDashboardUseCase } from '../../dashboard/application/use-cases/get-home-dashboard.use-case';
import { StatsService } from '../../stats/stats.service';
import { getTodayLaPaz } from '../../../common/utils/date.utils';

/**
 * Unit tests de SuperAdminStatsController (Fase 4 — solo lectura):
 * verifica validación previa del prestamista, delegación con `userId` del path,
 * resolución por defecto de año/mes/months y headers de descarga PDF.
 */
describe('SuperAdminStatsController', () => {
  let controller: SuperAdminStatsController;
  let usersServiceMock: { findUserById: jest.Mock };
  let dashboardUseCaseMock: { execute: jest.Mock };
  let statsServiceMock: {
    getMonthlyStats: jest.Mock;
    getMonthlyHistory: jest.Mock;
    generateMonthlyPaymentsPdf: jest.Mock;
  };

  beforeEach(() => {
    usersServiceMock = {
      findUserById: jest
        .fn()
        .mockResolvedValue({ id: 'admin-1', role: 'admin' }),
    };
    dashboardUseCaseMock = {
      execute: jest.fn().mockResolvedValue({ capitalEnCalle: { BOB: 1000 } }),
    };
    statsServiceMock = {
      getMonthlyStats: jest.fn().mockResolvedValue({ period: { year: 2026 } }),
      getMonthlyHistory: jest.fn().mockResolvedValue([{ year: 2026 }]),
      generateMonthlyPaymentsPdf: jest
        .fn()
        .mockResolvedValue(Buffer.from('pdf-bytes')),
    };

    controller = new SuperAdminStatsController(
      usersServiceMock as unknown as UsersService,
      dashboardUseCaseMock as unknown as GetHomeDashboardUseCase,
      statsServiceMock as unknown as StatsService,
    );
  });

  it('getUserDashboard valida el prestamista y delega a GetHomeDashboardUseCase', async () => {
    const res = await controller.getUserDashboard('admin-1');

    expect(usersServiceMock.findUserById).toHaveBeenCalledWith('admin-1');
    expect(dashboardUseCaseMock.execute).toHaveBeenCalledWith('admin-1');
    expect(res).toEqual({
      data: { capitalEnCalle: { BOB: 1000 } },
      message: 'Home dashboard metrics retrieved successfully',
    });
  });

  it('getUserMonthlyStats delega con year y month explícitos', async () => {
    const res = await controller.getUserMonthlyStats('admin-1', {
      year: 2026,
      month: 9,
    });

    expect(usersServiceMock.findUserById).toHaveBeenCalledWith('admin-1');
    expect(statsServiceMock.getMonthlyStats).toHaveBeenCalledWith(
      'admin-1',
      2026,
      9,
    );
    expect(res).toEqual({
      data: { period: { year: 2026 } },
      message: 'Monthly stats report generated successfully',
    });
  });

  it('getUserMonthlyStats usa el mes y año actual (America/La_Paz) si no se envían', async () => {
    const today = getTodayLaPaz();
    await controller.getUserMonthlyStats('admin-1', {});

    expect(statsServiceMock.getMonthlyStats).toHaveBeenCalledWith(
      'admin-1',
      today.getUTCFullYear(),
      today.getUTCMonth() + 1,
    );
  });

  it('getUserMonthlyHistory usa 6 meses por defecto y respeta months explícito', async () => {
    await controller.getUserMonthlyHistory('admin-1', {});
    expect(statsServiceMock.getMonthlyHistory).toHaveBeenLastCalledWith(
      'admin-1',
      6,
    );

    const res = await controller.getUserMonthlyHistory('admin-1', {
      months: 12,
    });
    expect(statsServiceMock.getMonthlyHistory).toHaveBeenLastCalledWith(
      'admin-1',
      12,
    );
    expect(res).toEqual({
      data: [{ year: 2026 }],
      message: 'Monthly history generated successfully',
    });
  });

  it('getUserMonthlyPdf valida prestamista, configura headers y envía el buffer PDF', async () => {
    const resMock = {
      set: jest.fn(),
      end: jest.fn(),
    };

    await controller.getUserMonthlyPdf(
      'admin-1',
      { year: 2026, month: 9 },
      resMock as unknown as Response,
    );

    expect(usersServiceMock.findUserById).toHaveBeenCalledWith('admin-1');
    expect(statsServiceMock.generateMonthlyPaymentsPdf).toHaveBeenCalledWith(
      'admin-1',
      2026,
      9,
    );
    expect(resMock.set).toHaveBeenCalledWith({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="balance-pagos-2026-09.pdf"',
      'Content-Length': String(Buffer.from('pdf-bytes').length),
      'Access-Control-Expose-Headers': 'Content-Disposition',
    });
    expect(resMock.end).toHaveBeenCalledWith(Buffer.from('pdf-bytes'));
  });

  it('propaga NotFoundException y no ejecuta queries ni PDF si el userId no existe', async () => {
    usersServiceMock.findUserById.mockRejectedValue(
      new NotFoundException('Prestamista no encontrado'),
    );
    const resMock = { set: jest.fn(), end: jest.fn() };

    await expect(controller.getUserDashboard('bad-id')).rejects.toThrow(
      NotFoundException,
    );
    expect(dashboardUseCaseMock.execute).not.toHaveBeenCalled();

    await expect(controller.getUserMonthlyStats('bad-id', {})).rejects.toThrow(
      NotFoundException,
    );
    expect(statsServiceMock.getMonthlyStats).not.toHaveBeenCalled();

    await expect(
      controller.getUserMonthlyPdf(
        'bad-id',
        { year: 2026, month: 9 },
        resMock as unknown as Response,
      ),
    ).rejects.toThrow(NotFoundException);
    expect(statsServiceMock.generateMonthlyPaymentsPdf).not.toHaveBeenCalled();
    expect(resMock.end).not.toHaveBeenCalled();
  });
});
