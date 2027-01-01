import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getLegacyDisbursementRoot,
  getPersistentDisbursementRoot,
  resolveDisbursementFilePath,
} from './disbursement-uploads.js';

describe('disbursement persistent upload path', () => {
  const originalDir = process.env.DISBURSEMENT_UPLOADS_DIR;

  afterEach(() => {
    if (originalDir === undefined) delete process.env.DISBURSEMENT_UPLOADS_DIR;
    else process.env.DISBURSEMENT_UPLOADS_DIR = originalDir;
    vi.restoreAllMocks();
  });

  it('prefers DISBURSEMENT_UPLOADS_DIR when set', () => {
    process.env.DISBURSEMENT_UPLOADS_DIR = '/tmp/custom-disbursement-uploads';
    expect(getPersistentDisbursementRoot()).toBe(path.resolve('/tmp/custom-disbursement-uploads'));
  });

  it('falls back to the local persistent uploads folder', () => {
    delete process.env.DISBURSEMENT_UPLOADS_DIR;
    const root = getPersistentDisbursementRoot();
    expect(root.endsWith(path.join('uploads-persistent', 'disbursements'))).toBe(true);
    expect(root.includes('etaxwala')).toBe(false);
    expect(root.includes('dnyanvedh')).toBe(false);
  });

  it('still finds older files in the per-version uploads folder', () => {
    const legacyDir = path.join(getLegacyDisbursementRoot(), 'proofs');
    fs.mkdirSync(legacyDir, { recursive: true });
    const filename = `legacy-proof-${Date.now()}.png`;
    const legacyFile = path.join(legacyDir, filename);
    fs.writeFileSync(legacyFile, 'legacy');
    expect(resolveDisbursementFilePath('proofs', filename)).toBe(legacyFile);
    fs.unlinkSync(legacyFile);
  });
});
