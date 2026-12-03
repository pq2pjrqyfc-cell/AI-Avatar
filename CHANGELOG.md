# Changelog

## 0.1.0 – 2026-12-03
First version of the rebuilt app.
- Meshy hero character `aiwoman_hero_v1` (concept → image-to-3D ultra, 4K PBR → auto-rig) with 14 animations and three web LODs.
- Engines: character (face rig, body rig, skin material), animation controller with root-motion normalisation, lip sync, voice (TTS/STT/VAD/barge-in), personality, memory, conversation brain, world actions + navigation, vision capture, agent/notifications, fashion stylist, performance.
- Screens: Home, Create, Fashion, World, Memory, Settings; PWA with update prompt.
- Netlify function `/api/chat` with Claude model router; security headers; 51 unit tests.
