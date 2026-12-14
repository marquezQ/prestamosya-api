import { PrismaService } from '../prisma/prisma.service';

/**
 * Interfaz mínima del mock de PrismaService: solo los delegados que usan los
 * services bajo test, sin arrastrar todo el esqueleto de PrismaClient.
 */
export interface PrismaServiceMock {
  user: {
    findUnique: jest.Mock;
    findFirst: jest.Mock;
    findMany: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  businessConfig: {
    upsert: jest.Mock;
  };
  client: {
    findMany: jest.Mock;
    findFirst: jest.Mock;
    count: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
    $transaction: jest.Mock;
  };
  guarantee: {
    create: jest.Mock;
    findMany: jest.Mock;
    findFirst: jest.Mock;
    findUnique: jest.Mock;
    update: jest.Mock;
  };
  loan: {
    findMany: jest.Mock;
    findFirst: jest.Mock;
    count: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  loanGuarantee: {
    create: jest.Mock;
    findFirst: jest.Mock;
    update: jest.Mock;
  };
  $transaction: jest.Mock;
  $connect: jest.Mock;
  $disconnect: jest.Mock;
}

/** Fábrica de un mock limpio de PrismaService: cada `jest.fn()` es nuevo. */
export function createPrismaMock(): PrismaServiceMock {
  const mock: PrismaServiceMock = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    businessConfig: {
      upsert: jest.fn(),
    },
    client: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      $transaction: jest.fn(),
    },
    guarantee: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    loan: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    loanGuarantee: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn().mockImplementation((arg: unknown) => {
      if (typeof arg === 'function') {
        const fn = arg as (tx: PrismaServiceMock) => unknown;
        return fn(mock);
      }
      return arg;
    }),
    $connect: jest.fn(),
    $disconnect: jest.fn(),
  };
  return mock;
}

/** Convierte el mock en el tipo PrismaService para inyectarlo en un service. */
export function prismaServiceOf(mock: PrismaServiceMock): PrismaService {
  return mock as unknown as PrismaService;
}

/**
 * Último argumento `index` de la última llamada al mock, con tipado.
 * Evita acceder a `mock.calls` (tipado `any`) que rompe las reglas de eslint.
 */
export function lastCallArg<T>(mock: jest.Mock, index = 0): T {
  const calls = mock.mock.calls as unknown as T[][];
  const call = calls[calls.length - 1];
  return call[index];
}
