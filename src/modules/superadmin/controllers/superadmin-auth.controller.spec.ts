import { SuperAdminAuthController } from './superadmin-auth.controller';
import { AuthService } from '../../auth/auth.service';

describe('SuperAdminAuthController', () => {
  let controller: SuperAdminAuthController;
  let authServiceMock: { loginSuperAdmin: jest.Mock };

  beforeEach(() => {
    authServiceMock = {
      loginSuperAdmin: jest.fn().mockResolvedValue({
        accessToken: 'super-token',
        user: {
          id: 'super-1',
          name: 'Pedro',
          username: 'owner',
          role: 'superadmin',
        },
      }),
    };

    controller = new SuperAdminAuthController(
      authServiceMock as unknown as AuthService,
    );
  });

  it('delega login en AuthService.loginSuperAdmin', async () => {
    const dto = { username: 'owner', password: 'password123' };
    const res = await controller.login(dto);

    expect(authServiceMock.loginSuperAdmin).toHaveBeenCalledWith(dto);
    expect(res.accessToken).toBe('super-token');
    expect(res.user.role).toBe('superadmin');
  });
});
