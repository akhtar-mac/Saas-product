/**
 * Apply add-only SQL files on MySQL 8 or MariaDB.
 * ADD COLUMN IF NOT EXISTS is rewritten to an information_schema check so MySQL 8
 * can run the same files. Duplicate-column and duplicate-key errors are ignored.
 */
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../..');

const FILES = [
  'MIGRATION-RBAC-LOGS-RECYCLE.sql',
  'MIGRATION-HRMS-PROFILE.sql',
  'apps/api/prisma/migrations/20261127120000_white_label_autoincrement_careers/migration.sql',
  'apps/api/prisma/migrations/20261129120000_marketing_coach_postiz/migration.sql',
  'apps/api/prisma/migrations/20261129180000_hrms_mobile_suite/migration.sql',
  'apps/api/prisma/migrations/20270101120000_saas_etax_sync/migration.sql',
  'MIGRATION-DISBURSEMENT-PAYEE-PHONE.sql',
];

function splitStatements(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((part) =>
      part
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim()
    )
    .filter(Boolean);
}

async function columnExists(table: string, column: string): Promise<boolean> {
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT 1 AS ok FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    table,
    column
  );
  return rows.length > 0;
}

async function indexExists(table: string, index: string): Promise<boolean> {
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT 1 AS ok FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1`,
    table,
    index
  );
  return rows.length > 0;
}

async function tableExists(table: string): Promise<boolean> {
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT 1 AS ok FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1`,
    table
  );
  return rows.length > 0;
}

async function applyAddColumnIfNotExists(sql: string): Promise<boolean> {
  const header = sql.match(/^ALTER\s+TABLE\s+`?([A-Za-z0-9_]+)`?\s+([\s\S]+)$/i);
  if (!header) return false;
  const table = header[1];
  const body = header[2];
  if (!/ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS/i.test(body)) return false;
  const parts = body.split(
    /,\s*(?=ADD\s+(?:COLUMN\s+IF\s+NOT\s+EXISTS|INDEX\s+IF\s+NOT\s+EXISTS))/i
  );
  if (!(await tableExists(table))) return true;
  for (const part of parts) {
    const col = part.match(/^ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+`?([A-Za-z0-9_]+)`?\s+([\s\S]+)$/i);
    if (col) {
      const [, column, rest] = col;
      if (await columnExists(table, column)) continue;
      const cleaned = rest.replace(/\s+AFTER\s+`?[A-Za-z0-9_]+`?/i, '').replace(/,$/, '');
      await prisma.$executeRawUnsafe(
        `ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${cleaned}`
      );
      continue;
    }
    const idx = part.match(
      /^ADD\s+INDEX\s+IF\s+NOT\s+EXISTS\s+`?([A-Za-z0-9_]+)`?\s+(\([\s\S]+\))$/i
    );
    if (idx) {
      const [, index, cols] = idx;
      if (await indexExists(table, index)) continue;
      await prisma.$executeRawUnsafe(`ALTER TABLE \`${table}\` ADD INDEX \`${index}\` ${cols}`);
    }
  }
  return true;
}

async function applyAddIndexIfNotExists(sql: string): Promise<boolean> {
  const header = sql.match(/^ALTER\s+TABLE\s+`?([A-Za-z0-9_]+)`?\s+([\s\S]+)$/i);
  if (!header) return false;
  const table = header[1];
  const body = header[2];
  if (!/ADD\s+INDEX\s+IF\s+NOT\s+EXISTS/i.test(body)) return false;
  if (!(await tableExists(table))) return true;
  const parts = body.split(/,\s*(?=ADD\s+INDEX\s+IF\s+NOT\s+EXISTS)/i);
  for (const part of parts) {
    const idx = part.match(
      /^ADD\s+INDEX\s+IF\s+NOT\s+EXISTS\s+`?([A-Za-z0-9_]+)`?\s+(\([\s\S]+\))$/i
    );
    if (!idx) continue;
    const [, index, cols] = idx;
    if (await indexExists(table, index)) continue;
    await prisma.$executeRawUnsafe(
      `ALTER TABLE \`${table}\` ADD INDEX \`${index}\` ${cols.replace(/,$/, '')}`
    );
  }
  return true;
}

function ignorable(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /Duplicate column|Duplicate key name|already exists|errno: 1060|errno: 1061|ER_DUP_FIELDNAME|ER_DUP_KEYNAME/i.test(
    msg
  );
}

function mysqlConfig() {
  const raw = process.env.DATABASE_URL || '';
  const url = new URL(raw);
  return {
    host: url.hostname,
    port: url.port || '3306',
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
  };
}

function applyWithMysqlCli(full: string): boolean {
  const cfg = mysqlConfig();
  const result = spawnSync(
    'mysql',
    [
      `--host=${cfg.host}`,
      `--port=${cfg.port}`,
      `--user=${cfg.user}`,
      `--database=${cfg.database}`,
      '--protocol=TCP',
    ],
    {
      input: fs.readFileSync(full),
      env: { ...process.env, MYSQL_PWD: cfg.password },
      encoding: 'utf8',
    }
  );
  if (result.error || result.status !== 0) {
    if (result.stderr) console.error(result.stderr);
    return false;
  }
  return true;
}

async function applyFile(rel: string) {
  const full = path.join(repoRoot, rel);
  if (!fs.existsSync(full)) {
    console.log(`skip missing ${rel}`);
    return;
  }
  const raw = fs.readFileSync(full, 'utf8');
  if (/PREPARE\s+stmt/i.test(raw) && applyWithMysqlCli(full)) {
    console.log(`applied ${rel}`);
    return;
  }
  const statements = splitStatements(fs.readFileSync(full, 'utf8'));
  for (const statement of statements) {
    if (/^SET\s+/i.test(statement)) {
      await prisma.$executeRawUnsafe(statement);
      continue;
    }
    if (await applyAddColumnIfNotExists(statement)) continue;
    if (await applyAddIndexIfNotExists(statement)) continue;
    try {
      await prisma.$executeRawUnsafe(statement);
    } catch (err) {
      if (ignorable(err)) continue;
      throw new Error(
        `${rel}: ${err instanceof Error ? err.message : err}\nSQL: ${statement.slice(0, 240)}`
      );
    }
  }
  console.log(`applied ${rel}`);
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL first.');
  for (const file of FILES) await applyFile(file);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
