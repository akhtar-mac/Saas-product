/**
 * Disbursement QR codes and payment proofs.
 * New files go to the persistent uploads folder so they survive deploys.
 * Existing files in the per-version uploads/disbursements folder stay readable.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

export type DisbursementFileKind = 'qr' | 'proofs';

export function getPersistentDisbursementRoot(): string {
  if (process.env.DISBURSEMENT_UPLOADS_DIR?.trim()) {
    return path.resolve(process.env.DISBURSEMENT_UPLOADS_DIR.trim());
  }
  // Live Hostinger API files belong under api.etaxwala.in. Never write under
  // api.dnyanvedh.com, even when that domain folder exists on the same account.
  const etaxwalaPersistent = path.join(
    os.homedir(),
    'domains',
    'api.etaxwala.in',
    'uploads-persistent'
  );
  if (fs.existsSync(etaxwalaPersistent)) {
    return path.join(etaxwalaPersistent, 'disbursements');
  }
  if (fs.existsSync('/workspace')) {
    return path.join('/workspace', 'uploads-persistent', 'disbursements');
  }
  return path.resolve(process.cwd(), 'uploads-persistent', 'disbursements');
}

export function getLegacyDisbursementRoot(): string {
  return path.resolve(process.cwd(), 'uploads', 'disbursements');
}

export function getDisbursementWriteDir(kind: DisbursementFileKind): string {
  const dir = path.join(getPersistentDisbursementRoot(), kind);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function ensureDisbursementUploadDirs(): void {
  for (const kind of ['qr', 'proofs'] as DisbursementFileKind[]) {
    fs.mkdirSync(getDisbursementWriteDir(kind), { recursive: true });
    const legacy = path.join(getLegacyDisbursementRoot(), kind);
    fs.mkdirSync(legacy, { recursive: true });
  }
}

export function resolveDisbursementFilePath(
  kind: DisbursementFileKind,
  rawFilename: string
): string | null {
  const safeName = path.basename(String(rawFilename || ''));
  if (!safeName || safeName !== String(rawFilename || '').trim()) return null;
  if (safeName.includes('..')) return null;

  const dirs = [
    path.join(getPersistentDisbursementRoot(), kind),
    path.join(getLegacyDisbursementRoot(), kind),
  ];

  for (const dir of dirs) {
    const resolvedDir = path.resolve(dir);
    const fullPath = path.resolve(resolvedDir, safeName);
    if (!fullPath.startsWith(resolvedDir + path.sep)) continue;
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      return fullPath;
    }
  }
  return null;
}
