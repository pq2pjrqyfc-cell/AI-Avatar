# AI Woman – master specification (English summary)

Condensed from the owner's Danish master prompt ("AI WOMAN Master Development Prompt & Complete Product Specification", 2026-12-03). Where this summary and the original differ, the original wins.

## Product
A premium, photorealistic, interactive AI digital human that works as companion, personal assistant, conversation partner and creative collaborator. iPhone first (PWA now; TestFlight later via cloud builds – no Mac), Windows/web second. Meshy AI is the primary 3D platform at its highest quality.

## Hard rules
- All characters are adults (minimum 18) and are always clearly identified as artificial intelligence; never pretend to be a real person.
- No primitives or placeholders presented as a human. No fake features: a simulated feature must not be marked implemented.
- API keys never in frontend code. Camera/microphone only after explicit user action, with indicators; no hidden recording or monitoring.
- Development freedom does not include unlimited spending, paid subscriptions, sharing sensitive data or bypassing security.
- Daily-life simulation is optional and off by default.

## Engines (25)
Character · Meshy pipeline · Customization · Animation · Facial expression · Lip sync · Voice · Conversation · Personality · Memory · Autonomous agent · AI model router · Fashion studio · Virtual environment · Interior · Vision · Interaction · Notification · Accounts · Security/privacy · Asset management · Cloud sync · Performance · Testing · Mobile.

## Character creator
- "+ New Character" button top right; multiple characters, each with its own identity, model, personality, voice, memory, wardrobe, history and settings.
- AI generation from a text or spoken description; preview; nothing saved until approved.
- Age ≥ 18; 12 heritage/appearance-inspiration options without stereotypes (skippable); 12 skin tones + custom picker + undertones; eye colours with shades; 100 genuinely different face profiles with fine tuning; 100 hairstyles with colour/length/volume/parting/bangs; body sliders that change real geometry, with locks.
- 20 personality traits (0–100) with real effect, presets, evolution that is reviewable and resettable.
- Voice: STT, TTS, voice activity detection, interruption (barge-in), voice editor, preview.
- Character history with restore.

## Behaviour
- Viseme lip sync; facial expressions; animation: walk, sit, stand, gestures, look-at, IK, no foot sliding.
- AI brain executes real actions in the world ("Could you sit on the sofa?") and reports only what actually happened.
- Memory in levels (working, episodic, personal facts, relationship) with search, sources, edit, export and delete.
- Model router picks models by task/complexity/latency/cost/privacy; agent engine with bounded autonomy.

## World
Virtual rooms with navmesh and collision; tap an object for actions (Sit down, Move closer, Look at sofa, Stand up); camera modes; interior shop architecture; Fashion Studio with Meshy-generated garments, wardrobe, outfits, collections and stylist.

## Vision
Camera only on explicit action, visible indicator, no storage beyond the request.

## UI
Dark, elegant purple/blue design; navigation Home / Create / Fashion / World / Memory / Settings; safe-area aware mobile layout.

## Platform & delivery
PWA manifest + service worker without stale caches; Capacitor/cloud iOS preparation; deployment (old Netlify site – don't claim it's updated without access); security/GDPR/threat model; performance levels Low/Medium/High/Ultra/Auto with ≥30 FPS target; tests.

## Required documentation
README, MASTER_SPECIFICATION, ARCHITECTURE, DEVELOPMENT_STATUS (Implemented / Tested / Partially implemented / Blocked / Not implemented), DECISION_LOG, MESHY_PIPELINE, ASSET_REGISTRY, SECURITY, TEST_REPORT, DEPLOYMENT, KNOWN_ISSUES, CHANGELOG, CLAUDE.md.
