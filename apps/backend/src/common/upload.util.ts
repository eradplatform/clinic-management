import { BadRequestException, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export const ALLOWED_UPLOAD_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);

export function getUploadRoot(): string {
  const configured = process.env.UPLOAD_DIR?.trim() || './uploads';
  const resolved = path.resolve(process.cwd(), configured);
  if (!fs.existsSync(resolved)) {
    fs.mkdirSync(resolved, { recursive: true });
  }
  return resolved;
}

export function getMaxUploadBytes(): number {
  const val = Number(process.env.MAX_UPLOAD_SIZE_BYTES ?? 10 * 1024 * 1024);
  return Number.isFinite(val) && val > 0 ? val : 10 * 1024 * 1024;
}

/**
 * Validates MIME type, extension, size, and magic header bytes before storing
 * an uploaded file inside a tenant-isolated subdirectory.
 */
export function saveValidatedUpload(
  tenantId: string,
  subdir: string,
  file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
): { originalName: string; storedFileName: string; mimeType: string; sizeBytes: number } {
  if (!file || !file.buffer) {
    throw new BadRequestException({
      errorCode: 'FILE_REQUIRED',
      message: 'Upload file is required',
    });
  }

  const maxBytes = getMaxUploadBytes();
  if (file.size > maxBytes || file.buffer.length > maxBytes) {
    throw new BadRequestException({
      errorCode: 'FILE_TOO_LARGE',
      message: `File exceeds maximum allowed size of ${maxBytes} bytes`,
    });
  }

  const safeOriginal = path.basename(file.originalname || 'file');
  const ext = path.extname(safeOriginal).toLowerCase();
  if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext) || !ALLOWED_UPLOAD_MIMES.has(file.mimetype)) {
    throw new BadRequestException({
      errorCode: 'UNSUPPORTED_FILE_TYPE',
      message: 'Only PDF, PNG, JPEG, and WEBP files are permitted',
    });
  }

  if (!matchesMagicBytes(file.buffer, file.mimetype)) {
    throw new BadRequestException({
      errorCode: 'INVALID_FILE_SIGNATURE',
      message: 'File contents do not match declared MIME type',
    });
  }

  const tenantDir = path.join(getUploadRoot(), path.basename(tenantId), path.basename(subdir));
  fs.mkdirSync(tenantDir, { recursive: true });

  const storedFileName = `${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(tenantDir, storedFileName);
  fs.writeFileSync(fullPath, file.buffer);

  return {
    originalName: safeOriginal,
    storedFileName,
    mimeType: file.mimetype,
    sizeBytes: file.buffer.length,
  };
}

export function resolveTenantUploadPath(
  tenantId: string,
  subdir: string,
  storedFileName: string,
): string {
  const safeName = path.basename(storedFileName);
  const fullPath = path.join(
    getUploadRoot(),
    path.basename(tenantId),
    path.basename(subdir),
    safeName,
  );
  if (!fs.existsSync(fullPath)) {
    throw new NotFoundException('Attachment file not found');
  }
  return fullPath;
}

function matchesMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 4) return false;
  if (mimeType === 'application/pdf') {
    return buf.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (mimeType === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}
