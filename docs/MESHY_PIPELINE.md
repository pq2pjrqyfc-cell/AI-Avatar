# Meshy pipeline

All 3D humans (and later hair, garments, furniture) are produced with Meshy and post-processed for the web. Tool: Meshy CLI 0.4.0, run as

```bash
env NODE_USE_ENV_PROXY=1 npx --yes meshy-cli@0.4.0 <command> --output-schema v1 --format json --no-update-check
```

(`NODE_USE_ENV_PROXY=1` is needed so Node's fetch uses the sandbox HTTPS proxy. Hosts `api.meshy.ai`, `www.meshy.ai`, `assets.meshy.ai` must be allowed.)

## Stages
1. **Concept** – `text-to-image` (model `nano-banana-pro`), A-pose, neutral light, plain background, adult character. Reviewed before continuing.
2. **Geometry + texture** – `image-to-3d` from the concept: `ultra_mode`, 2K geometry, 4K HD PBR texture (35 credits).
3. **Rig** – Meshy auto-rig (humanoid, 24 bones), includes walking/running clips.
4. **Animations** – Meshy animation library on the rigged task (action ids in the registry).
5. **Web export** – `@gltf-transform` + meshopt: LOD `mobile` (≈91k tris, 1K WebP), `high` (2K WebP), `ultra` (4K WebP); animation GLBs stripped of mesh/skin/textures with `scripts/strip-animation.mjs`.
6. **Quality review** – front/side/back/close-up renders in the app's FaceLab (`/?lab=1`), anatomy, hands, feet, face, texture seams, rig deformation, animation drift. Result recorded in the registry (`qualityStatus`, `qualityNotes`).
7. **Registration** – `src/engines/assets/registry.ts` + `docs/ASSET_REGISTRY.md`.

Masters (full-resolution GLBs, task JSON) are kept outside git in the project files: `ai-woman/masters/aiwoman_hero_v1/`.

## Hero prompt (concept)
> Photorealistic full-body adult woman, about 28 years old, natural realistic human anatomy and proportions, height 170 cm, slim athletic build, realistic detailed face with natural skin texture and subtle pores, hazel eyes, natural eyebrows, soft neutral expression with closed relaxed lips, dark brown hair pulled back into a neat low bun close to the head, wearing a fitted plain charcoal grey crew-neck t-shirt and fitted black leggings, barefoot with natural feet and five toes, five fingers on each relaxed open hand, A-pose with arms slightly away from body and legs slightly apart, single subject, full body visible and centered head to toe, soft even diffuse studio lighting, no harsh shadows, plain flat light grey background, no floor shadow, no accessories, no text, no watermark, ultra sharp high resolution 3D character reference

Hair was kept tight (low bun) and clothes fitted on purpose so the auto-rig deforms cleanly; the trade-off is that both are fused into the body mesh.

## Task ids
| Stage | Task id |
|---|---|
| Concept | `01a23c75-bbf2-7208-92ad-be847ae76048` |
| Image-to-3D | `01a23c76-95cb-7123-aa6d-fe8b6ef1e0a0` |
| Rig | `01a23c78-784f-7087-81a2-f1815c6722a1` |

## Credits
| Batch | Credits |
|---|---|
| Hero: concept 9, image-to-3D 35, rig 5, 15 animations × 3 | 94 |
| Batch 2 (approved ≈250): 5 furniture × (preview 20 + refine 10) | 150 |
| Batch 2: 2 looks × (image-to-image 9 + image-to-3D 35 + remesh 5 + rig 5) | 108 |
| **Balance after batch 2 (2026-12-03)** | **1,662** |

## Batch 2 (2026-12-03)
- **Furniture**: `text-to-3d` preview → refine (2K PBR), then `scripts/optimize-prop.mjs` (≈40k triangles, 1K WebP). Fitted to each object's footprint in `Furniture.tsx`.
- **Looks**: `image-to-image` (nano-banana-pro) on the hero concept with "keep exactly the same woman … change only her hair and clothes" → `image-to-3d` ultra 4K → `remesh` to 240k triangles (rigging limit 380k) → auto-rig (same 24-bone skeleton) → `scripts/optimize-character.mjs` LODs. Hero animation clips are reused unchanged. Skin reference colour per look measured with `scripts/measure-skin.mjs`.


## Planned assets (prompts ready, not generated)
- **More looks**: same route as batch 2, ≈54 credits each.
- **Hair**: 100 styles in `src/engines/customization/hairstyles.ts` (`meshyPrompt`), generated as separate hair meshes fitted to the hero head, then skinned to `Head`.
- **Eyes & mouth interior**: eyeball meshes (for eye colour and gaze) and teeth/tongue cavity.
- **Garments**: from Fashion Studio designs (`garmentPrompt()`), A-pose fitted, weight-transferred to the hero skeleton.
- **Furniture**: sofa, coffee table, armchair, floor lamp, plant, bookshelf for the living room; replace procedural placeholders via `WorldObject.assetId`.
- **A body without fused clothes** (base mesh in neutral underwear) so garments can layer cleanly.
