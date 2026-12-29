import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedSampleFolder } from '../helpers/seedVault.js';
import { buildTestApp, withTestServer } from '../helpers/testServer.js';
import { useTempWorkspace, type TempWorkspace } from '../helpers/tempWorkspace.js';

describe('documents routes', () => {
  let ws: TempWorkspace;

  beforeEach(() => {
    vi.resetModules();
    ws = useTempWorkspace('knault-docs-route-');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    ws.restore();
  });

  it('cleans up created notes, sticky notes, pages, and logs vector errors on folder delete', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { createVaultRouter } = await import('../../modules/documents/routes.js');
    const { VaultStore } = await import('../../modules/graph/vaultStore.js');
    const { PageStore } = await import('../../modules/graph/pageStore.js');
    const { StickyNoteStore } = await import('../../modules/graph/stickyNoteStore.js');
    const { CreatedNoteStore } = await import('../../modules/notes/noteStore.js');
    const { RagSystem } = await import('../../rag/pipeline.js');

    const vaultStore = new VaultStore();
    const pageStore = new PageStore();
    const stickyNoteStore = new StickyNoteStore();
    const createdNoteStore = new CreatedNoteStore();
    const ragSystem = new RagSystem({ mode: 'local', geminiApiKey: '', groqApiKey: '' });

    const { folder, doc } = seedSampleFolder(vaultStore, pageStore);
    stickyNoteStore.create({
      folderId: folder.id,
      nodeId: 'node-scheduling',
      content: 'Sticky note',
    });
    createdNoteStore.upsert({
      id: 'note-1',
      folderId: folder.id,
      folderName: folder.name,
      nodeId: 'node-scheduling',
      nodeLabel: 'Process Scheduling',
      title: 'Process Scheduling',
      filename: 'process-scheduling.md',
      markdown: '# Process Scheduling',
      style: 'direct',
      source: 'document-structured',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    vi.spyOn(ragSystem.vectorStore, 'deleteByDocument').mockRejectedValueOnce(
      new Error('vector offline'),
    );

    const app = buildTestApp(
      createVaultRouter(vaultStore, ragSystem, pageStore, stickyNoteStore, createdNoteStore),
    );

    await withTestServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/folders/${folder.id}`, {
        method: 'DELETE',
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ deleted: true, removedDocuments: 1 });
    });

    expect(vaultStore.getFolder(folder.id)).toBeUndefined();
    expect(pageStore.getPages(doc.id)).toEqual([]);
    expect(stickyNoteStore.listByFolder(folder.id)).toEqual([]);
    expect(createdNoteStore.listAll()).toEqual([]);
    expect(warnSpy).toHaveBeenCalledWith(
      '[Delete Folder] Vector store cleanup failed:',
      'vector offline',
    );

    warnSpy.mockRestore();
  });

  it('validates inputs and rejects missing folder uploads before buffering', async () => {
    const { createVaultRouter } = await import('../../modules/documents/routes.js');
    const { VaultStore } = await import('../../modules/graph/vaultStore.js');
    const { PageStore } = await import('../../modules/graph/pageStore.js');
    const { StickyNoteStore } = await import('../../modules/graph/stickyNoteStore.js');
    const { CreatedNoteStore } = await import('../../modules/notes/noteStore.js');
    const { RagSystem } = await import('../../rag/pipeline.js');

    const vaultStore = new VaultStore();
    const pageStore = new PageStore();
    const stickyNoteStore = new StickyNoteStore();
    const createdNoteStore = new CreatedNoteStore();
    const ragSystem = new RagSystem({ mode: 'local', geminiApiKey: '', groqApiKey: '' });

    const app = buildTestApp(
      createVaultRouter(vaultStore, ragSystem, pageStore, stickyNoteStore, createdNoteStore),
    );

    await withTestServer(app, async (baseUrl) => {
      // Missing / non-string body on POST /folders should return 400, not 500
      const emptyFolderRes = await fetch(`${baseUrl}/api/folders`, {
        method: 'POST',
      });
      expect(emptyFolderRes.status).toBe(400);

      const nonStringFolderRes = await fetch(`${baseUrl}/api/folders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 12345 }),
      });
      expect(nonStringFolderRes.status).toBe(400);

      // Missing folder on upload should short-circuit with 404 even with unsupported file type
      const form = new FormData();
      form.append('files', new Blob(['x']), 'unsupported.exe');
      const uploadMissingFolderRes = await fetch(
        `${baseUrl}/api/folders/nonexistent-folder/documents`,
        {
          method: 'POST',
          body: form,
        },
      );
      expect(uploadMissingFolderRes.status).toBe(404);

      // POST /rag/search validation: missing body, non-string query, out-of-bounds topK
      const emptySearchRes = await fetch(`${baseUrl}/api/rag/search`, {
        method: 'POST',
      });
      expect(emptySearchRes.status).toBe(400);

      const badQueryRes = await fetch(`${baseUrl}/api/rag/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: { bad: true } }),
      });
      expect(badQueryRes.status).toBe(400);

      const badTopKRes = await fetch(`${baseUrl}/api/rag/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'deadlock', topK: 999 }),
      });
      expect(badTopKRes.status).toBe(400);
    });
  });

  it('rejects path traversal documentIds in PageStore and page browse route', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { createVaultRouter } = await import('../../modules/documents/routes.js');
    const { VaultStore } = await import('../../modules/graph/vaultStore.js');
    const { PageStore } = await import('../../modules/graph/pageStore.js');
    const { StickyNoteStore } = await import('../../modules/graph/stickyNoteStore.js');
    const { CreatedNoteStore } = await import('../../modules/notes/noteStore.js');
    const { RagSystem } = await import('../../rag/pipeline.js');

    const dataDir = path.join(ws.dir, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(
      path.join(dataDir, 'secret.json'),
      JSON.stringify([{ pageNumber: 1, text: 'TOP SECRET', lines: [] }]),
      'utf-8',
    );

    const pageStore = new PageStore();
    expect(pageStore.getPages('../secret')).toEqual([]);
    expect(() => pageStore.savePages('../secret', [])).toThrow(/invalid document id/i);

    const app = buildTestApp(
      createVaultRouter(
        new VaultStore(),
        new RagSystem({ mode: 'local', geminiApiKey: '', groqApiKey: '' }),
        pageStore,
        new StickyNoteStore(),
        new CreatedNoteStore(),
      ),
    );

    await withTestServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/documents/..%2Fsecret/pages/1`);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'Invalid document ID.' });
    });
  });

  it('rebuilds graph across all documents in a folder without wiping older documents', async () => {
    const { createVaultRouter } = await import('../../modules/documents/routes.js');
    const { VaultStore } = await import('../../modules/graph/vaultStore.js');
    const { PageStore } = await import('../../modules/graph/pageStore.js');
    const { StickyNoteStore } = await import('../../modules/graph/stickyNoteStore.js');
    const { CreatedNoteStore } = await import('../../modules/notes/noteStore.js');
    const { RagSystem } = await import('../../rag/pipeline.js');

    const vaultStore = new VaultStore();
    const pageStore = new PageStore();
    const folder = vaultStore.createFolder({ name: 'Multi Doc' });

    const doc1 = {
      id: 'doc-one',
      folderId: folder.id,
      name: 'one.md',
      size: 100,
      pageCount: 1,
      chunkCount: 1,
      status: 'ready' as const,
      uploadedAt: '2026-01-01T00:00:00.000Z',
    };
    const doc2 = {
      id: 'doc-two',
      folderId: folder.id,
      name: 'two.md',
      size: 100,
      pageCount: 1,
      chunkCount: 1,
      status: 'ready' as const,
      uploadedAt: '2026-01-02T00:00:00.000Z',
    };
    pageStore.savePages(doc1.id, [
      {
        pageNumber: 1,
        text: 'Alpha Foundations',
        lines: [{ text: 'Alpha Foundations', fontSize: 18, pageNumber: 1 }],
      },
    ]);
    pageStore.savePages(doc2.id, [
      {
        pageNumber: 1,
        text: 'Beta Advanced',
        lines: [{ text: 'Beta Advanced', fontSize: 18, pageNumber: 1 }],
      },
    ]);
    vaultStore.addDocumentAndGraph(folder.id, doc1, [], []);
    vaultStore.addDocumentAndGraph(folder.id, doc2, [], []);

    const app = buildTestApp(
      createVaultRouter(
        vaultStore,
        new RagSystem({ mode: 'local', geminiApiKey: '', groqApiKey: '' }),
        pageStore,
        new StickyNoteStore(),
        new CreatedNoteStore(),
      ),
    );

    await withTestServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/folders/${folder.id}/rebuild-graph`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'full' }),
      });
      expect(res.status).toBe(200);
      const data = (await res.json()) as {
        graph: { totalPages: number; nodes: Array<{ label: string; documentId?: string }> };
      };
      expect(data.graph.totalPages).toBe(2);
      const labels = data.graph.nodes.map((n) => n.label);
      expect(labels).toContain('Alpha Foundations');
      expect(labels).toContain('Beta Advanced');
    });
  });

  it('preserves existing graph and returns 502 when AI rebuild fails', async () => {
    const realFetch = globalThis.fetch;
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (url.startsWith('http://127.0.0.1')) {
          return realFetch(input, init);
        }
        return new Response('invalid api key', { status: 401 });
      });

    const { createVaultRouter } = await import('../../modules/documents/routes.js');
    const { VaultStore } = await import('../../modules/graph/vaultStore.js');
    const { PageStore } = await import('../../modules/graph/pageStore.js');
    const { StickyNoteStore } = await import('../../modules/graph/stickyNoteStore.js');
    const { CreatedNoteStore } = await import('../../modules/notes/noteStore.js');
    const { RagSystem } = await import('../../rag/pipeline.js');

    const vaultStore = new VaultStore();
    const pageStore = new PageStore();
    const { folder } = seedSampleFolder(vaultStore, pageStore);
    const originalNodeIds = vaultStore.getGraph(folder.id)!.nodes.map((n) => n.id);

    const ragSystem = new RagSystem({
      mode: 'local',
      geminiApiKey: 'AIzaTestKey123456',
      groqApiKey: '',
      aiProvider: 'gemini',
    });

    const app = buildTestApp(
      createVaultRouter(
        vaultStore,
        ragSystem,
        pageStore,
        new StickyNoteStore(),
        new CreatedNoteStore(),
      ),
    );

    try {
      await withTestServer(app, async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/folders/${folder.id}/rebuild-graph`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'full' }),
        });
        expect(res.status).toBe(502);
        const body = (await res.json()) as { aiError?: string; graph?: { nodes: Array<{ id: string }> } };
        expect(body.aiError).toBeTruthy();
        expect(body.graph?.nodes.map((n) => n.id)).toEqual(originalNodeIds);
      });

      expect(vaultStore.getGraph(folder.id)?.nodes.map((n) => n.id)).toEqual(
        originalNodeIds,
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('does not double-count totalPages on incremental upload and clones getGraph()', async () => {
    const { createVaultRouter } = await import('../../modules/documents/routes.js');
    const { VaultStore } = await import('../../modules/graph/vaultStore.js');
    const { PageStore } = await import('../../modules/graph/pageStore.js');
    const { StickyNoteStore } = await import('../../modules/graph/stickyNoteStore.js');
    const { CreatedNoteStore } = await import('../../modules/notes/noteStore.js');
    const { RagSystem } = await import('../../rag/pipeline.js');

    const vaultStore = new VaultStore();
    const pageStore = new PageStore();
    const { folder } = seedSampleFolder(vaultStore, pageStore);

    // Mutating the object returned by getGraph() must not alter internal store state
    const snapshot = vaultStore.getGraph(folder.id)!;
    const originalTotalPages = snapshot.totalPages ?? 0;
    snapshot.totalPages = 9999;
    expect(vaultStore.getGraph(folder.id)?.totalPages).toBe(originalTotalPages);

    const app = buildTestApp(
      createVaultRouter(
        vaultStore,
        new RagSystem({ mode: 'local', geminiApiKey: '', groqApiKey: '' }),
        pageStore,
        new StickyNoteStore(),
        new CreatedNoteStore(),
      ),
    );

    await withTestServer(app, async (baseUrl) => {
      const form = new FormData();
      form.append(
        'files',
        new Blob(['# Second Topic\nAdded content for incremental upload.'], {
          type: 'text/markdown',
        }),
        'second.md',
      );
      const res = await fetch(`${baseUrl}/api/folders/${folder.id}/documents`, {
        method: 'POST',
        body: form,
      });
      expect(res.status).toBe(201);
    });

    // Should be originalTotalPages + 1 (not +2 from double-counting)
    expect(vaultStore.getGraph(folder.id)?.totalPages).toBe(originalTotalPages + 1);
  });
});
