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

## Looks (same character, different hair + outfit)
| Id | Hair / outfit | Meshy tasks (concept → model → remesh → rig) | LOD sizes | Quality |
|---|---|---|---|---|
| `aiwoman_look_wavy_casual_v1` | Long wavy dark brown; cream knit top, blue jeans | `01a23d5b-61ca…` → `01a23d5c-52a0…` → `01a23d5f-382b…` → `01a23d64-2c82…` | 1.9 / 4.6 / 7.8 MB | approved with limitations |
| `aiwoman_look_bob_dress_v1` | Chestnut bob; navy sheath dress | `01a23d5b-6c98…` → `01a23d5c-5e23…` → `01a23d5f-3d41…` → `01a23d64-4d43…` | 1.7 / 3.7 / 5.0 MB | approved with limitations |

Both: 240k triangles (remeshed from 561k / 433k), identical 24-bone skeleton to the hero, all 14 hero animations reused. Licence as hero.

## Furniture (living room)
| Id | Object | Meshy preview → refine | Web |
|---|---|---|---|
| `furniture_sofa_v1` | Three-seat sofa | `01a23d5a-fe21…` → `01a23d5c-68f1…` | 40k tris, 1K WebP, 0.6 MB |
| `furniture_coffee_table_v1` | Oak coffee table | `01a23d5b-0afe…` → `01a23d5c-6def…` | 40k, 0.5 MB |
| `furniture_armchair_v1` | Boucle armchair | `01a23d5b-1786…` → `01a23d5c-729a…` | 40k, 0.8 MB |
| `furniture_floor_lamp_v1` | Brass floor lamp | `01a23d5b-2275…` → `01a23d5c-7787…` | 40k, 0.6 MB |
| `furniture_bookshelf_v1` | Bookshelf with books | `01a23d5b-2da3…` → `01a23d5c-7c55…` | 40k, 0.8 MB |

The plant and window remain procedural. Full ids in `src/engines/assets/registry.ts`.
