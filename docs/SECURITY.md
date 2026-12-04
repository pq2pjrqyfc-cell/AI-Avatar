# Security, privacy and safety

## Principles
- The character is always presented as an AI; the system prompt forbids claiming to be human, and the UI shows an "AI CHARACTER" badge.
- All characters are adults: `MIN_AGE = 18` is enforced in the data model, the description parser and the cloud design validator.
- Privacy by default: data stays on the device (IndexedDB) unless cloud AI is on; personal facts need explicit approval before they are ever used.

## Threat model
| Threat | Mitigation |
|---|---|
| API key theft | Keys only in server env (`ANTHROPIC_API_KEY`); never `VITE_` vars; nothing secret in the bundle. |
| Abuse of `/api/chat` (cost) | Payload validation (sizes, roles, image type/size), per-IP rate limit (30/min), output token caps per route. Recommend Netlify rate limiting / auth before a public launch. |
| Prompt injection via memories or user text | Memories are listed as data with dates; system prompt rules (honesty, no invented memories, no fake actions) come first; physical actions are executed by code, never by model text. |
| Model claims actions it didn't do | Intent detection executes actions before the model; result (SUCCEEDED/FAILED) is injected; fallback replies are generated from the real result. |
| Hidden recording | Mic only while the mic button is on (red indicator); camera only after a tap with a full-screen indicator, closed after one frame; frames are not stored. |
| XSS | React escaping, no `dangerouslySetInnerHTML`, strict CSP (`default-src 'self'`, no inline scripts), `X-Frame-Options: DENY`. |
| Stale/poisoned caches | SW with prompt-to-update, `no-cache` for `sw.js` and `index.html`, hashed immutable assets. |
| Malicious model output in character design | Cloud design JSON is parsed and validated field by field with clamps; unknown keys ignored. |
| Data loss / lock-in | Export per character (JSON); delete memories / character / everything. |

## GDPR notes
- Lawful basis: user consent for optional cloud AI processing; toggles in Settings.
- Data minimisation: only relevant approved memories are sent; images are sent once and not stored.
- Rights: access/export (JSON), rectification (edit memory), erasure (delete memory/character), objection (turn off cloud AI).
- Processor: Anthropic (API) when cloud AI is on – the owner must list it in the privacy notice and check data-processing terms.
- No analytics or tracking are included.

## Content safety
Romance/flirting are tasteful and non-explicit by instruction; refusals from the model are surfaced honestly.
