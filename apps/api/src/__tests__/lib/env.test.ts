import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const TRACKED_ENV_KEYS = [
  'PORT',
  'VECTOR_STORE',
  'CHROMA_URL',
  'CHROMA_COLLECTION',
  'CORS_ORIGIN',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'GROQ_API_KEY',
  'GROQ_MODEL',
  'AI_PROVIDER',
] as const;

function createTempMonorepo(rootEnv: string, apiEnv?: string): {
  rootDir: string;
  apiDir: string;
} {
  const rootDir = mkdtempSync(path.join(os.tmpdir(), 'kv-env-test-'));
  const apiDir = path.join(rootDir, 'apps', 'api');
  mkdirSync(apiDir, { recursive: true });
  writeFileSync(path.join(rootDir, '.env'), rootEnv, 'utf8');
  if (apiEnv !== undefined) {
    writeFileSync(path.join(apiDir, '.env'), apiEnv, 'utf8');
  }
  return { rootDir, apiDir };
}

describe('env loading precedence', () => {
  let originalCwd: string;
  let originalEnv: Map<string, string | undefined>;
  let tempRootDir: string | null = null;

  beforeEach(() => {
    originalCwd = process.cwd();
    originalEnv = new Map();
    for (const key of TRACKED_ENV_KEYS) {
      originalEnv.set(key, process.env[key]);
      delete process.env[key];
    }
    vi.resetModules();
  });

  afterEach(() => {
    process.chdir(originalCwd);
    for (const [key, value] of originalEnv.entries()) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    if (tempRootDir) {
      rmSync(tempRootDir, { recursive: true, force: true });
      tempRootDir = null;
    }
    vi.resetModules();
  });

  it('lets apps/api/.env override monorepo root ../../.env', async () => {
    const { rootDir, apiDir } = createTempMonorepo(
      'PORT=6001\nGEMINI_MODEL=root-gemini\n',
      'PORT=7001\nGEMINI_MODEL=local-gemini\n',
    );
    tempRootDir = rootDir;
    process.chdir(apiDir);

    const { env } = await import('../../config/env.js');

    expect(env.port).toBe(7001);
    expect(env.geminiModel).toBe('local-gemini');
    expect(process.env.PORT).toBe('7001');
    expect(process.env.GEMINI_MODEL).toBe('local-gemini');
  });

  it('falls back to variables defined only in monorepo root ../../.env', async () => {
    const { rootDir, apiDir } = createTempMonorepo(
      'CHROMA_URL=http://chroma-root:8000\nCHROMA_COLLECTION=root_collection\nCORS_ORIGIN=http://root.local\n',
      'PORT=7002\n',
    );
    tempRootDir = rootDir;
    process.chdir(apiDir);

    const { env } = await import('../../config/env.js');

    expect(env.port).toBe(7002);
    expect(env.chromaUrl).toBe('http://chroma-root:8000');
    expect(env.chromaCollection).toBe('root_collection');
    expect(env.corsOrigin).toBe('http://root.local');
  });

  it('lets existing process.env values override both .env files', async () => {
    const { rootDir, apiDir } = createTempMonorepo(
      'PORT=6001\nGEMINI_MODEL=root-gemini\nCHROMA_URL=http://chroma-root:8000\n',
      'PORT=7001\nGEMINI_MODEL=local-gemini\n',
    );
    tempRootDir = rootDir;
    process.env.PORT = '8000';
    process.env.GEMINI_MODEL = 'shell-gemini';
    process.env.CHROMA_URL = 'http://shell-chroma:9000';
    process.chdir(apiDir);

    const { env } = await import('../../config/env.js');

    expect(env.port).toBe(8000);
    expect(env.geminiModel).toBe('shell-gemini');
    expect(env.chromaUrl).toBe('http://shell-chroma:9000');
  });
});
