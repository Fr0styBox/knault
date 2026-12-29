import { describe, expect, it } from 'vitest';
import {
  extractJsonText,
  mergeNewBatchIntoExistingGraph,
  parseAiJson,
} from '../../rag/geminiHierarchy.js';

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

describe('mergeNewBatchIntoExistingGraph multi-document pages', () => {
  it('keeps page 1 snippets isolated per documentId instead of overwriting earlier docs', async () => {
    const existingNodes = [
      {
        id: 'subject_f1',
        parentNodeId: null,
        label: 'Notes',
        type: 'subject' as const,
        level: 0,
        summary: 'Root',
        keywords: [],
        references: [],
      },
    ];
    const newBatchNodes = [
      {
        id: 'docA_1',
        parentNodeId: 'subject_f1',
        documentId: 'docA',
        documentName: 'alpha.pdf',
        label: 'Alpha Topic',
        type: 'topic' as const,
        level: 1,
        summary: 'Alpha summary',
        keywords: [],
        references: [{ pageNumber: 1, snippet: 'Alpha ref' }],
      },
      {
        id: 'docB_1',
        parentNodeId: 'subject_f1',
        documentId: 'docB',
        documentName: 'beta.pdf',
        label: 'Beta Topic',
        type: 'topic' as const,
        level: 1,
        summary: 'Beta summary',
        keywords: [],
        references: [{ pageNumber: 1, snippet: 'Beta ref' }],
      },
    ];
    const newBatchPages = [
      {
        documentId: 'docA',
        pageNumber: 1,
        text: 'ALPHA UNIQUE PAGE ONE CONTENT',
        lines: [],
      },
      {
        documentId: 'docB',
        pageNumber: 1,
        text: 'BETA UNIQUE PAGE ONE CONTENT',
        lines: [],
      },
    ];

    const result = await mergeNewBatchIntoExistingGraph(
      existingNodes,
      [],
      newBatchNodes,
      newBatchPages,
      {
        folderId: 'f1',
        folderName: 'Notes',
        documentId: 'docA',
        documentName: 'alpha.pdf',
      },
    );

    const alphaNode = result.nodes.find((n) => n.label === 'Alpha Topic');
    const betaNode = result.nodes.find((n) => n.label === 'Beta Topic');
    expect(alphaNode?.references[0]?.snippet).toContain('ALPHA UNIQUE');
    expect(betaNode?.references[0]?.snippet).toContain('BETA UNIQUE');
  });
});
