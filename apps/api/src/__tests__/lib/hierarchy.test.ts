import { describe, expect, it } from 'vitest';
import type { KnowledgeNode } from '@knowledge-vault/shared';
import { buildHeadingGraph } from '../../rag/hierarchyBuilder.js';
import { finalizeTree } from '../../rag/treeUtils.js';

describe('hierarchyBuilder & finalizeTree fallback', () => {
  it('creates multi-level hierarchy and filters SQL/table noise', () => {
    const pages = [
      {
        pageNumber: 1,
        text: '',
        lines: [
          { text: 'UNIT 1: Database Foundations', fontSize: 18, pageNumber: 1 },
          { text: '1. All About DBMS', fontSize: 12, pageNumber: 1 },
          { text: 'DBMS manages structured data.', fontSize: 10, pageNumber: 1 },
          { text: '1.1 Database Languages', fontSize: 11, pageNumber: 1 },
          { text: '1.1.1 Data Definition Language', fontSize: 10, pageNumber: 1 },
          { text: 'SELECT * FROM STUDENT;', fontSize: 10, pageNumber: 1 },
          { text: 'PR1 – PR1 PS1 PS1 –', fontSize: 10, pageNumber: 1 },
          { text: 'Figure 1: Architecture', fontSize: 10, pageNumber: 1 },
        ],
      },
    ];

    const { nodes, edges } = buildHeadingGraph(pages, {
      folderId: 'f1',
      folderName: 'DBMS',
      documentId: 'doc1',
      documentName: 'dbms.pdf',
    });

    const labels = nodes.map((n) => n.label);
    expect(labels).toContain('DBMS');
    expect(labels).toContain('UNIT 1: Database Foundations');
    expect(labels).toContain('1. All About DBMS');
    expect(labels).toContain('1.1 Database Languages');
    expect(labels).toContain('1.1.1 Data Definition Language');

    // Noise must NOT become graph nodes
    expect(labels.some((l) => l.includes('SELECT *'))).toBe(false);
    expect(labels.some((l) => l.includes('PR1'))).toBe(false);
    expect(labels.some((l) => l.startsWith('Figure 1'))).toBe(false);

    const ids = new Set(nodes.map((n) => n.id));
    expect(edges.every((e) => ids.has(e.source) && ids.has(e.target))).toBe(true);
    expect(Math.max(...nodes.map((n) => n.level))).toBeGreaterThanOrEqual(4);
  });

  it('groups excess siblings when maxChildrenFallback is exceeded', () => {
    const nodes: KnowledgeNode[] = [
      {
        id: 'root',
        parentNodeId: null,
        label: 'Subject',
        type: 'subject',
        level: 0,
        summary: '',
        keywords: [],
        references: [],
      },
      ...Array.from({ length: 14 }, (_, i): KnowledgeNode => ({
        id: `n-${i + 1}`,
        parentNodeId: 'root',
        label: `Topic ${i + 1}`,
        type: 'topic',
        level: 1,
        summary: '',
        keywords: [],
        references: [{ pageNumber: i + 1, snippet: `Page ${i + 1}` }],
      })),
    ];

    const result = finalizeTree(nodes, [], { maxChildrenFallback: 10 });
    const directRootChildren = result.nodes.filter((n) => n.parentNodeId === 'root');

    expect(directRootChildren.length).toBeLessThanOrEqual(10);
    expect(result.nodes[0].pageRange).toEqual({ start: 1, end: 14 });
  });

  it('reuses duplicate sibling heading on stack instead of mis-parenting content', () => {
    const pages = [
      {
        pageNumber: 1,
        text: '',
        lines: [
          { text: 'UNIT 1: SQL Basics', fontSize: 18, pageNumber: 1 },
          { text: '1. Select Query', fontSize: 12, pageNumber: 1 },
          { text: '1.1 Syntax', fontSize: 11, pageNumber: 1 },
          { text: 'First syntax note.', fontSize: 10, pageNumber: 1 },
        ],
      },
      {
        pageNumber: 2,
        text: '',
        lines: [
          { text: '1.1 Syntax', fontSize: 11, pageNumber: 2 },
          { text: 'Second syntax note.', fontSize: 10, pageNumber: 2 },
          { text: '1.1.1 Optional Clauses', fontSize: 10.5, pageNumber: 2 },
        ],
      },
    ];

    const { nodes } = buildHeadingGraph(pages, {
      folderId: 'f1',
      folderName: 'SQL',
      documentId: 'doc1',
      documentName: 'sql.pdf',
    });

    const syntaxNodes = nodes.filter((n) => n.label === '1.1 Syntax');
    expect(syntaxNodes).toHaveLength(1);
    const syntaxNode = syntaxNodes[0];
    expect(syntaxNode.summary).toContain('First syntax note.');
    expect(syntaxNode.summary).toContain('Second syntax note.');

    const optionalClauses = nodes.find((n) => n.label === '1.1.1 Optional Clauses');
    expect(optionalClauses?.parentNodeId).toBe(syntaxNode.id);
    expect(syntaxNode.references.map((r) => r.pageNumber)).toEqual([1, 2]);
  });
});
