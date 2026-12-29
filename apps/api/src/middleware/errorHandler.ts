import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';

const MAX_FILE_SIZE_MESSAGE =
  'File too large. Maximum allowed size is 25 MB per file.';

function resolveStatus(err: unknown): number {
  if (err instanceof multer.MulterError) {
    return err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
  }

  if (typeof err === 'object' && err !== null) {
    const record = err as { status?: unknown; statusCode?: unknown };
    for (const candidate of [record.status, record.statusCode]) {
      if (
        typeof candidate === 'number' &&
        Number.isInteger(candidate) &&
        candidate >= 400 &&
        candidate <= 599
      ) {
        return candidate;
      }
    }
  }

  return 500;
}

function resolveMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (
    typeof err === 'object' &&
    err !== null &&
    'message' in err &&
    typeof err.message === 'string'
  ) {
    return err.message;
  }
  return '';
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  const status = resolveStatus(err);
  if (status >= 500) {
    console.error('[API Error]', err);
    res.status(status).json({ error: 'Internal server error' });
    return;
  }

  const message =
    err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
      ? MAX_FILE_SIZE_MESSAGE
      : resolveMessage(err) || (status === 413 ? 'Payload too large' : 'Bad request');

  console.error('[API Error]', status, message);
  res.status(status).json({ error: message });
}
