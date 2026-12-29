import path from 'node:path';
import { Router } from 'express';
import type { Request, Response } from 'express';
import { readJsonFileSafe, writeJsonFileAtomic } from '../../lib/jsonFile.js';
import type { AiProvider, RagSystem } from '../../rag/pipeline.js';

interface StoredSettings {
  provider?: AiProvider;
  geminiApiKey?: string;
  groqApiKey?: string;
}

const SETTINGS_FILE = path.resolve(process.cwd(), 'data', 'settings.json');

export function loadStoredSettings(): StoredSettings {
  const parsed = readJsonFileSafe<Partial<StoredSettings> | null>(
    SETTINGS_FILE,
    null,
    'Settings',
  );
  if (!parsed || typeof parsed !== 'object') return {};
  return {
    provider:
      parsed.provider === 'groq' || parsed.provider === 'gemini'
        ? parsed.provider
        : undefined,
    geminiApiKey:
      typeof parsed.geminiApiKey === 'string'
        ? parsed.geminiApiKey.trim()
        : '',
    groqApiKey:
      typeof parsed.groqApiKey === 'string' ? parsed.groqApiKey.trim() : '',
  };
}

function saveSettingsToDisk(settings: StoredSettings): void {
  const clean: StoredSettings = {};
  if (settings.provider === 'groq' || settings.provider === 'gemini') {
    clean.provider = settings.provider;
  }
  if (settings.geminiApiKey?.trim()) {
    clean.geminiApiKey = settings.geminiApiKey.trim();
  }
  if (settings.groqApiKey?.trim()) {
    clean.groqApiKey = settings.groqApiKey.trim();
  }
  writeJsonFileAtomic(SETTINGS_FILE, clean, true, {
    dirMode: 0o700,
    fileMode: 0o600,
  });
}

function maskKey(key: string): string {
  if (!key) return '';
  if (key.length <= 8) return '••••••••';
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

export function createSettingsRouter(
  ragSystem: RagSystem,
  envKeys: { geminiApiKey: string; groqApiKey: string },
): Router {
  const router = Router();

  const buildStatus = () => {
    const stored = loadStoredSettings();
    const userGemini = stored.geminiApiKey?.trim() ?? '';
    const userGroq = stored.groqApiKey?.trim() ?? '';
    const envGemini = envKeys.geminiApiKey.trim();
    const envGroq = envKeys.groqApiKey.trim();

    const geminiQuota = ragSystem.quotaState.gemini;
    const groqQuota = ragSystem.quotaState.groq;

    const gemini = userGemini
      ? {
          hasKey: true,
          source: 'user' as const,
          maskedKey: maskKey(userGemini),
          model: ragSystem.geminiModel,
          quotaExceeded: geminiQuota.exceeded,
          quotaMessage: geminiQuota.message,
          quotaAt: geminiQuota.at,
        }
      : envGemini
        ? {
            hasKey: true,
            source: 'env' as const,
            maskedKey: maskKey(envGemini),
            model: ragSystem.geminiModel,
            quotaExceeded: geminiQuota.exceeded,
            quotaMessage: geminiQuota.message,
            quotaAt: geminiQuota.at,
          }
        : {
            hasKey: false,
            source: 'none' as const,
            maskedKey: '',
            model: ragSystem.geminiModel,
            quotaExceeded: false,
            quotaMessage: null,
            quotaAt: null,
          };

    const groq = userGroq
      ? {
          hasKey: true,
          source: 'user' as const,
          maskedKey: maskKey(userGroq),
          model: ragSystem.groqModel,
          quotaExceeded: groqQuota.exceeded,
          quotaMessage: groqQuota.message,
          quotaAt: groqQuota.at,
        }
      : envGroq
        ? {
            hasKey: true,
            source: 'env' as const,
            maskedKey: maskKey(envGroq),
            model: ragSystem.groqModel,
            quotaExceeded: groqQuota.exceeded,
            quotaMessage: groqQuota.message,
            quotaAt: groqQuota.at,
          }
        : {
            hasKey: false,
            source: 'none' as const,
            maskedKey: '',
            model: ragSystem.groqModel,
            quotaExceeded: false,
            quotaMessage: null,
            quotaAt: null,
          };

    const provider = ragSystem.activeProvider;
    const active = provider === 'groq' ? groq : gemini;

    return {
      provider,
      gemini,
      groq,
      hasKey: active.hasKey,
      source: active.source,
      maskedKey: active.maskedKey,
      model: active.model,
      quotaExceeded: active.quotaExceeded,
      quotaMessage: active.quotaMessage,
      quotaAt: active.quotaAt,
    };
  };

  router.get('/settings/api-key', (_req: Request, res: Response) => {
    res.json(buildStatus());
  });

  router.post('/settings/api-key', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      provider?: unknown;
      apiKey?: unknown;
      action?: unknown;
    };

    if (body.provider !== 'gemini' && body.provider !== 'groq') {
      res.status(400).json({
        error: "Invalid provider. Expected 'gemini' or 'groq'.",
      });
      return;
    }
    const targetProvider: AiProvider = body.provider;

    const action = body.action ?? 'save';
    if (action !== 'save' && action !== 'remove' && action !== 'select') {
      res.status(400).json({
        error: "Invalid action. Expected 'save', 'remove', or 'select'.",
      });
      return;
    }

    const stored = loadStoredSettings();

    if (action === 'select') {
      stored.provider = targetProvider;
    } else if (action === 'remove') {
      if (targetProvider === 'groq') {
        stored.groqApiKey = '';
        if (stored.provider === 'groq') stored.provider = 'gemini';
      } else {
        stored.geminiApiKey = '';
        if (stored.provider === 'gemini' && (stored.groqApiKey || envKeys.groqApiKey)) {
          stored.provider = 'groq';
        }
      }
    } else {
      const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
      if (!apiKey) {
        res.status(400).json({
          error: 'apiKey must be a non-empty string when saving.',
        });
        return;
      }
      if (targetProvider === 'groq') {
        stored.groqApiKey = apiKey;
        stored.provider = 'groq';
      } else {
        stored.geminiApiKey = apiKey;
        stored.provider = 'gemini';
      }
    }

    saveSettingsToDisk(stored);
    const nextGeminiKey = stored.geminiApiKey?.trim() || envKeys.geminiApiKey.trim();
    const nextGroqKey = stored.groqApiKey?.trim() || envKeys.groqApiKey.trim();
    // Only update keys that actually changed so switching provider preserves the other provider's quota state.
    if (nextGeminiKey !== ragSystem.geminiApiKey) {
      ragSystem.setGeminiApiKey(nextGeminiKey);
    }
    if (nextGroqKey !== ragSystem.groqApiKey) {
      ragSystem.setGroqApiKey(nextGroqKey);
    }
    ragSystem.setAiProvider(
      stored.provider ?? (ragSystem.groqApiKey && !ragSystem.geminiApiKey ? 'groq' : 'gemini'),
    );

    res.json(buildStatus());
  });

  return router;
}
