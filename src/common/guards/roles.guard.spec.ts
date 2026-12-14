import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { ROLES_KEY } from '../decorators/roles.decorator';

/**
 * Unit tests de RolesGuard: verifica la autorización por rol (@Roles).
 */
describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  const createMockContext = (user?: { role: string }): ExecutionContext =>
    ({
      getHandler: () => jest.fn(),
      getClass: () => jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  it('permite acceso si la ruta no define @Roles()', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);

    expect(guard.canActivate(createMockContext({ role: 'admin' }))).toBe(true);
  });

  it('permite acceso si el usuario tiene el rol requerido (superadmin)', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockImplementation((key: string) =>
        key === ROLES_KEY ? ['superadmin'] : undefined,
      );

    expect(guard.canActivate(createMockContext({ role: 'superadmin' }))).toBe(
      true,
    );
  });

  it('lanza ForbiddenException si el usuario tiene rol admin y se requiere superadmin', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['superadmin']);

    expect(() =>
      guard.canActivate(createMockContext({ role: 'admin' })),
    ).toThrow(ForbiddenException);
  });

  it('lanza ForbiddenException si el usuario tiene rol collector y se requiere superadmin', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['superadmin']);

    expect(() =>
      guard.canActivate(createMockContext({ role: 'collector' })),
    ).toThrow(ForbiddenException);
  });

  it('lanza ForbiddenException si request.user es undefined', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['superadmin']);

    expect(() => guard.canActivate(createMockContext(undefined))).toThrow(
      ForbiddenException,
    );
  });
});

