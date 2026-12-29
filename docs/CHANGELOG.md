# Changelog

Notable changes to **knault** (Knowledge Vault).

| Date | Version / Scope | Summary |
| --- | --- | --- |
| 2026-12-29 | `v1.1.2` | Fixed all 58 tracked bugs across API, RAG, Web, Desktop, and Docker (`docs/issues/01-bug-tracker.md`); added shared atomic JSON store helper & centralized error handler; upgraded Dockerfiles to Node 24; improved CI/CD (`oxlint`, desktop syntax check, Docker buildx, dependency audit, release verify & `SHA256SUMS.txt`); added MIT `LICENSE`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, GitHub issue/PR templates, and cleaned `.env.example` |
| 2026-12-27 | `v1.1.1` | Fixed Linux AppImage build (`executableName: "knault"`, `desktopName`, `syncDesktopName`, `author`/`homepage` for `.deb`, explicit `--publish never`) |
| 2026-12-27 | `v1.1.0` | Cross-platform desktop release: macOS (`.dmg`, `.zip`) and Linux (`.AppImage`, `.deb`) packaging targets in `apps/desktop/package.json`; `1024x1024` icon upgrade; macOS Dock reopen & platform-specific window chrome fixes; `.github/workflows/release.yml`; updated README, CONTRIBUTING, AGENTS, and `docs/` |
| 2026-12-26 | Testing & CI | Set up Vitest for `apps/web` (jsdom, 35 tests) and `apps/api` (24 tests), migrated & removed legacy `tests/*.test.mjs`, added `.nvmrc` (`24`), `tsconfig.test.json` for both apps, `pnpm verify`, and hardened `.github/workflows/ci.yml` |
| 2026-12-25 | Docs & DevEx | Added `AGENTS.md`, topic-based `docs/` tables, and tightened `.gitignore` |
| 2026-12-24 | `v1.0.0` | First public release: web, Docker, and Electron desktop installer; Groq/Gemini dual provider with quota UI; `.html`/`.png` export; sticky notes; keyboard shortcuts (`Ctrl+L`, `Ctrl+R`, `Ctrl+,`, `Ctrl+U`); `CONTRIBUTING.md`; README product tour & HLD diagram |
