import fs from 'node:fs';
import path from 'node:path';
import { readJsonFileSafe, writeJsonFileAtomic } from '../../lib/jsonFile.js';
import type { ExtractedPage } from '../../rag/types.js';

const PAGES_DIR = path.resolve(process.cwd(), 'data', 'pages');
const VECTORS_FILE = path.resolve(process.cwd(), 'data', 'vectors.json');

interface StoredVectorRow {
  text: string;
  metadata: {
    documentId: string;
    documentName: string;
    pageNumber: number;
    chunkIndex: number;
  };
}

/**
 * Deduplicates overlapping chunk text from the same page without losing a
 * single character. Matches the longest suffix-prefix overlap between
 * consecutive chunks on that page.
 */
function stitchChunksLosslessly(chunks: string[]): string {
  if (chunks.length === 0) return '';
  let result = chunks[0];

  for (let i = 1; i < chunks.length; i++) {
    const next = chunks[i];
    const maxOverlap = Math.min(result.length, next.length, 300);
    let overlap = 0;

    for (let len = maxOverlap; len >= 12; len--) {
      if (result.endsWith(next.slice(0, len))) {
        overlap = len;
        break;
      }
    }

    if (overlap > 0) {
      result += next.slice(overlap);
    } else {
      result += '\n' + next;
    }
  }

  return result;
}

const DOCUMENT_ID_RE = /^[a-zA-Z0-9_-]+$/;

export function isValidDocumentId(documentId: string): boolean {
  return DOCUMENT_ID_RE.test(documentId);
}

/**
 * Persists every extracted PDF page verbatim so clicking ANY node in the
 * knowledge graph can display 100% complete PDF content with zero truncation.
 */
const MAX_CACHED_DOCUMENTS = 32;
const MISS_CACHE_TTL_MS = 30_000;

export class PageStore {
  private readonly cache = new Map<string, ExtractedPage[]>();
  private readonly missingCache = new Map<string, number>();

  private setCached(documentId: string, pages: ExtractedPage[]): void {
    this.missingCache.delete(documentId);
    if (this.cache.has(documentId)) {
      this.cache.delete(documentId);
    } else if (this.cache.size >= MAX_CACHED_DOCUMENTS) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) this.cache.delete(oldestKey);
    }
    this.cache.set(documentId, pages);
  }

  private filePath(documentId: string): string {
    if (!isValidDocumentId(documentId)) {
      throw Object.assign(new Error('Invalid document ID.'), { statusCode: 400 });
    }
    const baseDir = path.resolve(PAGES_DIR);
    const resolved = path.resolve(baseDir, `${documentId}.json`);
    if (!resolved.startsWith(baseDir + path.sep)) {
      throw Object.assign(new Error('Invalid document ID.'), { statusCode: 400 });
    }
    return resolved;
  }

  savePages(documentId: string, pages: ExtractedPage[]): void {
    const compact = pages.map((p) => ({
      pageNumber: p.pageNumber,
      text: p.text,
      lines: p.lines,
    }));
    writeJsonFileAtomic(this.filePath(documentId), compact, false);
    this.setCached(documentId, compact);
  }

  getPages(documentId: string): ExtractedPage[] {
    if (!isValidDocumentId(documentId)) return [];

    const cached = this.cache.get(documentId);
    if (cached) {
      // Refresh insertion order for simple LRU eviction.
      this.cache.delete(documentId);
      this.cache.set(documentId, cached);
      return cached;
    }

    const missAt = this.missingCache.get(documentId);
    if (missAt !== undefined) {
      if (Date.now() - missAt < MISS_CACHE_TTL_MS) return [];
      this.missingCache.delete(documentId);
    }

    const target = this.filePath(documentId);
    if (fs.existsSync(target)) {
      const parsed = readJsonFileSafe<unknown>(target, null, 'PageStore');
      if (Array.isArray(parsed)) {
        this.setCached(documentId, parsed as ExtractedPage[]);
        return parsed as ExtractedPage[];
      }
    }

    // Fallback for PDFs uploaded before PageStore existed: reconstruct verbatim
    // page text by stitching overlapping chunks from vectors.json.
    const reconstructed = this.reconstructFromVectors(documentId);
    if (reconstructed.length > 0) {
      this.savePages(documentId, reconstructed);
    } else {
      this.missingCache.set(documentId, Date.now());
    }
    return reconstructed;
  }

  deletePages(documentId: string): void {
    if (!isValidDocumentId(documentId)) return;
    this.cache.delete(documentId);
    this.missingCache.delete(documentId);
    const target = this.filePath(documentId);
    fs.rmSync(target, { force: true });
  }

  private reconstructFromVectors(documentId: string): ExtractedPage[] {
    if (!fs.existsSync(VECTORS_FILE)) return [];
    try {
      const vectors = JSON.parse(fs.readFileSync(VECTORS_FILE, 'utf-8')) as StoredVectorRow[];
      const pageChunks = new Map<number, StoredVectorRow[]>();
      for (const row of vectors) {
        if (row.metadata?.documentId !== documentId) continue;
        const pn = row.metadata.pageNumber;
        const list = pageChunks.get(pn) ?? [];
        list.push(row);
        pageChunks.set(pn, list);
      }

      return Array.from(pageChunks.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([pageNumber, rows]) => {
          rows.sort((a, b) => a.metadata.chunkIndex - b.metadata.chunkIndex);
          const stitched = stitchChunksLosslessly(rows.map((r) => r.text));
          const lines = stitched
            .split('\n')
            .map((t) => t.trim())
            .filter(Boolean)
            .map((text) => ({ text, fontSize: 10, pageNumber }));
          return { pageNumber, text: stitched, lines };
        });
    } catch {
      return [];
    }
  }
}
