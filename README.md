# AI Woman

An interactive, photorealistic **AI digital human** – companion, assistant and conversation partner – that lives in a 3D home, walks, sits, gestures, talks with lip sync and remembers you. Every character is clearly an **AI** (never presented as a real person) and is always an **adult (18+)**.

iPhone-first Progressive Web App (works in Safari, add to Home Screen), also runs on Windows/desktop browsers. Built with React, Three.js and a server-side AI model router.

![Hero character](public/models/aiwoman_hero_v1/preview.png)

## What works today

- **Meshy-generated hero character** (photoreal, 4K PBR, auto-rigged) with 14 Meshy animations: idle, walk, run, sit down/stand up/sit idle, talk gestures, wave, turn, stretch, look around, confused.
- **Home**: live 3D living room, text + voice chat, sentence-by-sentence speech with viseme lip sync, barge-in, emotion-tagged facial expressions, look-at, camera modes (full body / close-up / free).
- **Real actions**: "Could you sit on the sofa?" → intent detection → path finding around furniture → walk → sit animation → reply based on the *actual* result. Tap furniture for Sit down / Move closer / Look at / Stand up. Tap the floor to walk there.
- **Create**: multiple characters, "+ New Character", description (typed or spoken) → configuration (offline parser + optional AI design), name/age (18+), heritage inspiration, 12 skin tones + custom + undertones + freckles, 12 eye colours × 3 shades, 100 face profiles + 18 fine-tuning sliders on the real head mesh, 100 hairstyles (designs), 14 body sliders with locks on the real skeleton, 20 personality traits + presets + reviewable evolution, voice editor with preview, version history with restore. Nothing is saved until approved.
- **Memory**: working / episodic / personal / relationship memory, personal facts need approval, search, sources, edit, delete, export (JSON).
- **Fashion Studio**: garment designer, wardrobe, outfits, rule-based stylist (3D garment generation awaits credit approval).
- **World**: room plan with the real navigation grid, object actions.
- **Settings**: Auto/Low/Medium/High/Ultra quality with FPS-based auto downgrade, privacy toggles, autonomy, daily life (off by default), export/delete.
- **AI brain** on Netlify Functions with Claude (key server-side only), honest fallbacks when no key is configured.

See [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md) for the honest per-feature status and [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) for limitations.

## Run locally

```bash
npm install
npm run dev          # http://localhost:5173 (UI + 3D; /api needs Netlify dev)
npx netlify dev      # UI + /api/chat with ANTHROPIC_API_KEY from .env
npm test             # unit tests (vitest)
npm run build        # typecheck + production build to dist/
```

## Documentation

| | |
|---|---|
| [MASTER_SPECIFICATION](docs/MASTER_SPECIFICATION.md) | Product requirements |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | Engines, data flow, file map |
| [DEVELOPMENT_STATUS](docs/DEVELOPMENT_STATUS.md) | What is implemented, tested, partial, blocked |
| [DECISION_LOG](docs/DECISION_LOG.md) | Technical decisions and why |
| [MESHY_PIPELINE](docs/MESHY_PIPELINE.md) | How 3D assets are produced |
| [ASSET_REGISTRY](docs/ASSET_REGISTRY.md) | Every 3D asset with metadata |
| [SECURITY](docs/SECURITY.md) | Threat model, privacy, GDPR |
| [TEST_REPORT](docs/TEST_REPORT.md) | Test results |
| [DEPLOYMENT](docs/DEPLOYMENT.md) | Netlify, environment, iOS path |
| [KNOWN_ISSUES](docs/KNOWN_ISSUES.md) | Limitations and blockers |
| [CHANGELOG](CHANGELOG.md) | Versions |
