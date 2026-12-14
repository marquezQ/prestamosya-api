import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';

// `bcrypt.compare` y `bcrypt.hash` no son re-reescribibles con spyOn,
// así que se mockea el módulo completo para controlar el resultado sin
// llamar a bcrypt real.
jest.mock('bcrypt', () => ({
  ...jest.requireActual<typeof import('bcrypt')>('bcrypt'),
  compare: jest.fn(),
  hash: jest.fn(),
}));

import { UsersService } from './users.service';
import { PrismaService } from '../../prisma/prisma.service';
import { createPrismaMock, prismaServiceOf } from '../../testing/prisma.mock';

/**
 * Unit tests de UsersService (cuenta de usuario / self-service): prueba
 * getProfile y changePassword con mocks (Prisma/bcrypt), sin BD.
 * Cubre la seguridad (nunca filtrar passwordHash) y los errores.
 *
 * PATCH /users/me (updateProfile) fue eliminado: el nombre del usuario
 * lo gestiona el super admin vía PATCH /users/:id.
 *
 * También cubre los métodos de administración del super admin:
 * findAllUsers, findUserById, createUser, adminUpdateUser, resetUserPassword.
 */
describe('UsersService', () => {
  let service: UsersService;
  let prismaMock: ReturnType<typeof createPrismaMock>;

  /** Usuario de referencia devuelto por el mock de Prisma. */
  const baseUser = {
    id: 'user-1',
    name: 'Admin Uno',
    username: 'admin',
    role: 'admin',
    isActive: true,
    passwordHash: 'hashed-not-to-leak',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeEach(async () => {
    prismaMock = createPrismaMock();

    // Por defecto la comparación de contraseña es exitosa.
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    // Por defecto el hasheo devuelve un valor determinista.
    (bcrypt.hash as jest.Mock).mockResolvedValue('new-hashed-password');

    // Preparamos el módulo de testing con las dependencias sustituidas.
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prismaServiceOf(prismaMock) },
      ],
    }).compile();

    service = moduleRef.get<UsersService>(UsersService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('getProfile()', () => {
    it('devuelve los datos frescos del usuario con select seguro', async () => {
      prismaMock.user.findUnique.mockResolvedValue(baseUser);

      const result = await service.getProfile('user-1');

      expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        select: {
          id: true,
          name: true,
          username: true,
          role: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      expect(result.name).toBe('Admin Uno');
      expect(result.isActive).toBe(true);
    });

    it('nunca devuelve passwordHash en la respuesta', async () => {
      // El mock resuelve el resultado del `select` (que omite passwordHash).
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        name: 'Admin Uno',
        username: 'admin',
        role: 'admin',
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      });

      const result = await service.getProfile('user-1');

      expect(result).not.toHaveProperty('passwordHash');
    });

    it('lanza NotFoundException si el usuario no existe', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      await expect(service.getProfile('user-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('changePassword()', () => {
    it('hashea la nueva contraseña (12 rounds) y actualiza el passwordHash', async () => {
      prismaMock.user.findUnique.mockResolvedValue(baseUser);
      prismaMock.user.update.mockResolvedValue({
        ...baseUser,
        passwordHash: 'new-hashed-password',
      });

      const result = await service.changePassword('user-1', {
        currentPassword: 'admin123',
        newPassword: 'nueva123',
      });

      expect(bcrypt.hash).toHaveBeenCalledWith('nueva123', 12);
      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { passwordHash: 'new-hashed-password' },
      });
      expect(result.message).toBeDefined();
    });

    it('lanza BadRequestException si la contraseña actual es incorrecta', async () => {
      prismaMock.user.findUnique.mockResolvedValue(baseUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        service.changePassword('user-1', {
          currentPassword: 'incorrecta',
          newPassword: 'nueva123',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('lanza BadRequestException si la nueva contraseña es igual a la actual', async () => {
      prismaMock.user.findUnique.mockResolvedValue(baseUser);
      // La contraseña actual es válida (compare = true), pero no se permite
      // dejar la misma contraseña.
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await expect(
        service.changePassword('user-1', {
          currentPassword: 'admin123',
          newPassword: 'admin123',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('no actualiza el passwordHash si la contraseña actual es incorrecta', async () => {
      prismaMock.user.findUnique.mockResolvedValue(baseUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        service.changePassword('user-1', {
          currentPassword: 'incorrecta',
          newPassword: 'nueva123',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prismaMock.user.update).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Tests de administración del super admin
  // ─────────────────────────────────────────────────────────────────────────

  /** Usuario admin de referencia para los tests de super admin. */
  const adminUser = {
    id: 'user-2',
    name: 'Prestamista Uno',
    username: 'prestamista1',
    role: 'admin',
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  describe('findAllUsers()', () => {
    it('devuelve solo usuarios con role=admin', async () => {
      prismaMock.user.findMany.mockResolvedValue([adminUser]);

      const result = await service.findAllUsers();

      expect(prismaMock.user.findMany).toHaveBeenCalledWith({
        where: { role: 'admin' },
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        select: expect.objectContaining({ id: true, name: true }),
        orderBy: { createdAt: 'desc' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].role).toBe('admin');
    });

    it('nunca devuelve passwordHash en los resultados', async () => {
      prismaMock.user.findMany.mockResolvedValue([adminUser]);

      const result = await service.findAllUsers();

      result.forEach((u) => expect(u).not.toHaveProperty('passwordHash'));
    });
  });

  describe('findUserById()', () => {
    it('devuelve el prestamista cuando existe y es role=admin', async () => {
      prismaMock.user.findFirst.mockResolvedValue(adminUser);

      const result = await service.findUserById('user-2');

      expect(prismaMock.user.findFirst).toHaveBeenCalledWith({
        where: { id: 'user-2', role: 'admin' },
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        select: expect.objectContaining({ id: true }),
      });
      expect(result.id).toBe('user-2');
    });

    it('lanza NotFoundException si el usuario no existe', async () => {
      prismaMock.user.findFirst.mockResolvedValue(null);

      await expect(service.findUserById('no-existe')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('lanza NotFoundException si el usuario es superadmin (findFirst devuelve null por el filtro role=admin)', async () => {
      // findFirst con where: { role: 'admin' } devuelve null para un superadmin
      prismaMock.user.findFirst.mockResolvedValue(null);

      await expect(service.findUserById('superadmin-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('createUser()', () => {
    it('hashea la contraseña con 12 rounds y persiste con role=admin', async () => {
      prismaMock.user.create.mockResolvedValue({
        ...adminUser,
        id: 'new-user-id',
      });

      const result = await service.createUser({
        name: 'Nuevo Prestamista',
        username: 'nuevopres',
        password: 'pass123',
      });

      expect(bcrypt.hash).toHaveBeenCalledWith('pass123', 12);
      expect(prismaMock.user.create).toHaveBeenCalledTimes(1);
      expect(result).not.toHaveProperty('passwordHash');
    });

    it('lanza ConflictException si el username ya está en uso (P2002)', async () => {
      prismaMock.user.create.mockRejectedValue({ code: 'P2002' });

      await expect(
        service.createUser({
          name: 'Duplicado',
          username: 'admin', // ya existe
          password: 'pass123',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('no expone passwordHash en la respuesta', async () => {
      prismaMock.user.create.mockResolvedValue(adminUser);

      const result = await service.createUser({
        name: 'Test',
        username: 'test',
        password: 'pass123',
      });

      expect(result).not.toHaveProperty('passwordHash');
    });
  });

  describe('adminUpdateUser()', () => {
    it('actualiza name e isActive cuando se proveen', async () => {
      prismaMock.user.findFirst.mockResolvedValue(adminUser);
      prismaMock.user.update.mockResolvedValue({
        ...adminUser,
        name: 'Nombre Nuevo',
        isActive: false,
      });

      const result = await service.adminUpdateUser('user-2', {
        name: 'Nombre Nuevo',
        isActive: false,
      });

      expect(prismaMock.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-2' },
          data: { name: 'Nombre Nuevo', isActive: false },
        }),
      );
      expect(result.name).toBe('Nombre Nuevo');
      expect(result.isActive).toBe(false);
    });

    it('no incluye campos undefined en el data (PATCH parcial)', async () => {
      prismaMock.user.findFirst.mockResolvedValue(adminUser);
      prismaMock.user.update.mockResolvedValue({
        ...adminUser,
        isActive: false,
      });

      await service.adminUpdateUser('user-2', { isActive: false });

      expect(prismaMock.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { isActive: false }, // name NO debe aparecer
        }),
      );
    });

    it('devuelve el usuario existente sin llamar a update si el body viene vacío', async () => {
      prismaMock.user.findFirst.mockResolvedValue(adminUser);

      const result = await service.adminUpdateUser('user-2', {});

      expect(prismaMock.user.update).not.toHaveBeenCalled();
      expect(result).toEqual(adminUser);
    });

    it('lanza NotFoundException si el prestamista no existe', async () => {
      prismaMock.user.findFirst.mockResolvedValue(null);

      await expect(
        service.adminUpdateUser('no-existe', { name: 'X' }),
      ).rejects.toThrow(NotFoundException);

      expect(prismaMock.user.update).not.toHaveBeenCalled();
    });
  });

  describe('resetUserPassword()', () => {
    it('hashea la nueva contraseña y actualiza sin pedir la actual', async () => {
      prismaMock.user.findFirst.mockResolvedValue(adminUser);
      prismaMock.user.update.mockResolvedValue(adminUser);

      const result = await service.resetUserPassword('user-2', {
        newPassword: 'nuevapass123',
      });

      expect(bcrypt.hash).toHaveBeenCalledWith('nuevapass123', 12);
      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'user-2' },
        data: { passwordHash: 'new-hashed-password' },
      });
      expect(result.message).toBeDefined();
    });

    it('lanza NotFoundException si el prestamista no existe', async () => {
      prismaMock.user.findFirst.mockResolvedValue(null);

      await expect(
        service.resetUserPassword('no-existe', { newPassword: 'pass123' }),
      ).rejects.toThrow(NotFoundException);

      expect(prismaMock.user.update).not.toHaveBeenCalled();
    });
  });
});
