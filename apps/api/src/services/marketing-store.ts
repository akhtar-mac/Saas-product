import { prisma } from '../config/db.js';
import { DEFAULT_OFF_CHANNELS } from './posting-guardrails.js';
import { SOCIAL_CHANNELS } from './postiz.adapter.js';

const TABLES = [
  `CREATE TABLE IF NOT EXISTS ma_coach_memory (
    id INT NOT NULL PRIMARY KEY,
    brand_notes TEXT NULL,
    offers TEXT NULL,
    audience TEXT NULL,
    learnings TEXT NULL,
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS ma_channel_policy (
    channel VARCHAR(40) NOT NULL PRIMARY KEY,
    enabled TINYINT NOT NULL DEFAULT 0,
    mode VARCHAR(20) NOT NULL DEFAULT 'needs_approval'
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS ma_focus_items (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    run_date DATE NOT NULL,
    title VARCHAR(200) NOT NULL,
    reason TEXT NOT NULL,
    source VARCHAR(20) NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS ma_post_attempts (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    channel VARCHAR(40) NOT NULL,
    result VARCHAR(20) NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS ma_coach_runs (
    run_date DATE NOT NULL PRIMARY KEY,
    source VARCHAR(20) NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

let ready: Promise<void> | null = null;

async function addColumn(table: string, column: string, definition: string) {
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT 1 AS ok FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    table,
    column
  );
  if (!rows.length) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`
    );
  }
}

export async function ensureMarketingStore(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      for (const sql of TABLES) await prisma.$executeRawUnsafe(sql);
      await addColumn('ma_guardrails', 'posting_enabled', 'TINYINT NOT NULL DEFAULT 0');
      await addColumn('ma_approvals', 'posted', 'TINYINT NOT NULL DEFAULT 0');
      await prisma
        .$executeRawUnsafe(`ALTER TABLE ma_approvals MODIFY id INT NOT NULL AUTO_INCREMENT`)
        .catch(() => undefined);
      const memory = await prisma.$queryRawUnsafe<any[]>(
        `SELECT id FROM ma_coach_memory WHERE id = 1`
      );
      if (!memory.length) {
        await prisma.$executeRawUnsafe(
          `INSERT INTO ma_coach_memory (id, brand_notes, offers, audience, learnings) VALUES (1, '', '', '', '')`
        );
      }
      const channels = [...SOCIAL_CHANNELS.map((channel) => channel.id), ...DEFAULT_OFF_CHANNELS];
      for (const channel of channels) {
        const enabled = (DEFAULT_OFF_CHANNELS as readonly string[]).includes(channel) ? 0 : 1;
        await prisma.$executeRawUnsafe(
          `INSERT IGNORE INTO ma_channel_policy (channel, enabled, mode) VALUES (?, ?, 'needs_approval')`,
          channel,
          enabled
        );
      }
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

export interface CoachMemory {
  brand: string;
  offers: string;
  audience: string;
  learnings: string;
}

export async function readMemory(): Promise<CoachMemory> {
  await ensureMarketingStore();
  const rows = await prisma.$queryRawUnsafe<any[]>(`SELECT * FROM ma_coach_memory WHERE id = 1`);
  const row = rows[0] || {};
  return {
    brand: row.brand_notes || '',
    offers: row.offers || '',
    audience: row.audience || '',
    learnings: row.learnings || '',
  };
}

export async function writeMemory(memory: CoachMemory): Promise<void> {
  await ensureMarketingStore();
  await prisma.$executeRawUnsafe(
    `UPDATE ma_coach_memory SET brand_notes=?, offers=?, audience=?, learnings=? WHERE id = 1`,
    memory.brand,
    memory.offers,
    memory.audience,
    memory.learnings
  );
}

export interface ChannelPolicy {
  channel: string;
  enabled: boolean;
  mode: 'needs_approval' | 'auto';
}

export async function readPolicies(): Promise<ChannelPolicy[]> {
  await ensureMarketingStore();
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT * FROM ma_channel_policy ORDER BY channel`
  );
  return rows.map((row) => ({
    channel: String(row.channel),
    enabled: Boolean(row.enabled),
    mode: row.mode === 'auto' ? 'auto' : 'needs_approval',
  }));
}

export async function writePolicy(
  channel: string,
  enabled: boolean,
  mode: 'needs_approval' | 'auto'
) {
  await ensureMarketingStore();
  await prisma.$executeRawUnsafe(
    `INSERT INTO ma_channel_policy (channel, enabled, mode) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), mode = VALUES(mode)`,
    channel,
    enabled ? 1 : 0,
    mode
  );
}

export async function readPostingEnabled(): Promise<boolean> {
  await ensureMarketingStore();
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT posting_enabled FROM ma_guardrails WHERE id = 1`
  );
  return Boolean(rows[0]?.posting_enabled);
}

export async function writePostingEnabled(enabled: boolean) {
  await ensureMarketingStore();
  await prisma.$executeRawUnsafe(
    `UPDATE ma_guardrails SET posting_enabled = ? WHERE id = 1`,
    enabled ? 1 : 0
  );
}

export async function countRecentPosts(channel: string, since: Date): Promise<number> {
  await ensureMarketingStore();
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT COUNT(*) AS c FROM ma_post_attempts WHERE channel = ? AND result = 'sent' AND created_at >= ?`,
    channel,
    since
  );
  return Number(rows[0]?.c || 0);
}

export async function recordAttempt(channel: string, result: 'sent' | 'blocked' | 'failed') {
  await ensureMarketingStore();
  await prisma.$executeRawUnsafe(
    `INSERT INTO ma_post_attempts (channel, result) VALUES (?, ?)`,
    channel,
    result
  );
}
