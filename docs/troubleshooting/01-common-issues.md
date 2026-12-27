# 01 — Common Issues & Fixes

*Last checked: 2026-12-27*

| Issue | Cause | Fix |
| --- | --- | --- |
| Desktop `Failed to fetch` after install | `pnpm deploy` junctions pointed to dev path | Bundle single-file API via `node apps/desktop/bundle-api.mjs` before `electron-builder` |
| Groq `413 Request too large` / `429` | Free tier 8K TPM limit exceeded | Keep small batch size (`15,000` chars) and rely on the 3-model rotation pool in `groqClient.ts` |
| Gemini `503 UNAVAILABLE` / timeout | High model demand or large batch | Default to `gemini-3.5-flash-lite`; app falls back cleanly to heading parser |
| `Tag name unavailable` on GitHub Release | Tag was previously used on an immutable release | Bump to a new tag (e.g., `v1.0.1`) |
| `git push` rejected (>100 MB blob) | Release `.exe` committed into old branch history | Keep `apps/desktop/release/` in `.gitignore` and push clean `main` history |
| Electron top-left click didn't open sidebar | `app-drag` region overlapped the collapsed logo button | Keep `app-drag` strictly on the empty middle spacer in `Navbar.tsx` |
| macOS says app is "damaged" or untrusted | Unsigned `.dmg` blocked by Gatekeeper | Right-click → **Open**, or run `xattr -cr /Applications/knault.app` (Apple signing/notarization required for public trust) |
| macOS Dock reopen shows offline/blank API | API killed in `window-all-closed` while app stayed alive | Stop API in `before-quit` and call `startEmbeddedApiIfNeeded()` in `activate` (`apps/desktop/main.cjs`) |
| Linux `.AppImage` won't launch | Missing execute bit or FUSE library | Run `chmod +x knault-*.AppImage`; on Ubuntu/Debian install `libfuse2` (or `libfuse2t64`) |
| Cannot build `.dmg` from Windows | macOS packaging requires macOS runner | Trigger `.github/workflows/release.yml` via **Run workflow** or push a `v*` tag |
