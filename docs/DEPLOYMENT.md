# Deployment

## Netlify (recommended)
The repo contains `netlify.toml` (build `npm run build`, publish `dist`, functions in `netlify/functions`, security and cache headers, SPA fallback).

1. In Netlify, open the existing site (`mellifluous-fenglisu-399dcf`) or create a new one → **Site configuration → Build & deploy → Link repository** → choose `pq2pjrqyfc-cell/AI-Avatar`, branch `main`.
2. **Site configuration → Environment variables** → add `ANTHROPIC_API_KEY` (scope: Functions). Do not prefix with `VITE_`.
3. Deploy. Check `https://<site>/api/chat` (GET) returns `{"available":true}`.

**Status:** not deployed from this environment – there is no access to the owner's Netlify account. The old site is unchanged.

## Updates and caching
- Service worker uses prompt-to-update; users see "A new version is available".
- `sw.js`, `index.html`, `manifest.webmanifest` are `no-cache`; hashed assets are immutable; models cache for 7 days and are versioned by folder (`aiwoman_hero_v1`).

## iPhone
- Today: open the site in Safari → Share → **Add to Home Screen** (full-screen PWA, notifications on iOS 16.4+).
- Native app later: wrap `dist/` with Capacitor and build in the cloud (Codemagic or GitHub Actions macOS runners) – no Mac needed, but an **Apple Developer account** (paid) is required for signing and TestFlight.

## Local
`npm run dev` (UI only) or `npx netlify dev` (UI + functions, reads `.env`).
