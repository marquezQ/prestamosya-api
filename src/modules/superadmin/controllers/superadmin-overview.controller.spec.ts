import { SuperAdminOverviewController } from './superadmin-overview.controller';
import { SuperAdminService } from '../superadmin.service';

/**
 * Unit tests de SuperAdminOverviewController (Fase 5 — vista global):
 * verifica la delegación limpia y el formato envelope `{ data }`.
 */
describe('SuperAdminOverviewController', () => {
  let controller: SuperAdminOverviewController;
  let superAdminServiceMock: {
    getPlatformOverview: jest.Mock;
    searchClients: jest.Mock;
    listAllLoans: jest.Mock;
  };

  beforeEach(() => {
    superAdminServiceMock = {
      getPlatformOverview: jest
        .fn()
        .mockResolvedValue({ users: { total: 2, active: 2, inactive: 0 } }),
      searchClients: jest
        .fn()
        .mockResolvedValue({ items: [], meta: { total: 0 } }),
      listAllLoans: jest
        .fn()
        .mockResolvedValue({ items: [], meta: { total: 0 } }),
    };

    controller = new SuperAdminOverviewController(
      superAdminServiceMock as unknown as SuperAdminService,
    );
  });

  it('getPlatformOverview delega en SuperAdminService.getPlatformOverview', async () => {
    const res = await controller.getPlatformOverview();

    expect(superAdminServiceMock.getPlatformOverview).toHaveBeenCalledTimes(1);
    expect(res).toEqual({
      data: { users: { total: 2, active: 2, inactive: 0 } },
      message: 'Platform overview retrieved successfully',
    });
  });

  it('searchClients delega la query en SuperAdminService.searchClients', async () => {
    const query = { search: 'Quispe', page: 1, limit: 20 };
    const res = await controller.searchClients(query);

    expect(superAdminServiceMock.searchClients).toHaveBeenCalledWith(query);
    expect(res).toEqual({ data: { items: [], meta: { total: 0 } } });
  });

  it('listAllLoans delega la query en SuperAdminService.listAllLoans', async () => {
    const query = { status: 'ACTIVE' as const, page: 2, limit: 10 };
    const res = await controller.listAllLoans(query);

    expect(superAdminServiceMock.listAllLoans).toHaveBeenCalledWith(query);
    expect(res).toEqual({ data: { items: [], meta: { total: 0 } } });
  });
});
