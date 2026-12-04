# Test report

Date: 2026-12-03 · Version 0.3.0

## Full end-to-end function test (`npm run e2e`, `scripts/e2e-full.mjs`)
Playwright, Chromium with SwiftShader, 390×844 phone viewport, fake camera. `/api/chat` is mocked (the real server needs `ANTHROPIC_API_KEY`), both "AI connected" and "no key" (503) are tested. 77 checks across every screen:

| Area | Checks | Result |
|---|---|---|
| Create | describe offline (EN + DA), Design with AI, all 9 sections and their controls, voice preview, look picker, approve | pass |
| Home | 3D load, AI status, 3 camera modes, streamed reply, 8 English + 5 Danish commands (sit sofa/armchair, stand, go to window, come, wave, look), floor tap, object tap menu → sit, personal facts EN/DA, mic, camera gating, camera capture → photo sent with next message, memory questions EN/DA | pass |
| Settings | quality, AI status, 5 toggles, autonomy, export, notifications | pass |
| Memory | pending fact, approve, add, edit, search, filters, conversation history, delete | pass |
| Fashion | wear a look, design garment, outfit + set current, stylist, new look rendered | pass |
| Fashion | **Generate 3D garment** / **outfit visible on the 3D character** | **fail – needs Meshy credits and a garment route (owner decision)** |
| World | room plan, object action runs on Home | pass |
| No API key | clear message, actions still work | pass |
| Characters / persistence / PWA / stability | second character + switch, history, reload, service worker, no page errors | pass |

First run: 56/77. Bugs found and fixed: Danish commands, memory questions, facts and descriptions not understood; name fact swallowed the rest of the sentence; a model rebuild (Auto quality step or look change) teleported her to the start and cancelled actions started from World; full-body camera cut off her feet on phones and could sit outside the room behind a wall; the empty chat area blocked taps on the floor; hair and eye colour were not visible. Final: 75/77, the 2 remaining are the Fashion garment items above. Some first-run failures were test-script mistakes (wrong selectors), corrected in the script.

Hair/eye recolour was also checked visually on all three looks (original, blonde + green, red + blue).

## Automated unit tests (vitest + jsdom + fake-indexeddb)
`npm test` → **6 files, 67 tests, all passing.** (`tests/danish.test.ts` covers Danish commands, facts, descriptions and replies.)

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
