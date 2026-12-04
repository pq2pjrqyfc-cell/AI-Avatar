# Changelog

## 0.3.0 – 2026-12-03
Fixes from a full end-to-end test of every screen (`scripts/e2e-full.mjs`).
- Danish: commands ("Kan du sætte dig i sofaen?", "Rejs dig op", "Gå hen til vinduet", "Kom herhen", "Vink"), "Hvad husker du om mig?", personal facts ("Jeg hedder …", "Jeg bor i …"), Danish descriptions in Create, Danish offline replies, Danish voice preview; Danish devices start with a Danish voice and speech recognition.
- Hair colour and eye colour are now visible on the 3D model (shader recolour); "Model's own" hair colour option.
- A model rebuild (Auto quality step, look change) no longer sends her back to the start or cancels a walk/sit – fixes actions started from the World screen.
- Full-body camera on phones fits her whole body above the chat.
- The camera stays inside the room when she faces a wall or window; taps on the empty chat area now reach the floor.
- Full end-to-end test script (`npm run e2e`), 67 unit tests.
- "My name is Mads and I love coffee" no longer saves the whole sentence as the name.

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
