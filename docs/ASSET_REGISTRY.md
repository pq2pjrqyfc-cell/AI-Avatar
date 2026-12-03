# Asset registry

Source of truth in code: `src/engines/assets/registry.ts`.

## aiwoman_hero_v1 – AI Woman hero base (adult female, 28)
| Field | Value |
|---|---|
| Category | character |
| Version | 1.0.0 |
| Platform / model | Meshy: nano-banana-pro concept → image-to-3D ultra (2K geometry, 4K PBR) → auto-rig |
| Task ids | concept `01a23c75-…6048`, model `01a23c76-…e0a0`, rig `01a23c78-…22a1` |
| Created | 2026-12-03 |
| Licence | Meshy paid-plan output owned by the account holder (verify plan terms before commercial release) |
| Master | 227,802 triangles, 4096² textures (project files `ai-woman/masters/aiwoman_hero_v1/`) |
| Rig | 24 bones, cm armature under 0.01 scale; no finger/facial bones; procedural face rig in-app |
| LODs | `mobile.glb` 91k tris 1K WebP (0.9 MB) · `high.glb` 228k 2K (2.2 MB) · `ultra.glb` 228k 4K (5.2 MB) |
| Animations | idle (243), idle_alt (244), stretch (12), look_around (0), walk, run, sit_idle (32), stand_to_sit (58), sit_to_stand (52), talk_open (313), talk_right (314), wave (290), turn_left (576), confused (36) |
| Quality | **approved with limitations** – realistic anatomy, hands and feet; hair and clothes fused; no eyeballs/mouth interior; hands not finger-rigged |
| Preview | `public/models/aiwoman_hero_v1/preview.png` |

## Furniture (living room)
All objects in `src/engines/world/rooms.ts` are **procedural placeholders** (no `assetId`). Pending Meshy generation.

## Hair, garments
None generated yet (see MESHY_PIPELINE → Planned assets).
