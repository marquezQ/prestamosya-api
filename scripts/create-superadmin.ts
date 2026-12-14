// scripts/create-superadmin.ts
import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

const BCRYPT_ROUNDS = 12;
const MIN_PASSWORD_LENGTH = 6;

function readArg(flag: string): string | undefined {
  const prefix = `--${flag}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

/**
 * Script CLI controlado para crear un usuario `superadmin` nuevo en producción.
 *
 * Uso:
 *   pnpm exec tsx scripts/create-superadmin.ts \
 *     --name="Pedro Marquez" \
 *     --username="pedro_owner" \
 *     --password="TuPasswordSegura"
 *
 * Alternativa sin exponer la clave en el historial de bash:
 *   SUPERADMIN_NAME="Pedro Marquez" \
 *   SUPERADMIN_USERNAME="pedro_owner" \
 *   SUPERADMIN_PASSWORD="TuPasswordSegura" \
 *   pnpm exec tsx scripts/create-superadmin.ts
 *
 * Seguridad:
 * - Nunca modifica ni sobreescribe usuarios existentes (si el username ya existe, aborta).
 * - Nunca crea registros en `business_config`, `clients` ni `loans`.
 */
async function main(): Promise<void> {
  const name = (readArg('name') ?? process.env.SUPERADMIN_NAME ?? '').trim();
  const username = (
    readArg('username') ??
    process.env.SUPERADMIN_USERNAME ??
    ''
  ).trim();
  const password = readArg('password') ?? process.env.SUPERADMIN_PASSWORD ?? '';

  if (!name || name.length > 100) {
    throw new Error(
      'Debes indicar --name (o SUPERADMIN_NAME) no vacío y de máximo 100 caracteres.',
    );
  }
  if (!username || username.length > 50) {
    throw new Error(
      'Debes indicar --username (o SUPERADMIN_USERNAME) no vacío y de máximo 50 caracteres.',
    );
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
    );
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL no está definido en el entorno.');
  }

  const pool = new Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    const existing = await prisma.user.findUnique({
      where: { username },
      select: { id: true, role: true },
    });

    if (existing) {
      throw new Error(
        `El usuario '${username}' ya existe (role=${existing.role}). Por seguridad, este script nunca modifica usuarios existentes.`,
      );
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const created = await prisma.user.create({
      data: {
        name,
        username,
        passwordHash,
        role: 'superadmin',
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    console.log('✅ Super admin creado correctamente:', created);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`❌ Error creando super admin: ${message}`);
  process.exit(1);
});
