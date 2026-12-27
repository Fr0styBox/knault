# 01 — Getting Started

*Last checked: 2026-12-27*

## Prerequisites

| Requirement | Version / Note |
| --- | --- |
| Node.js | `24` (pinned in `.nvmrc`; matches CI and `jsdom@31`) |
| pnpm | `12.30.1` (`corepack enable`) |
| AI API Key (optional) | Free Groq (`gsk_...`) or Google Gemini key; offline fallback works without one |

## Run & Build Modes

| Mode | Command | URL / Output |
| --- | --- | --- |
| Install deps | `pnpm install` | Installs all workspace packages |
| Web dev (API) | `pnpm dev:api` | `http://localhost:5000` |
| Web dev (UI) | `pnpm dev:web` | `http://localhost:5173` |
| Docker | `docker compose up --build` | Web: `http://localhost:8080`, API: `http://localhost:5000` |
| Electron dev | `pnpm dev:desktop` | Builds web + API, then launches Electron |
| Full verify | `pnpm verify` | Builds `shared`/`api`/`web`, runs `typecheck`, `typecheck:test`, and `pnpm test` |
| Windows installer | `pnpm build:desktop` | `apps/desktop/release/knault Setup <version>.exe` |
| macOS installer | `pnpm build:desktop:mac` | `apps/desktop/release/knault-<version>-mac-<arch>.dmg` & `.zip` |
| Linux installer | `pnpm build:desktop:linux` | `apps/desktop/release/knault-<version>-linux-<arch>.AppImage` & `.deb` |

## Cross-Platform Release Builds

Building macOS `.dmg` from Windows is not supported locally. Use `.github/workflows/release.yml` (push a `v*` tag or trigger **Run workflow** in GitHub Actions) to build Windows, macOS, and Linux installers on native runners and publish them to GitHub Releases.

### First-Launch Notes

| Platform | Note |
| --- | --- |
| macOS (unsigned) | If Gatekeeper blocks first open: right-click → **Open**, or run `xattr -cr /Applications/knault.app` |
| Linux AppImage | Make executable first: `chmod +x knault-*.AppImage` (some distros also need `libfuse2` / `libfuse2t64`) |
| Linux `.deb` | Install with `sudo dpkg -i knault-*.deb` (or `sudo apt install ./knault-*.deb`) |

> Never commit `.env` or `apps/api/.env`. See [../config/01-env-variables.md](../config/01-env-variables.md).
