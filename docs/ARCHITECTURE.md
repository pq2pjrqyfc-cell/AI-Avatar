# Architecture

```
UI (src/ui)                 State (src/state)            Server (netlify/functions)
 Home Create Fashion  ───►  zustand store  ──► IndexedDB   /api/chat ── modelRouter ── Claude
 World Memory Settings      (characters, settings)          guard (validate, rate limit)
        │
        ▼
Engines (src/engines)
 character/   Avatar.tsx (load LOD + clips, clone, register), faceRig (procedural morphs, 100 profiles),
              bodyRig (bone-scale shaping + locks), skinMaterial (skin mask re-tone), avatarBus
 animation/   CharacterController: state machine idle/walking/sitting-down/seated/standing-up,
              root-motion normalisation, look-at, expressions, talk gestures, visemes
 lipsync/     text → viseme timeline, sampled with speech position
 voice/       TTS provider (browser), STT, VAD, echo guard
 conversation/ intent (actions first), brain (prompt, streaming, memory, evolution)
 personality/ 20 traits → prompt instructions, expression bias, prosody bias, presets
 memory/      levels, approval, BM25 + trigram search, conversations, export
 world/       rooms + objects + seats, NavGrid A*, WorldScene, worldActions (resolve on real state)
 vision/      explicit camera capture
 agent/       autonomy-bounded proactive messages, notifications, daily life (opt-in)
 fashion/     garment prompts, stylist rules
 customization/ data model, defaults, faces, hairstyles, describe (offline), cloudDescribe
 performance/ PerfMonitor, quality profiles, auto adapt
 assets/      registry (Meshy metadata, LODs, clips, calibration)
```

## One conversation turn
1. User text (typed or STT final) → `runTurn`.
2. Save message; extract personal facts → *pending* memories.
3. `detectIntent` → if world action: `executeWorldIntent` waits until the controller *really* reached the state (seated/idle).
4. Recall approved memories (if sharing allowed) → `buildSystemPrompt` (AI disclosure, adult, honesty, personality, world, memories, action result).
5. POST `/api/chat` → streamed text → sentences spoken as they complete; viseme timeline drives the mouth; emotion tag drives the face.
6. Save reply; nudge personality drift (bounded, reviewable).

## Data model
`Character` = identity + appearance + personality (+ drift) + voice + wardrobe + history (snapshots) + settings. Memories, conversations, messages are keyed by character id → full isolation between characters.

## Rendering
React Three Fiber canvas, ACES tone mapping, PMREM room environment (offline), one shadowed key light, contact shadows in studio. LOD by quality level; DPR range per level.
