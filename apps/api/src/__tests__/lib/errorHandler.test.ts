import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import multer from 'multer';
import { errorHandler } from '../../middleware/errorHandler.js';
import { buildTestApp, withTestServer } from '../helpers/testServer.js';

function createMockResponse(headersSent = false) {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const res = { headersSent, status, json } as unknown as Response;
  return { res, status, json };
}

describe('errorHandler middleware', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('delegates to next(err) when headers have already been sent', () => {
    const err = new Error('boom after send');
    const { res, status, json } = createMockResponse(true);
    const next = vi.fn() as unknown as NextFunction;

    errorHandler(err, {} as Request, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith(err);
    expect(status).not.toHaveBeenCalled();
    expect(json).not.toHaveBeenCalled();
  });

  it('maps Multer LIMIT_FILE_SIZE to 413', () => {
    const err = new multer.MulterError('LIMIT_FILE_SIZE', 'files');
    const { res, status, json } = createMockResponse();
    const next = vi.fn() as unknown as NextFunction;

    errorHandler(err, {} as Request, res, next);

    expect(status).toHaveBeenCalledWith(413);
    expect(json).toHaveBeenCalledWith({
      error: 'File too large. Maximum allowed size is 25 MB per file.',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('maps other MulterError codes to 400 with original message', () => {
    const err = new multer.MulterError('LIMIT_FILE_COUNT', 'files');
    const { res, status, json } = createMockResponse();
    const next = vi.fn() as unknown as NextFunction;

    errorHandler(err, {} as Request, res, next);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({ error: err.message });
    expect(next).not.toHaveBeenCalled();
  });

  it('preserves explicit 4xx status and statusCode errors with fallback messages', () => {
    const payloadErr = Object.assign(new Error('request entity too large'), {
      status: 413,
    });
    const res1 = createMockResponse();
    errorHandler(payloadErr, {} as Request, res1.res, vi.fn() as unknown as NextFunction);
    expect(res1.status).toHaveBeenCalledWith(413);
    expect(res1.json).toHaveBeenCalledWith({ error: 'request entity too large' });

    const emptyPayloadErr = Object.assign(new Error(''), { status: 413 });
    const res2 = createMockResponse();
    errorHandler(emptyPayloadErr, {} as Request, res2.res, vi.fn() as unknown as NextFunction);
    expect(res2.status).toHaveBeenCalledWith(413);
    expect(res2.json).toHaveBeenCalledWith({ error: 'Payload too large' });

    const validationErr = Object.assign(new Error('Unsupported file type.'), {
      statusCode: 400,
    });
    const res3 = createMockResponse();
    errorHandler(validationErr, {} as Request, res3.res, vi.fn() as unknown as NextFunction);
    expect(res3.status).toHaveBeenCalledWith(400);
    expect(res3.json).toHaveBeenCalledWith({ error: 'Unsupported file type.' });

    const emptyBadReqErr = Object.assign(new Error(''), { statusCode: 400 });
    const res4 = createMockResponse();
    errorHandler(emptyBadReqErr, {} as Request, res4.res, vi.fn() as unknown as NextFunction);
    expect(res4.status).toHaveBeenCalledWith(400);
    expect(res4.json).toHaveBeenCalledWith({ error: 'Bad request' });
  });

  it('returns 500 with generic message for unexpected errors without leaking details', () => {
    const err = new Error('ENOENT: C:\\secret\\path');
    const { res, status, json } = createMockResponse();

    errorHandler(err, {} as Request, res, vi.fn() as unknown as NextFunction);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({ error: 'Internal server error' });
    expect(consoleErrorSpy).toHaveBeenCalledWith('[API Error]', err);
  });

  it('defaults invalid status values to 500 and hides messages on 5xx errors', () => {
    const invalidStatusErr = Object.assign(new Error('secret db string'), {
      status: 200,
      statusCode: 999,
    });
    const res1 = createMockResponse();
    errorHandler(invalidStatusErr, {} as Request, res1.res, vi.fn() as unknown as NextFunction);
    expect(res1.status).toHaveBeenCalledWith(500);
    expect(res1.json).toHaveBeenCalledWith({ error: 'Internal server error' });

    const unavailableErr = Object.assign(new Error('internal upstream detail'), {
      status: 503,
    });
    const res2 = createMockResponse();
    errorHandler(unavailableErr, {} as Request, res2.res, vi.fn() as unknown as NextFunction);
    expect(res2.status).toHaveBeenCalledWith(503);
    expect(res2.json).toHaveBeenCalledWith({ error: 'Internal server error' });
  });

  it('preserves body-parser 400 and hides thrown 500 errors through Express', async () => {
    const router = Router();
    router.post('/echo', (_req, res) => {
      res.json({ ok: true });
    });
    router.get('/crash', () => {
      throw new Error('secret crash path');
    });

    const app = buildTestApp(router);
    await withTestServer(app, async (baseUrl) => {
      const badJsonRes = await fetch(`${baseUrl}/api/echo`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{invalid json',
      });
      expect(badJsonRes.status).toBe(400);
      const badJsonBody = (await badJsonRes.json()) as { error: string };
      expect(badJsonBody.error).toBeTruthy();

      const crashRes = await fetch(`${baseUrl}/api/crash`);
      expect(crashRes.status).toBe(500);
      expect(await crashRes.json()).toEqual({ error: 'Internal server error' });
    });
  });
});
