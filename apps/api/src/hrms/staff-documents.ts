/**
 * Employee document files (Aadhaar, PAN, offer letter, …).
 * Stored outside the build folder. Streamed only to the owner or HR.
 * JPG, PNG, WEBP and PDF. Max 5 MB. Contents checked.
 */
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import multer from 'multer';
import { sniffImage } from './staff-photos.js';

export const MAX_DOC_BYTES = 5 * 1024 * 1024;

export function getStaffDocsDir(): string {
  if (process.env.STAFF_DOCS_DIR?.trim()) return path.resolve(process.env.STAFF_DOCS_DIR.trim());
  const hostinger = path.join(os.homedir(), 'domains', 'api.dnyanvedh.com');
  if (fs.existsSync(hostinger))
    return path.join(hostinger, 'uploads-persistent', 'staff-documents');
  if (fs.existsSync('/workspace'))
    return path.join('/workspace', 'uploads-persistent', 'staff-documents');
  return path.resolve(process.cwd(), 'uploads-persistent', 'staff-documents');
}

export const staffDocUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOC_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    const okExt = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'].includes(ext);
    const okMime = [
      'image/jpeg',
      'image/pjpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ].includes(mime);
    if (!okExt || !okMime) {
      return cb(new Error('Upload a JPG, PNG, WEBP or PDF (up to 5 MB).'));
    }
    cb(null, true);
  },
});

function sniffPdf(buf: Buffer | undefined | null): boolean {
  return !!buf && buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
}

export function saveStaffDocument(
  file: Express.Multer.File | undefined,
  owner: { source: string; id: number }
): { filename: string; mime: string; size: number } {
  const fail = (m: string) => Object.assign(new Error(m), { statusCode: 400 });
  if (!file) throw fail('Please choose a file to upload.');
  const ext = path.extname(file.originalname || '').toLowerCase();
  const image = sniffImage(file.buffer);
  const pdf = sniffPdf(file.buffer);
  if (!image && !pdf) throw fail('This file is not a valid JPG, PNG, WEBP or PDF.');
  if (pdf && ext !== '.pdf') throw fail('The file contents do not match its extension.');
  if (image) {
    const claimed = ext === '.jpeg' ? '.jpg' : ext;
    if (claimed !== image) throw fail('The file contents do not match its extension.');
  }
  const dir = getStaffDocsDir();
  fs.mkdirSync(dir, { recursive: true });
  const tag = owner.source === 'users' ? 'u' : 's';
  const realExt = pdf ? '.pdf' : image;
  const filename = `sd-${tag}${owner.id}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${realExt}`;
  fs.writeFileSync(path.join(dir, filename), file.buffer, { mode: 0o640 });
  const mime = pdf
    ? 'application/pdf'
    : realExt === '.png'
      ? 'image/png'
      : realExt === '.webp'
        ? 'image/webp'
        : 'image/jpeg';
  return { filename, mime, size: file.buffer.length };
}

export function safeDocName(raw: string): string | null {
  const t = String(raw || '').trim();
  if (!t || t.length > 200 || t !== path.basename(t) || t.includes('..')) return null;
  if (!/^sd-[A-Za-z0-9._-]+$/.test(t)) return null;
  const ext = path.extname(t).toLowerCase();
  return ['.jpg', '.png', '.webp', '.pdf'].includes(ext) ? t : null;
}

export function resolveStaffDocument(
  raw: string
): { fullPath: string; contentType: string } | null {
  const name = safeDocName(raw);
  if (!name) return null;
  const root = path.resolve(getStaffDocsDir());
  const full = path.resolve(root, name);
  if (!full.startsWith(root + path.sep)) return null;
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
  const ext = path.extname(name).toLowerCase();
  const contentType =
    ext === '.pdf'
      ? 'application/pdf'
      : ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : 'image/jpeg';
  return { fullPath: full, contentType };
}

export function removeStaffDocument(raw: string | null | undefined) {
  const name = raw ? safeDocName(raw) : null;
  if (!name) return;
  const full = path.resolve(getStaffDocsDir(), name);
  if (fs.existsSync(full)) fs.unlinkSync(full);
}
