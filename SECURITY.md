# Security Policy

## Supported Versions

Security fixes are applied to the latest commit on `main` and the latest tagged desktop release.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report privately via **GitHub Security Advisories** (`Security` tab → `Report a vulnerability`) or contact the maintainer through GitHub with:
- A clear description of the issue and affected component (`api`, `web`, `desktop`, or `docker`)
- Steps to reproduce or a minimal proof of concept
- Potential impact

We will acknowledge reports as quickly as possible and work with you on a fix before public disclosure.

## Local-First Security Notes

- The API binds to `127.0.0.1` by default (`HOST=0.0.0.0` only inside Docker).
- Never commit `.env` files, `data/`, or API keys. User keys entered in **Settings → API Key** are stored locally in `data/settings.json` with restrictive permissions (`0600` on Unix).
- Public multi-user deployments should place the API behind authentication and HTTPS, since local-first mode intentionally runs without server-side auth.
