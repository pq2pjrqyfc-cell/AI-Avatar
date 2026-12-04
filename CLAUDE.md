# CLAUDE.md – working on AI Woman

- Stack: Vite + React 19 + TypeScript (strict) + three/@react-three/fiber, zustand, idb; Netlify Functions for `/api/*`.
- Commands: `npm test` (vitest), `npx tsc -b` (typecheck), `npm run build`.
- Engines live in `src/engines/<engine>/`; screens in `src/ui/`; state in `src/state/`; server in `netlify/functions/`.
- Rules from the product owner (non-negotiable):
  - All characters are adults (`MIN_AGE = 18`, enforce with `clampAge`) and always identify as AI.
  - Never mark a feature "Implemented" in `docs/DEVELOPMENT_STATUS.md` if it is simulated. Use Implemented / Tested / Partially implemented / Blocked / Not implemented.
  - No primitives as a human body. 3D humans, hair, garments and furniture come from Meshy (`docs/MESHY_PIPELINE.md`) and are registered in `src/engines/assets/registry.ts` + `docs/ASSET_REGISTRY.md`.
  - API keys only in server env (`ANTHROPIC_API_KEY`). Never `VITE_`-prefixed secrets.
  - Camera/microphone only after an explicit tap, with a visible indicator.
  - Do not spend Meshy credits or money beyond what the owner approved.
- Meshy CLI: `env NODE_USE_ENV_PROXY=1 npx --yes meshy-cli@0.4.0 …` (proxy needs the env flag). Strip animation GLBs with `node scripts/strip-animation.mjs in.glb out.glb clipName`.
- Model ids live only in `netlify/functions/lib/modelRouter.ts`.
- Debug view: `/?lab=1&profile=N&view=face|body` (face rig lab).
