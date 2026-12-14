import { NotFoundException } from '@nestjs/common';
import { SuperAdminViewsController } from './superadmin-views.controller';
import { UsersService } from '../../users/users.service';
import { ClientsService } from '../../clients/clients.service';
import { ListLoansUseCase } from '../../loans/application/use-cases/list-loans.use-case';
import { GetLoanDetailUseCase } from '../../loans/application/use-cases/get-loan-detail.use-case';
import { GuaranteesService } from '../../guarantees/guarantees.service';
import { LoanFilterScope } from '../../loans/dto/list-loans.query.dto';

/**
 * Unit tests de SuperAdminViewsController (Fase 3 — solo lectura):
 * verifica que cada endpoint valida al prestamista objetivo antes de delegar
 * y pasa el `userId` del path param a los services/use-cases existentes.
 */
describe('SuperAdminViewsController', () => {
  let controller: SuperAdminViewsController;
  let usersServiceMock: { findUserById: jest.Mock };
  let clientsServiceMock: { findAll: jest.Mock; findOne: jest.Mock };
  let listLoansUseCaseMock: { execute: jest.Mock };
  let getLoanDetailUseCaseMock: {
    execute: jest.Mock;
    getInstallments: jest.Mock;
  };
  let guaranteesServiceMock: { findAllByUser: jest.Mock };

  beforeEach(() => {
    usersServiceMock = {
      findUserById: jest
        .fn()
        .mockResolvedValue({ id: 'admin-1', role: 'admin' }),
    };
    clientsServiceMock = {
      findAll: jest.fn().mockResolvedValue({ data: [{ id: 'c1' }] }),
      findOne: jest.fn().mockResolvedValue({ data: { client: { id: 'c1' } } }),
    };
    listLoansUseCaseMock = {
      execute: jest.fn().mockResolvedValue([{ id: 'l1' }]),
    };
    getLoanDetailUseCaseMock = {
      execute: jest.fn().mockResolvedValue({ loan: { id: 'l1' } }),
      getInstallments: jest.fn().mockResolvedValue([{ id: 'i1' }]),
    };
    guaranteesServiceMock = {
      findAllByUser: jest.fn().mockResolvedValue([{ id: 'g1' }]),
    };

    controller = new SuperAdminViewsController(
      usersServiceMock as unknown as UsersService,
      clientsServiceMock as unknown as ClientsService,
      listLoansUseCaseMock as unknown as ListLoansUseCase,
      getLoanDetailUseCaseMock as unknown as GetLoanDetailUseCase,
      guaranteesServiceMock as unknown as GuaranteesService,
    );
  });

  it('findUserClients valida el prestamista y delega a ClientsService.findAll', async () => {
    const res = await controller.findUserClients('admin-1');

    expect(usersServiceMock.findUserById).toHaveBeenCalledWith('admin-1');
    expect(clientsServiceMock.findAll).toHaveBeenCalledWith('admin-1');
    expect(res).toEqual({ data: [{ id: 'c1' }] });
  });

  it('findUserClientDetail valida el prestamista y delega a ClientsService.findOne', async () => {
    const res = await controller.findUserClientDetail('admin-1', 'c1');

    expect(usersServiceMock.findUserById).toHaveBeenCalledWith('admin-1');
    expect(clientsServiceMock.findOne).toHaveBeenCalledWith('admin-1', 'c1');
    expect(res).toEqual({ data: { client: { id: 'c1' } } });
  });

  it('findUserLoans valida el prestamista y envuelve ListLoansUseCase en { data }', async () => {
    const query = { filter: LoanFilterScope.OVERDUE, search: 'Quispe' };
    const res = await controller.findUserLoans('admin-1', query);

    expect(usersServiceMock.findUserById).toHaveBeenCalledWith('admin-1');
    expect(listLoansUseCaseMock.execute).toHaveBeenCalledWith('admin-1', query);
    expect(res).toEqual({ data: [{ id: 'l1' }] });
  });

  it('findUserLoanDetail valida el prestamista y delega a GetLoanDetailUseCase.execute', async () => {
    const res = await controller.findUserLoanDetail('admin-1', 'l1');

    expect(usersServiceMock.findUserById).toHaveBeenCalledWith('admin-1');
    expect(getLoanDetailUseCaseMock.execute).toHaveBeenCalledWith(
      'admin-1',
      'l1',
    );
    expect(res).toEqual({ data: { loan: { id: 'l1' } } });
  });

  it('findUserLoanInstallments valida el prestamista y delega a getInstallments', async () => {
    const res = await controller.findUserLoanInstallments('admin-1', 'l1');

    expect(usersServiceMock.findUserById).toHaveBeenCalledWith('admin-1');
    expect(getLoanDetailUseCaseMock.getInstallments).toHaveBeenCalledWith(
      'admin-1',
      'l1',
    );
    expect(res).toEqual({ data: [{ id: 'i1' }] });
  });

  it('findUserGuarantees valida el prestamista y delega a GuaranteesService.findAllByUser', async () => {
    const res = await controller.findUserGuarantees('admin-1', 'c1');

    expect(usersServiceMock.findUserById).toHaveBeenCalledWith('admin-1');
    expect(guaranteesServiceMock.findAllByUser).toHaveBeenCalledWith(
      'admin-1',
      'c1',
    );
    expect(res).toEqual({ data: [{ id: 'g1' }] });
  });

  it('propaga NotFoundException y no consulta la cartera si el userId no existe o es superadmin', async () => {
    usersServiceMock.findUserById.mockRejectedValue(
      new NotFoundException('Prestamista no encontrado'),
    );

    await expect(controller.findUserClients('bad-id')).rejects.toThrow(
      NotFoundException,
    );
    expect(clientsServiceMock.findAll).not.toHaveBeenCalled();

    await expect(controller.findUserLoans('bad-id', {})).rejects.toThrow(
      NotFoundException,
    );
    expect(listLoansUseCaseMock.execute).not.toHaveBeenCalled();

    await expect(controller.findUserGuarantees('bad-id')).rejects.toThrow(
      NotFoundException,
    );
    expect(guaranteesServiceMock.findAllByUser).not.toHaveBeenCalled();
  });
});
