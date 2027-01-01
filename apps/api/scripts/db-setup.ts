/**
 * Fresh-tenant setup: push the Prisma schema, apply add-only SQL, then seed
 * fictional demo rows. Safe to re-run. Never point DATABASE_URL at a live
 * company database.
 */
import { spawnSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, '..');

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, {
    cwd: apiRoot,
    stdio: 'inherit',
    env: process.env,
    shell: false,
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed`);
  }
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('Set DATABASE_URL to the tenant MySQL database before db:setup.');
  }
  run('pnpm', ['exec', 'prisma', 'generate']);
  run('pnpm', ['exec', 'prisma', 'db', 'push', '--skip-generate']);
  run('pnpm', ['exec', 'tsx', 'scripts/apply-sql.ts']);
  if (process.env.SKIP_SEED === '1') {
    console.log('SKIP_SEED=1, demo rows were not written.');
    return;
  }
  run('pnpm', ['exec', 'tsx', 'prisma/seed-synthetic.ts']);
  console.log('Tenant database is ready.');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
