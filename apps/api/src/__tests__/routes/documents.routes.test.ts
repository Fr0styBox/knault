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
});
