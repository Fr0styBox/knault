export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';

// Active chat models on this Groq free tier — each has its own separate 8K TPM / 200K TPD quota.
// Rotating across all 3 gives 3× effective throughput (24K TPM / 600K TPD).
const GROQ_POOL_MODELS = [
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
];

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

let nextModelIndex = 0;

export interface GroqChatResult {
  status: number;
  text?: string;
  modelUsed?: string;
  errorMessage?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryDelayMs(response: Response, errText: string): number {
  const retryAfter = response.headers.get('retry-after');
  if (retryAfter) {
    const sec = Number(retryAfter);
    if (Number.isFinite(sec) && sec > 0) {
      return Math.min(60_000, Math.ceil(sec * 1000) + 1000);
    }
    const dateMs = Date.parse(retryAfter);
    if (Number.isFinite(dateMs)) {
      const diff = dateMs - Date.now();
      if (diff > 0) return Math.min(60_000, diff + 1000);
    }
  }
  const minSecMatch = errText.match(/try again in\s+(?:(\d+)m)?\s*([\d.]+)\s*(ms|s)/i);
  if (minSecMatch) {
    const mins = minSecMatch[1] ? Number(minSecMatch[1]) : 0;
    const val = Number(minSecMatch[2]);
    if (Number.isFinite(mins) && Number.isFinite(val)) {
      const unitMs = minSecMatch[3].toLowerCase() === 's' ? val * 1000 : val;
      const totalMs = mins * 60_000 + unitMs;
      if (totalMs > 0) return Math.min(60_000, Math.ceil(totalMs) + 1000);
    }
  }
  return 10_000;
}

function buildRotatedModels(preferredModel?: string): string[] {
  const start = nextModelIndex % GROQ_POOL_MODELS.length;
  nextModelIndex = (nextModelIndex + 1) % GROQ_POOL_MODELS.length;
  const rotatedPool = [
    ...GROQ_POOL_MODELS.slice(start),
    ...GROQ_POOL_MODELS.slice(0, start),
  ];
  // Keep an explicit custom preferred model first; rotate only the fallback pool.
  if (preferredModel && !GROQ_POOL_MODELS.includes(preferredModel)) {
    return [preferredModel, ...rotatedPool];
  }
  return rotatedPool;
}

export async function callGroqChat(
  apiKey: string,
  prompt: string,
  options: {
    model?: string;
    jsonMode?: boolean;
    maxTokens?: number;
  } = {},
): Promise<GroqChatResult> {
  const cleanKey = apiKey.trim().replace(/^["']|["']$/g, '').trim();
  const models = buildRotatedModels(options.model?.trim());

  let lastError = 'Groq request failed.';
  let lastStatus = 502;
  let minWaitMs = 15_000;

  // Up to 4 full rounds across the 3-model pool (wait only if all 3 hit 429)
  for (let round = 0; round < 4; round++) {
    minWaitMs = 15_000;
    let sawRateLimit = false;
    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      let response: Response;
      try {
        response = await fetch(GROQ_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cleanKey}`,
          },
          signal: AbortSignal.timeout(50_000),
          body: JSON.stringify({
            model,
            temperature: 0.1,
            max_tokens: Math.max(1, Math.floor(options.maxTokens ?? 4096)),
            ...(options.jsonMode ? { response_format: { type: 'json_object' } } : {}),
            messages: [{ role: 'user', content: prompt }],
          }),
        });
      } catch (err) {
        lastStatus = 503;
        lastError = `Network/timeout error on Groq (${model}): ${err instanceof Error ? err.message : String(err)}`;
        console.warn(`[Groq] ${lastError}`);
        continue;
      }

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        lastStatus = response.status;
        lastError = `Groq API error (${response.status}, ${model}): ${errText.slice(0, 220) || response.statusText}`;

        if (response.status === 429) {
          sawRateLimit = true;
          const waitMs = parseRetryDelayMs(response, errText);
          minWaitMs = Math.min(minWaitMs, waitMs);
          console.warn(
            `[Groq] 429 on ${model} — rotating immediately to next model (retry in ${(waitMs / 1000).toFixed(1)}s)...`,
          );
          continue;
        }

        const canFallback =
          response.status === 404 ||
          response.status === 413 ||
          response.status === 503 ||
          response.status === 500 ||
          response.status === 400;
        if (canFallback) {
          console.warn(
            `[Groq] Switching from ${model} (status ${response.status}): ${errText.slice(0, 120)}`,
          );
          continue;
        }
        return { status: lastStatus, errorMessage: lastError };
      }

      let data: {
        choices?: Array<{
          finish_reason?: string | null;
          message?: { content?: string };
        }>;
      };
      try {
        data = (await response.json()) as typeof data;
      } catch (err) {
        lastStatus = 502;
        lastError = `Invalid JSON response from Groq (${model}): ${err instanceof Error ? err.message : String(err)}`;
        console.warn(`[Groq] ${lastError}`);
        continue;
      }
      const choice = data.choices?.[0];
      if (choice?.finish_reason === 'length') {
        lastStatus = 502;
        lastError = `Groq API (${model}) response was truncated (finish_reason: length).`;
        console.warn(`[Groq] ${lastError}`);
        continue;
      }
      const text = choice?.message?.content?.trim();
      if (!text) {
        lastStatus = 502;
        lastError = `Groq API (${model}) returned an empty response.`;
        continue;
      }
      return { status: 200, text, modelUsed: model };
    }

    if (round < 3 && sawRateLimit) {
      console.warn(
        `[Groq] Hit 429 across pool (${models.length} models) — waiting ${(minWaitMs / 1000).toFixed(1)}s before round ${round + 2}/4...`,
      );
      await sleep(minWaitMs);
    } else {
      break;
    }
  }

  return { status: lastStatus, errorMessage: lastError };
}
