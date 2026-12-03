# Changelog

## 0.2.0 – 2026-12-03
- Meshy furniture in the living room: sofa, coffee table, armchair, floor lamp, bookshelf (fitted to footprints, sit still lands exactly on the sofa).
- Looks: two new complete Meshy models of the same character (long wavy hair + knit/jeans, bob + navy dress) on the shared skeleton; pick in Create → Hair or Fashion → Wear a look.
- Per-model skin reference colour and a hue gate in the skin mask so light fabrics are not re-toned.
- Scripts: optimize-prop, optimize-character, measure-skin. 53 tests.
- Deployed to the Netlify site (behind team login until visitor access is opened).

## 0.1.0 – 2026-12-03
First version of the rebuilt app.
- Meshy hero character `aiwoman_hero_v1` (concept → image-to-3D ultra, 4K PBR → auto-rig) with 14 animations and three web LODs.
- Engines: character (face rig, body rig, skin material), animation controller with root-motion normalisation, lip sync, voice (TTS/STT/VAD/barge-in), personality, memory, conversation brain, world actions + navigation, vision capture, agent/notifications, fashion stylist, performance.
- Screens: Home, Create, Fashion, World, Memory, Settings; PWA with update prompt.
- Netlify function `/api/chat` with Claude model router; security headers; 51 unit tests.
