import { describe, expect, it } from 'vitest';
import { extractJsonText, parseAiJson } from '../../rag/geminiHierarchy.js';

describe('geminiHierarchy JSON extraction', () => {
  it('preserves inner code fences inside JSON string values', () => {
    const raw = JSON.stringify({
      children: [
        {
          label: 'Code Example',
          summary: 'Example:\n```sql\nSELECT 1;\n```\nEnd.',
        },
      ],
    });

    expect(extractJsonText(raw)).toBe(raw);
    expect(parseAiJson(raw)).toEqual({
      children: [
        {
          label: 'Code Example',
          summary: 'Example:\n```sql\nSELECT 1;\n```\nEnd.',
        },
      ],
    });
  });

  it('strips outer markdown fences without truncating inner fences', () => {
    const inner = '{"children":[{"label":"JS","summary":"Use ```const x = 1;```"}]}';
    const raw = `\`\`\`json\n${inner}\n\`\`\``;

    expect(extractJsonText(raw)).toBe(inner);
    expect(parseAiJson(raw)).toEqual({
      children: [{ label: 'JS', summary: 'Use ```const x = 1;```' }],
    });
  });

  it('removes trailing commas outside strings while preserving ,] and ,} inside strings', () => {
    const raw =
      '{"children":[{"label":"Syntax","summary":"Keep ,] and , } verbatim",},],}';

    expect(parseAiJson(raw)).toEqual({
      children: [{ label: 'Syntax', summary: 'Keep ,] and , } verbatim' }],
    });
  });
});
