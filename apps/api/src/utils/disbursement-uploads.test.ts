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

  it('writes under api.etaxwala.in and never under api.dnyanvedh.com', () => {
    delete process.env.DISBURSEMENT_UPLOADS_DIR;
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'etax-home-'));
    const dnyanvedh = path.join(home, 'domains', 'api.dnyanvedh.com');
    const etaxPersistent = path.join(home, 'domains', 'api.etaxwala.in', 'uploads-persistent');
    fs.mkdirSync(dnyanvedh, { recursive: true });
    fs.writeFileSync(path.join(dnyanvedh, 'DO_NOT_UPLOAD_HERE'), 'blocked');
    fs.mkdirSync(etaxPersistent, { recursive: true });
    vi.spyOn(os, 'homedir').mockReturnValue(home);

    const root = getPersistentDisbursementRoot();
    expect(root).toBe(path.join(etaxPersistent, 'disbursements'));
    expect(root.includes('api.dnyanvedh.com')).toBe(false);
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
