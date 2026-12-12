import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { fileURLToPath } from 'node:url';
import qrcode from 'qrcode-terminal';
import { adminRecoveryCodes, adminUsers, createDbClient, eq } from '@renderforge/db';
import { loadEnv } from '../src/env.js';
import { encryptSecret } from '../src/lib/crypto.js';
import {
  generateRecoveryCodes,
  hashPassword,
  hashRecoveryCode,
  MIN_ADMIN_PASSWORD_LENGTH,
  validateAdminPassword,
} from '../src/modules/auth/passwords.js';
import { buildTotpUri, generateTotpSecret } from '../src/modules/auth/totp.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.resolve(__dirname, '../.env');

if (fs.existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function promptEmailAndPassword(): Promise<{ email: string; password: string }> {
  const cliEmail = getArg('--email');
  const cliPassword = getArg('--password');
  if (cliEmail && cliPassword) {
    return { email: cliEmail.trim().toLowerCase(), password: cliPassword };
  }

  const rl = createInterface({ input, output });
  try {
    const emailRaw = cliEmail ?? (await rl.question('Super Admin email: '));
    const passwordRaw =
      cliPassword ??
      (await rl.question(`Super Admin password (min ${MIN_ADMIN_PASSWORD_LENGTH} chars): `));
    return { email: emailRaw.trim().toLowerCase(), password: passwordRaw };
  } finally {
    rl.close();
  }
}

async function main() {
  const env = loadEnv();
  const { email, password } = await promptEmailAndPassword();

  if (!email.includes('@')) {
    throw new Error('Valid email address is required');
  }
  validateAdminPassword(password);

  const dbUrl = process.env.MIGRATION_DATABASE_URL || env.DATABASE_URL;
  const { db, sql } = createDbClient(dbUrl, { max: 1 });

  try {
    const existing = await db
      .select({ id: adminUsers.id })
      .from(adminUsers)
      .where(eq(adminUsers.email, email))
      .limit(1);

    if (existing.length > 0) {
      throw new Error(`Admin user already exists for ${email}`);
    }

    const passwordHash = await hashPassword(password);
    const totpSecret = generateTotpSecret();
    const totpSecretEnc = encryptSecret(totpSecret, env.RF_ENC_KEY);
    const otpauthUri = buildTotpUri(email, totpSecret);
    const recoveryCodes = generateRecoveryCodes(10);

    const inserted = await db
      .insert(adminUsers)
      .values({
        email,
        passwordHash,
        totpSecretEnc,
        isActive: true,
      })
      .returning({ id: adminUsers.id });

    const adminId = inserted[0]?.id;
    if (!adminId) {
      throw new Error('Failed to insert admin user');
    }

    const codeHashes = await Promise.all(recoveryCodes.map((c) => hashRecoveryCode(c)));
    await db.insert(adminRecoveryCodes).values(
      codeHashes.map((codeHash) => ({
        adminId,
        codeHash,
      }))
    );

    console.log(`\nCreated Super Admin: ${email} (${adminId})`);
    console.log('\nScan this QR code in your authenticator app:\n');
    qrcode.generate(otpauthUri, { small: true });
    console.log(`Manual TOTP URI: ${otpauthUri}`);
    console.log(`Manual TOTP Secret: ${totpSecret}`);
    console.log('\nSingle-use recovery codes (save these now; shown ONLY ONCE):');
    recoveryCodes.forEach((code, idx) => {
      console.log(`  ${String(idx + 1).padStart(2, ' ')}. ${code}`);
    });
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
