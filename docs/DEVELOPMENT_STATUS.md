# Development status

Status vocabulary: **Tested** (implemented and covered by automated tests and/or verified in the browser) · **Implemented** (works, no automated test yet) · **Partially implemented** · **Blocked** (needs credentials, money or an external decision) · **Not implemented**. Nothing simulated is listed as implemented.

Last updated: 2026-12-03 (v0.3.0). Full end-to-end function test: `scripts/e2e-full.mjs` (see TEST_REPORT).

| # | Engine / feature | Status | Notes |
|---|---|---|---|
| 1 | Character engine – Meshy hero model, LODs, skinned rendering | Tested | Verified visually (front/side/back, close-up) in Chromium. `aiwoman_hero_v1`, 3 LODs. |
| 2 | Meshy pipeline (concept → 3D → rig → animations → web export) | Tested | Ran end to end for the hero. Furniture/hair/garments not generated (credit approval). |
| 3 | Customization – identity, age ≥18, heritage, skin, undertone, freckles | Tested | Skin re-tone is mask-based on the existing texture (approximate for large changes). |
| 3a | Eye colour | Tested | Rendered by re-colouring the painted iris in the shader (eye zones from the face rig). No separate eyeballs, so no eye rotation. |
| 3b | 100 face profiles + fine tuning on the real head mesh | Tested | Unit test asserts all profiles differ; deformation verified visually. |
| 3c | 100 hairstyles | Partially implemented | Full design library + Meshy prompts. **3 hairstyles are visible on the model** via Looks (low bun, long wavy, chestnut bob); the other 97 are designs only. **Hair colour is rendered** (shader recolour of the hair texture, verified on all 3 looks; small dark patches can remain where strands cross the eyes). |
| 3g | Looks (hair + outfit as complete Meshy models of the same character) | Tested | 3 looks, same face/skeleton, all animations shared; switch in Create → Hair or Fashion. |
| 3d | Body sliders (14) with locks | Tested | Bone-based shaping on the real skeleton; animation keeps working. |
| 3e | AI character generation from text/voice | Tested | Offline parser in English and Danish (tested) + cloud "character-design" route (needs API key). |
| 3f | Multiple characters, + New Character, approve-before-save, history & restore | Implemented | Verified in browser. |
| 4 | Animation engine – idle variants, walk, sit/stand, gestures, look-at, root-motion normalisation | Tested | Sit sequence verified in browser; finger/IK foot locking not available (see Known issues). |
| 5 | Facial expressions (10 emotion tags) | Implemented | Procedural morphs on the head mesh. |
| 6 | Lip sync (visemes from text, boundary-anchored) | Tested | Surface morphs only (no mouth cavity). |
| 7 | Voice – TTS, STT, VAD, barge-in, echo guard, voice editor + preview | Implemented | Browser voices. Cloud premium voice: Not implemented (needs provider + key). |
| 8 | Conversation engine / AI brain | Implemented | Danish and English: commands (sit, stand, go to, come, look, wave, stop), memory questions and offline replies work in Danish; the AI is told to answer in the user's language. |
| 8a | Conversation AI in production | Blocked | Streaming via `/api/chat`; **Blocked in production** until `ANTHROPIC_API_KEY` is set on the server. Honest fallback replies. |
| 9 | Personality engine (20 traits, presets, evolution ±15, reset) | Tested | Affects prompt, expression bias and prosody. |
| 10 | Memory engine (working/episodic/personal/relationship, approval, search, sources, export) | Tested | Local IndexedDB. Cloud sync: Not implemented. Relationship-level extraction is manual for now. |
| 11 | Autonomous agent (bounded proactive check-ins by autonomy level) | Implemented | Uses only approved memories. |
| 12 | AI model router | Tested | Claude implemented; other providers pluggable but not implemented. |
| 13 | Fashion Studio (designer, wardrobe, outfits, collections field, stylist) | Partially implemented | 3 complete outfits wearable via Looks. Separate per-garment 3D generation: Not implemented (needs a clothes-free base body and garment fitting; more credits). |
| 14 | Virtual environment (living room, navmesh, collision, camera modes) | Tested | Sofa, coffee table, armchair, floor lamp and bookshelf are Meshy models; the plant is still a procedural placeholder. |
| 15 | Interior system / shop / placement editor / more rooms | Not implemented | Architecture prepared (room/object metadata). |
| 16 | Vision (explicit camera capture, indicator, frame sent once) | Implemented | Needs API key for answers. |
| 17 | Interaction engine (tap objects, floor tap, chat-driven actions with real results) | Tested | |
| 18 | Notification engine | Partially implemented | Local notifications while backgrounded; no push server. |
| 19 | Accounts | Not implemented | Single local profile; no login. |
| 20 | Security & privacy | Implemented | Server-side key, validation, rate limit, CSP/headers, explicit mic/camera, export/delete. |
| 21 | Asset management (registry, LODs, caching) | Implemented | |
| 22 | Cloud sync | Not implemented | Needs a backend + accounts decision. |
| 23 | Performance (Low/Medium/High/Ultra/Auto, FPS adapt, stats) | Implemented | Real-device FPS not measured yet (no iPhone in CI). |
| 24 | Testing | Tested | 67 unit tests + a 77-check end-to-end browser test of every screen (see TEST_REPORT). |
| 25 | Mobile / PWA (manifest, icons, SW with update prompt, iOS meta, safe areas) | Implemented | Native iOS (Capacitor/TestFlight) Blocked: needs Apple Developer account. |
| – | Daily life simulation | Implemented | Off by default; only idle animations, never fake events. |
| – | Deployment to the existing Netlify site | Partially implemented | Deployed 2026-12-03 to mellifluous-fenglisu-399dcf from the owner's PC. Site is behind Netlify team login and has no `ANTHROPIC_API_KEY` yet. |
