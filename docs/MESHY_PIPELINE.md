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
About 94 credits used for the hero (concept, 3D, rig, animations). Balance on 2026-12-03: **1,920**. Further generation is paused until the owner approves spend.

## Planned assets (prompts ready, not generated)
- **Hair**: 100 styles in `src/engines/customization/hairstyles.ts` (`meshyPrompt`), generated as separate hair meshes fitted to the hero head, then skinned to `Head`.
- **Eyes & mouth interior**: eyeball meshes (for eye colour and gaze) and teeth/tongue cavity.
- **Garments**: from Fashion Studio designs (`garmentPrompt()`), A-pose fitted, weight-transferred to the hero skeleton.
- **Furniture**: sofa, coffee table, armchair, floor lamp, plant, bookshelf for the living room; replace procedural placeholders via `WorldObject.assetId`.
- **A body without fused clothes** (base mesh in neutral underwear) so garments can layer cleanly.
