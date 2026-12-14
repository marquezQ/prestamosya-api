import { SuperAdminUsersController } from './superadmin-users.controller';
import { UsersService } from '../../users/users.service';

/**
 * Unit tests de SuperAdminUsersController (Fase 2):
 * verifica la delegación en UsersService y el formato de respuesta `{ data, message }`.
 */
describe('SuperAdminUsersController', () => {
  let controller: SuperAdminUsersController;
  let usersServiceMock: {
    findAllUsers: jest.Mock;
    createUser: jest.Mock;
    findUserById: jest.Mock;
    adminUpdateUser: jest.Mock;
    resetUserPassword: jest.Mock;
  };

  const sampleUser = {
    id: 'admin-1',
    name: 'Juan Pérez',
    username: 'jperez',
    role: 'admin',
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeEach(() => {
    usersServiceMock = {
      findAllUsers: jest.fn().mockResolvedValue([sampleUser]),
      createUser: jest.fn().mockResolvedValue(sampleUser),
      findUserById: jest.fn().mockResolvedValue(sampleUser),
      adminUpdateUser: jest.fn().mockResolvedValue({
        ...sampleUser,
        isActive: false,
      }),
      resetUserPassword: jest
        .fn()
        .mockResolvedValue({ message: 'Contraseña reseteada correctamente' }),
    };

    controller = new SuperAdminUsersController(
      usersServiceMock as unknown as UsersService,
    );
  });

  it('findAll delega en UsersService.findAllUsers y retorna { data }', async () => {
    const res = await controller.findAll();

    expect(usersServiceMock.findAllUsers).toHaveBeenCalledTimes(1);
    expect(res).toEqual({ data: [sampleUser] });
  });

  it('create delega en UsersService.createUser y retorna { data, message }', async () => {
    const dto = {
      name: 'Juan Pérez',
      username: 'jperez',
      password: 'password123',
    };
    const res = await controller.create(dto);

    expect(usersServiceMock.createUser).toHaveBeenCalledWith(dto);
    expect(res).toEqual({
      data: sampleUser,
      message: 'Prestamista creado correctamente',
    });
  });

  it('findOne delega en UsersService.findUserById y retorna { data }', async () => {
    const res = await controller.findOne('admin-1');

    expect(usersServiceMock.findUserById).toHaveBeenCalledWith('admin-1');
    expect(res).toEqual({ data: sampleUser });
  });

  it('update delega en UsersService.adminUpdateUser y retorna { data, message }', async () => {
    const dto = { isActive: false };
    const res = await controller.update('admin-1', dto);

    expect(usersServiceMock.adminUpdateUser).toHaveBeenCalledWith(
      'admin-1',
      dto,
    );
    expect(res).toEqual({
      data: { ...sampleUser, isActive: false },
      message: 'Prestamista actualizado correctamente',
    });
  });

  it('resetPassword delega en UsersService.resetUserPassword', async () => {
    const dto = { newPassword: 'nuevaPassword123' };
    const res = await controller.resetPassword('admin-1', dto);

    expect(usersServiceMock.resetUserPassword).toHaveBeenCalledWith(
      'admin-1',
      dto,
    );
    expect(res).toEqual({ message: 'Contraseña reseteada correctamente' });
  });
});

