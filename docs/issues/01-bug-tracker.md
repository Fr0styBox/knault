# 01 — Bug Tracker

Simple, agent-friendly list of verified bugs in **knault**. Update the status column and summary counts whenever a bug is fixed.

*Last checked: 2026-12-29*

## Summary

| Severity | Total | Fixed | Open |
| --- | --- | --- | --- |
| Critical | 1 | 1 | 0 |
| High | 17 | 17 | 0 |
| Medium | 25 | 17 | 8 |
| Low | 15 | 1 | 14 |
| **Total** | **58** | **36** | **22** |

> Status key: `OPEN` = not fixed yet · `FIXED` = fixed and verified with tests.

---

## Critical

| ID | Status | Area | Problem (Simple English) | File | Fix |
| --- | --- | --- | --- | --- | --- |
| `C-01` | `FIXED` | Docker | Both Dockerfiles copy missing `tsconfig.json` instead of `tsconfig.base.json`, and `Dockerfile.api` uses Node 20 which crashes `pdfjs-dist` 6.5.x (`Promise.withResolvers`, `URL.parse`). | `Dockerfile.api:1,6,18`, `Dockerfile.web:1,9`, `apps/desktop/bundle-api.mjs` | **Fixed (`abb4f2c`):** Copied `tsconfig.base.json` and upgraded Dockerfiles + `bundle-api.mjs` to Node 24. |

---

## High

| ID | Status | Area | Problem (Simple English) | File | Fix |
| --- | --- | --- | --- | --- | --- |
| `H-01` | `FIXED` | Security | `documentId` is used directly in a file path. `..%2F` can read `.json` files outside `data/pages/`. | `apps/api/src/modules/graph/pageStore.ts`, `apps/api/src/modules/documents/routes.ts` | **Fixed (`ab69d5f`):** Added `isValidDocumentId` + containment check + test. |
| `H-02` | `FIXED` | API | `rebuild-graph` only reads `documents[0]` (the newest file), so rebuilding deletes graph nodes for all older files in the folder. | `apps/api/src/modules/documents/routes.ts` | **Fixed (`36ce58c`):** Rebuilt across all `folder.documents` with merged fallback + test. |
| `H-03` | `FIXED` | API | If AI fails during `rebuild-graph` (429/timeout/503), it overwrites a good AI graph with a basic heading graph. | `apps/api/src/modules/documents/routes.ts` | **Fixed (`186fffa`):** Preserved existing populated graph and returned `502` on AI error + test. |
| `H-04` | `FIXED` | Security | `POST /settings/api-key` turns unknown actions into `save` and missing `apiKey` into `""`, silently wiping saved API keys. | `apps/api/src/modules/settings/routes.ts` | **Fixed (`e350f80`):** Validated `provider`, `action`, and non-empty `apiKey` + test. |
| `H-05` | `FIXED` | Security | CORS allows `origin: 'null'`, API has no auth, and server binds to all interfaces (`0.0.0.0`). | `apps/api/src/config/env.ts`, `apps/api/src/index.ts`, `apps/desktop/main.cjs`, `Dockerfile.api` | **Fixed (`d174905`):** Defaults `HOST=127.0.0.1` (`0.0.0.0` in Docker) and gates `Origin: null` behind `ALLOW_NULL_ORIGIN=true` (set in Electron). Local-first mode intentionally has no auth yet. |
| `H-06` | `FIXED` | Data | All 5 JSON stores + local vector store overwrite files directly and turn corrupt JSON into empty data silently. | `apps/api/src/lib/jsonFile.ts`, all 6 stores | **Fixed (`db78fec`, `dc8a26b`):** Shared atomic temp-file + `renameSync` writes and corrupt backups. |
| `H-07` | `FIXED` | API | `totalPages` is counted twice on incremental upload, and two simultaneous uploads can overwrite each other's graph changes. | `apps/api/src/modules/documents/routes.ts`, `apps/api/src/modules/graph/vaultStore.ts` | **Fixed (`8355c0e`):** Cloned `getGraph()`, captured `baseTotalPages`, and added per-folder async mutex + test. |
| `H-08` | `FIXED` | RAG | Multi-document graph merge/consolidation maps pages only by `pageNumber`, so later files overwrite page 1, 2, etc. from earlier files. | `apps/api/src/rag/geminiHierarchy.ts`, `apps/api/src/modules/documents/routes.ts` | **Fixed (`7e5e4bc`):** Scoped page lookup by `documentId:pageNumber` + test. |
| `H-09` | `FIXED` | RAG | Groq client caps `max_tokens` at `4096` even when callers ask for `8192` or `12288`, and ignores `finish_reason === 'length'`. | `apps/api/src/rag/groqClient.ts` | **Fixed (`75fef3a`):** Forwarded caller `maxTokens` and rejected truncated responses + tests. |
| `H-10` | `FIXED` | RAG | `extractJsonText` breaks when JSON contains inner code fences and removes `,}` / `,]` even inside normal text strings. | `apps/api/src/rag/geminiHierarchy.ts` | **Fixed (`a3b858b`):** Anchored outer fence regex and string-aware trailing-comma fallback + tests. |
| `H-11` | `FIXED` | RAG | When a heading repeats under the same parent, the fallback parser skips pushing it back on the stack, so following content goes under the wrong parent. | `apps/api/src/rag/hierarchyBuilder.ts` | **Fixed (`d6855e4`):** Reused existing sibling node on stack + test. |
| `H-12` | `FIXED` | RAG | PPTX XML regex matches self-closing `<a:p/>` and `<a:t/>` tags, pulling raw XML into slide text. | `apps/api/src/rag/extractor.ts` | **Fixed (`2f9f534`):** Rejected self-closing `<a:p/>`, `<a:t/>`, and prefix tags like `<a:tab/>` + test. |
| `H-13` | `FIXED` | Web | When a file fails to parse on upload, UI shows a misleading `VECTOR_STORE` warning instead of the real `r.error` message. | `apps/web/src/hooks/useVaultState.ts` | **Fixed (`7872b58`):** Checked `r.error` and `aiIssues` before `!r.storedInChroma`. |
| `H-14` | `FIXED` | Web | `UploadModal` resets everything the user typed whenever `folders` updates in the background. | `apps/web/src/features/documents/UploadModal.tsx` | **Fixed (`8cf7589`):** Reset only on `isOpen` `false -> true` transition + test. |
| `H-15` | `FIXED` | Web | `parseMarkdown` breaks on single-line triple-backtick code, tables without a blank line before them, and `---` lines after `|`. | `apps/web/src/features/notes/parseMarkdown.ts` | **Fixed (`6710cb1`):** Handled single-line fences, strict table separators, paragraph break + tests. |
| `H-16` | `FIXED` | Desktop | `isApiReachable()` accepts any HTTP status `< 500` (even `403`/`404`), so another app on port `5000` (e.g. macOS AirPlay) stops the embedded API from starting. | `apps/desktop/main.cjs:13-38` | **Fixed (`32eb101`):** Probes `/api/health`, requires HTTP `200` and `{ status: 'ok' }`. |
| `H-17` | `FIXED` | Web | Exported PNG nodes overlap vertically at depth ≥ 3 (`66px` vs `58px`), and `parsePdfTable` strips TitleCase cells from the last row of mixed numeric tables. | `apps/web/src/features/graph/exportGraph.ts`, `parsePdfTable.ts`, `graphLayout.ts` | **Fixed (`0c3346f`):** Reused `graphLayout` sizing and preserved aligned trailing TitleCase cell + test. |

---

## Medium

| ID | Status | Area | Problem (Simple English) | File | Fix |
| --- | --- | --- | --- | --- | --- |
| `M-01` | `FIXED` | Config | Root `../../.env` loaded before `apps/api/.env`, so local `.env` could not override root values. | `apps/api/src/config/env.ts:4-7` | **Fixed 2026-12-29:** Load local `.env` first, then root fallback. Tested in `env.test.ts`. |
| `M-02` | `FIXED` | API | Error handler returned HTTP `400` with raw `err.message` for all errors and skipped `res.headersSent`. | `apps/api/src/middleware/errorHandler.ts`, `apps/api/src/index.ts:60`, `apps/api/src/modules/documents/routes.ts:30-54` | **Fixed 2026-12-29:** Added shared `errorHandler` with `headersSent` guard, `413`/`400`/`500` mapping, and `5xx` redaction. Tested in `errorHandler.test.ts`. |
| `M-03` | `FIXED` | API | Deleting a folder never calls `createdNoteStore.deleteByFolder`, leaving orphaned generated notes behind. | `apps/api/src/index.ts:49`, `apps/api/src/modules/documents/routes.ts:84-97` | **Fixed (`acbe03f`):** Cascade folder note deletion in `DELETE /folders/:folderId`. |
| `M-04` | `FIXED` | API | Deleting a document leaves orphaned child nodes, stale `totalPages`/`maxDepth`, and silently swallows vector delete errors. | `apps/api/src/modules/graph/vaultStore.ts:151-174`, `apps/api/src/modules/documents/routes.ts:304-308` | **Fixed (`acbe03f`):** Cleaned descendants, recomputed graph stats, and logged vector delete errors. |
| `M-05` | `FIXED` | API | Plain-object lookups don't use `Object.hasOwn`, so IDs like `toString` or `constructor` crash or return fake `200`. | `stickyNoteStore.ts`, `vaultStore.ts:146` | **Fixed (`ba8f081`):** Guarded store lookups with `Object.hasOwn` + unit tests. |
| `M-06` | `FIXED` | API | Missing request body/type checks (`req.body ?? {}`, `topK`, `customPrompt` length) and multer buffers up to 375 MB before checking if folder exists. | `apps/api/src/modules/documents/routes.ts:24-49,74,490,551`, `apps/api/src/modules/notes/routes.ts:43-57` | **Fixed (`53569b5`):** Added request validation and folder existence check before multer upload + tests. |
| `M-07` | `FIXED` | API | Incremental merge failure logs a warning but still returns `201 Created` with `status: 'ready'` and no nodes in the graph. | `apps/api/src/modules/documents/routes.ts` | **Fixed (`bd21477`):** Returned `mergeError` in response and propagated to `results[].aiError`. |
| `M-08` | `FIXED` | API | `buildNodeContentResponse` slices siblings across different documents and computes bad `effectiveRange` for multi-doc nodes. | `apps/api/src/modules/graph/contentService.ts` | **Fixed (`f2efd0f`):** Scoped siblings and `effectiveRange` strictly by `documentId`. |
| `M-09` | `FIXED` | API | `PageStore.cache` grows forever with no limit, and every missing `documentId` scans `vectors.json` synchronously. | `apps/api/src/modules/graph/pageStore.ts` | **Fixed (`6afc0b9`):** Added LRU cap (32 docs) and 30s negative miss cache. |
| `M-10` | `OPEN` | API | Saving any API key clears quota state for both providers, and `rebuild-graph` never records quota errors. | `apps/api/src/modules/settings/routes.ts:191-192`, `apps/api/src/modules/documents/routes.ts:446-450` | Only reset quota for the changed provider and record errors from `rebuild-graph`. |
| `M-11` | `FIXED` | Security | `settings.json` saves plaintext API keys with default file permissions (`0644`). | `apps/api/src/modules/settings/routes.ts` | **Fixed (`dc8a26b`):** Saved via `writeJsonFileAtomic` with `dirMode: 0o700`, `fileMode: 0o600`. |
| `M-12` | `FIXED` | RAG | `chromaStore` passes `embeddingFunction: undefined` instead of `null`, so ChromaDB v3 still invokes its default embedding function. | `apps/api/src/rag/chromaStore.ts:33` | **Fixed (`aee9dee`):** Passed `embeddingFunction: null` to disable v3 default EF. |
| `M-13` | `FIXED` | RAG | `extractPdfPages` never calls `pdfDocument.destroy()` or `loadingTask.destroy()`, leaking memory on every PDF upload. | `apps/api/src/rag/extractor.ts:93-159` | **Fixed (`0b29a34`):** Destroyed pdfjs pages, document, and `loadingTask` in `finally` + tests. |
| `M-14` | `FIXED` | RAG | Non-429 error on the last Groq model stops 429 retries early; `response.json()` is unguarded across 3 AI clients. | `groqClient.ts`, `geminiHierarchy.ts`, `noteGenerator.ts` | **Fixed (`eb4e7a0`):** Tracked `sawRateLimit` per round and guarded `response.json()`. |
| `M-15` | `FIXED` | RAG | Groq note generation skips `stripOuterMarkdownFence`; Gemini checks empty after stripping and doesn't retry HTTP `502`. | `apps/api/src/modules/notes/noteGenerator.ts` | **Fixed (`06c3e2d`):** Stripped fences on both paths, checked emptiness after strip, retried `502`. |
| `M-16` | `FIXED` | RAG | `mergeNewBatchIntoExistingGraph` ignores `wrapper.sourceIds` (creates duplicate nodes); `consolidatePass1Tree` drops doc attribution on uncovered items. | `apps/api/src/rag/geminiHierarchy.ts` | **Fixed (`03b405a`):** Tracked `wrapper.sourceIds`, filtered keywords, preserved `item.documentId`. |
| `M-17` | `OPEN` | RAG | Multi-node cycles drop subtrees in `finalizeTree` or stack-overflow in `convert()`; fallback grouping breaks for `> 81` children. | `apps/api/src/rag/treeUtils.ts:41-52,116-175`, `geminiHierarchy.ts:515,836` | Detect multi-node cycles with a `visited` set and re-queue oversized parents. |
| `M-18` | `OPEN` | RAG | `decodeXmlEntities` double-decodes `&amp;` and truncates non-BMP characters; Markdown H1–H4 all flatten to level 1 in fallback parser. | `apps/api/src/rag/extractor.ts:30-39`, `apps/api/src/rag/hierarchyBuilder.ts:165` | Decode `&amp;` last with `String.fromCodePoint`; map H1–H4 to separate levels. |
| `M-19` | `OPEN` | Web | `useVaultState` calls API before login and never clears state on logout; `<KnowledgeGraphView>` has no `key={folderId}`, flashing stale data. | `apps/web/src/App.tsx:11-12,45`, `apps/web/src/hooks/useVaultState.ts:89-134` | Gate fetching on auth, reset state on logout, and add `key={vault.activeGraph.folderId}`. |
| `M-20` | `OPEN` | Web | `SettingsModal` keeps typed API key & `showKey` across reopen; rapid provider switching has a race condition and swallows errors. | `apps/web/src/components/settings/useApiKeySettings.ts:24-103` | Reset input/visibility on close, guard async switches, and show errors. |
| `M-21` | `OPEN` | Web | Async race conditions in `handleOpenGraph`, `handleDeleteDocument`, `processingFolders`, `useGraphSearch`, `useMakeNotesAction`, and `useGraphStickyNotes` (plus unhandled rejections). | `useVaultState.ts`, `useGraphSearch.ts`, `useMakeNotesAction.ts`, `useGraphStickyNotes.ts`, `StickyNoteCard.tsx`, `StickyNoteComposer.tsx` | Use request-ID refs, per-folder upload counters, and catch rejected promises. |
| `M-22` | `OPEN` | Web | Drag resize listeners aren't cleaned up on unmount or `pointercancel`, leaving cursor/selection stuck. | `useVaultState.ts:136-164`, `useGraphPanelResize.ts:26-57` | Listen for `pointercancel` and clean up on unmount. |
| `M-23` | `OPEN` | Web | `Ctrl+U`/`Ctrl+,` stack overlapping `z-50` modals (one `Escape` closes both); `parseJson` throws `SyntaxError` on HTML/empty responses; sidebar graph open breaks Back button; non-quota `aiError` is silently ignored on Make Notes. | `AppLayout.tsx:58-77`, `api.ts:34-40`, `useVaultState.ts:281-292,325-343` | Guard modal shortcuts, safe-parse JSON, set `activeSection('notes')`, show warning banner. |
| `M-24` | `FIXED` | Security | HTML export only escapes `</script>`, leaving `<script` breakout/XSS possible; orphan nodes are dropped in exported HTML. | `apps/web/src/features/graph/exportGraph.ts` | **Fixed (`4bb4c51`):** Escaped `<` as `\u003c` and promoted orphan nodes to root. |
| `M-25` | `FIXED` | Desktop / Infra | Missing single-instance lock & quit race in Electron; custom `PORT` disconnects UI from API; Nginx `50m` cap rejects uploads up to `375 MB`; greedy row anchor split in `pdfTableRows.ts`; weak client auth/upload validation. | `main.cjs`, `preload.cjs`, `api.ts`, `nginx.conf`, `pdfTableRows.ts`, `uploadValidation.ts` | **Fixed (`2046eba`):** Single-instance lock, quit/startup guards, port bridge, `380m` Nginx cap, exact-width anchor, intra-batch dedup. |

---

## Low

| ID | Status | Area | Problem (Simple English) | File |
| --- | --- | --- | --- | --- |
| `L-01` | `OPEN` | API | `DELETE /folders/:folderId` returns `200` for missing folders instead of `404`. | `apps/api/src/modules/documents/routes.ts:84-97` |
| `L-02` | `OPEN` | API | `POST .../notes` creates sticky notes for nonexistent folder/node IDs. | `apps/api/src/modules/documents/routes.ts:479-504` |
| `L-03` | `OPEN` | API | Invalid `PORT=abc` becomes `NaN`; invalid `pageNumber=abc` returns `404` instead of `400`. | `apps/api/src/config/env.ts:29`, `routes.ts:352` |
| `L-04` | `OPEN` | API | Upload returns `201 Created` even when every file in the batch fails. | `apps/api/src/modules/documents/routes.ts:177-193,287` |
| `L-05` | `OPEN` | API | `Content-Disposition` uses `note.filename` from disk without re-sanitizing. | `apps/api/src/modules/notes/routes.ts:79` |
| `L-06` | `FIXED` | API | `PageStore.deletePages` can throw `ENOENT` on concurrent deletes (`rmSync({ force: true })`). | `apps/api/src/modules/graph/pageStore.ts` |
| `L-07` | `OPEN` | Cross | `source` / `graphSource` hardcoded to `'gemini'` when Groq is active. | `packages/shared/src/index.ts`, `routes.ts`, `noteGenerator.ts`, `CreatedNotesView.tsx` |
| `L-08` | `OPEN` | Cross | `isQuotaError` regex matches bare `429` / `exceeded` and causes false positives. | `useVaultState.ts:63-69`, `pipeline.ts:42-47` |
| `L-09` | `OPEN` | Web | `URL.revokeObjectURL` runs immediately after `anchor.click()`, risking cancelled downloads. | `apps/web/src/lib/api.ts:241-250`, `exportGraph.ts:30-38` |
| `L-10` | `OPEN` | Web | 4 API helpers don't wrap `folderId`/`documentId` in `encodeURIComponent`. | `apps/web/src/lib/api.ts:77,86,97,105` |
| `L-11` | `OPEN` | Web | `CreatedNotesView`: `showRaw` leaks across notes and cards aren't keyboard-accessible. | `apps/web/src/features/notes/CreatedNotesView.tsx:21,136` |
| `L-12` | `OPEN` | Web | Minor UI issues: dropzone flicker over children, bold-with-`*` regex, literal backticks in `ApiKeyTab`, hardcoded `"PDF"` copy, `Next →` enabled before load. | `UploadDropzone.tsx`, `MarkdownBlock.tsx`, `ApiKeyTab.tsx:66`, `UploadModal.tsx`, `GraphPagesTab.tsx:60` |
| `L-13` | `OPEN` | Graph | `BULLET_LINE_RE` matches `*emphasis*`; `PNG_LEVEL_COLORS` mismatches edge colors at depth ≥ 4; `wrapText` drops words without `…`. | `pdfBlockHelpers.ts:11`, `exportGraph.ts:5-12,40-69` |
| `L-14` | `OPEN` | RAG | Negative `chunkOverlap` when `chunkSize < 50`; `parseRetryDelayMs` misses `2m15s`; custom Groq model rotates off index 0; single oversized page isn't split; `chromaStore` upserts unbatched. | `chunker.ts:32`, `groqClient.ts:35,46-56`, `geminiHierarchy.ts:48-75`, `chromaStore.ts:37-55` |
| `L-15` | `OPEN` | Tooling | `dev:desktop` misses `@knowledge-vault/shared` build step on a fresh checkout; `bundle-api.mjs` targets `node20`. | `package.json:9`, `apps/desktop/bundle-api.mjs:20` |
