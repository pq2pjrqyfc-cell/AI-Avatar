# Test report

Date: 2026-12-03 · Version 0.1.0

## Automated unit tests (vitest + jsdom + fake-indexeddb)
`npm test` → **5 files, 51 tests, all passing.**

| File | Covers |
|---|---|
| `tests/customization.test.ts` | 100 distinct face profiles (min pairwise distance), fine tuning, 100 unique hairstyles with prompts, 12 skin tones / heritage / eye colours × 3, age clamp ≥18 (incl. description "16 years old" → 18 with note), describe-to-config mapping, body locks vs. muscle/fat, height slider |
| `tests/conversation.test.ts` | Intent detection ("Could you sit on the sofa?" → sit sofa, stand/come/goto/look/wave/stop, chat, memory commands), system prompt AI disclosure + adulthood + no invented memories + real action result, 20 traits & presets, trait instructions, evolution bounded ±15, echo detection, sentence splitting, viseme timeline, emotion tag |
| `tests/world.test.ts` | Navigation around the coffee table without collisions, all seats reachable, object synonyms, colour harmony, garment prompt, stylist gaps, autonomy limits and approved-only follow-ups, quality profiles and auto downgrade |
| `tests/memory.test.ts` | Pending personal facts never recalled until approved, dedup, per-character isolation, delete, episodic memory with source on conversation end, export, fact extraction, search ranking, duplicate detection |
| `tests/server.test.ts` | Model routing per task, key required, payload validation, rate limit |

## Typecheck and build
`npx tsc -b` clean · `npm run build` succeeds (PWA service worker generated).

## Browser smoke test (Playwright, Chromium with SwiftShader, 390×844 phone viewport)
Flow: open app → Create shows the Meshy character → type a description → Apply (offline) → Approve & create → Home living room loads → type "Could you sit on the sofa?" → character walks around the table and sits → reply "Done – walked to the sofa and sat down." → Fashion, World, Memory (episodic memory of the conversation present), Settings render.
Result: **pass**, no page errors (only expected 404 for `/api/chat` under the plain Vite dev server).

Earlier visual QA (FaceLab): front/side/back, close-up, 100 face profiles contact sheet, morph targets (jaw, smile, blink, brows), sit/stand sequence frames.

## Not yet tested
- Real iPhone Safari (FPS, speech recognition, voices, add-to-home-screen) – needs a device.
- `/api/chat` against the live Claude API – needs `ANTHROPIC_API_KEY`.
- Long-session memory growth and performance.
