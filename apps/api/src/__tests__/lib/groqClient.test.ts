import { afterEach, describe, expect, it, vi } from 'vitest';
import { callGroqChat } from '../../rag/groqClient.js';

describe('callGroqChat', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('forwards caller maxTokens above 4096 without clamping', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ finish_reason: 'stop', message: { content: 'ok' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await callGroqChat('gsk_test', 'hello', { maxTokens: 12288 });

    expect(res.status).toBe(200);
    expect(res.text).toBe('ok');
    const body = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body)) as {
      max_tokens: number;
    };
    expect(body.max_tokens).toBe(12288);
  });

  it('treats finish_reason "length" as a truncation error instead of returning partial output', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({
          choices: [
            { finish_reason: 'length', message: { content: '{"partial":' } },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await callGroqChat('gsk_test', 'long prompt', {
      maxTokens: 8192,
      jsonMode: true,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(res.status).toBe(502);
    expect(res.text).toBeUndefined();
    expect(res.errorMessage).toMatch(/truncated|length/i);
  });
});
