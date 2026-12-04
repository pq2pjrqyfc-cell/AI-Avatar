# Decision log

| Date | Decision | Why |
|---|---|---|
| 2026-12-03 | Rebuild as a fresh Vite + React + TypeScript PWA in this repo | Repo was empty; PWA is the fastest route to iPhone without a Mac; same code later wraps with Capacitor. |
| 2026-12-03 | Three.js via @react-three/fiber | Mature WebGL renderer that runs well in iOS Safari; glTF/meshopt support. |
| 2026-12-03 | Meshy hero via text-to-image concept → image-to-3D (ultra, 2K geometry, 4K PBR) → auto-rig | Best realism Meshy offers; an A-pose reference gives clean rigging. Text-to-3D was skipped because image-to-3D from a controlled concept gives more anatomical control. |
| 2026-12-03 | Use Meshy animation library on the same skeleton; strip skins/textures from animation GLBs | One skeleton → all clips retarget 1:1; stripped clips are ~50–200 KB. |
| 2026-12-03 | Normalise clip root motion in code (loop/end/start modes) | Meshy clips drift/rotate; normalisation keeps the character where navigation puts her and makes sit/stand land exactly on seat anchors. |
| 2026-12-03 | Procedural face rig on the head mesh (Gaussian regions in a calibrated face frame) | Meshy rig has no facial bones; this gives 100 face profiles, expressions, blink and visemes without new assets. |
| 2026-12-03 | Bone-scale body shaping with child compensation | Changes real geometry while animation keeps working; locks respected. |
| 2026-12-03 | Skin re-tone via skin mask in the shader | Keeps the photoreal texture detail; fully re-textured variants can come later from Meshy. |
| 2026-12-03 | Claude via Netlify Function; key server-side; flagship model at low effort for chat, higher effort for deep/vision, fast model for background tasks | Quality + latency balance; keys never reach the browser. |
| 2026-12-03 | Intent detection runs before the language model; action results are injected into the prompt | Guarantees the character never claims an action she did not perform. |
| 2026-12-03 | Personal memories saved as "pending" until approved; IndexedDB local storage | Privacy by default; user controls what is remembered. |
| 2026-12-03 | Grid A* navigation with smoothing; last step to exact sit approach point | Simple, deterministic, testable; avoids teleporting at the sofa. |
| 2026-12-03 | Browser TTS/STT first, provider interface for cloud voices | Works offline and free on iPhone; premium voices need a paid provider decision. |
| 2026-12-03 | Service worker with prompt-to-update, no-cache headers for sw/index | Avoids stale caches (spec §28). |
| 2026-12-03 | No further Meshy spend without approval | Owner rule: no unapproved expenses. |
