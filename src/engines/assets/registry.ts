/**
 * Asset Management System (spec §29). Every 3D asset carries full metadata.
 * Masters stay outside the web bundle (project file store); the app ships
 * optimised LODs only. Mirrors docs/ASSET_REGISTRY.md.
 */
import { DEFAULT_CALIBRATION, type FaceCalibration } from '../character/faceRig';

export type QualityStatus = 'approved' | 'approved-with-limitations' | 'in-review' | 'rejected';

export interface AssetLod {
  id: 'mobile' | 'high' | 'ultra';
  url: string;
  triangles: number;
  textureSize: number;
  bytes: number;
}

export interface AnimationClipAsset {
  id: string;
  url: string;
  meshyActionId?: number;
  loop: boolean;
}

export interface CharacterAsset {
  id: string;
  name: string;
  category: 'character';
  version: string;
  prompt: string;
  platform: 'Meshy';
  meshyModel: string;
  meshyTaskIds: Record<string, string>;
  createdAt: string;
  source: string;
  license: string;
  masterTriangles: number;
  masterTextureSize: number;
  riggingStatus: string;
  animationCompatibility: string;
  optimisationStatus: string;
  qualityStatus: QualityStatus;
  qualityNotes: string[];
  heightMeters: number;
  lods: AssetLod[];
  animations: AnimationClipAsset[];
  faceCalibration: FaceCalibration;
  preview: string;
  /** For looks: what hair/outfit this model shows. */
  look?: { hairstyleId: string; outfit: string };
  /** Median skin colour of the base texture (scripts/measure-skin.mjs), the reference for re-toning. */
  skinSource?: string;
}

const base = '/models/aiwoman_hero_v1';

export const CHARACTER_ASSETS: CharacterAsset[] = [
  {
    id: 'aiwoman_hero_v1',
    name: 'AI Woman – hero base (adult female, 28)',
    look: { hairstyleId: 'low bun', outfit: 'Charcoal tee, black leggings' },
    skinSource: '#d8ad92',
    category: 'character',
    version: '1.0.0',
    prompt:
      'Photorealistic full-body adult woman, about 28 years old, natural realistic human anatomy and proportions, height 170 cm, slim athletic build, realistic detailed face … A-pose (full prompt in docs/MESHY_PIPELINE.md)',
    platform: 'Meshy',
    meshyModel: 'nano-banana-pro (concept) → Meshy 7 image-to-3D standard + ultra mode, 4K PBR → Meshy auto-rig',
    meshyTaskIds: {
      concept: '01a23c75-bbf2-7208-92ad-be847ae76048',
      model: '01a23c76-95cb-7123-aa6d-fe8b6ef1e0a0',
      rig: '01a23c78-784f-7087-81a2-f1815c6722a1',
    },
    createdAt: '2026-12-03',
    source: 'Generated for this project with the owner\'s Meshy account',
    license: 'Meshy paid-plan output, owned by the account holder (verify plan terms before commercial release)',
    masterTriangles: 227_802,
    masterTextureSize: 4096,
    riggingStatus: 'Meshy auto-rig, 24 bones (no finger or facial bones); procedural face rig added in-app',
    animationCompatibility: 'Meshy animation library (same skeleton): walk, run, idle ×2, stretch, look-around, sit, stand↔sit, talk ×2, wave, turn, confused',
    optimisationStatus: 'LOD mobile (≈91k tris, 1K WebP), high (228k, 2K WebP), ultra (228k, 4K WebP); meshopt + quantisation',
    qualityStatus: 'approved-with-limitations',
    qualityNotes: [
      'Anatomy, proportions, hands (5 fingers), feet and face read as realistic from all angles.',
      'Fingers are not individually rigged – hands animate as a unit.',
      'No mouth cavity/teeth/separate eyeballs: lip sync and blinking use procedural surface morphs.',
      'Hair is fused to the body mesh (low bun); swappable hair needs separate hair assets.',
      'Clothes are fused to the body mesh; Fashion Studio garments need separate assets.',
    ],
    heightMeters: 1.7,
    lods: [
      { id: 'mobile', url: `${base}/mobile.glb`, triangles: 91_000, textureSize: 1024, bytes: 888_236 },
      { id: 'high', url: `${base}/high.glb`, triangles: 227_802, textureSize: 2048, bytes: 2_215_176 },
      { id: 'ultra', url: `${base}/ultra.glb`, triangles: 227_802, textureSize: 4096, bytes: 5_240_112 },
    ],
    animations: [
      { id: 'idle', url: `${base}/anim_idle3.glb`, meshyActionId: 243, loop: true },
      { id: 'idle_alt', url: `${base}/anim_idle4.glb`, meshyActionId: 244, loop: true },
      { id: 'stretch', url: `${base}/anim_idle2.glb`, meshyActionId: 12, loop: false },
      { id: 'look_around', url: `${base}/anim_idle.glb`, meshyActionId: 0, loop: false },
      { id: 'walk', url: `${base}/anim_walk.glb`, loop: true },
      { id: 'run', url: `${base}/anim_run.glb`, loop: true },
      { id: 'sit_idle', url: `${base}/anim_sit_idle.glb`, meshyActionId: 32, loop: true },
      { id: 'stand_to_sit', url: `${base}/anim_stand_to_sit.glb`, meshyActionId: 58, loop: false },
      { id: 'sit_to_stand', url: `${base}/anim_sit_to_stand.glb`, meshyActionId: 52, loop: false },
      { id: 'talk_open', url: `${base}/anim_talk_open.glb`, meshyActionId: 313, loop: true },
      { id: 'talk_right', url: `${base}/anim_talk_right.glb`, meshyActionId: 314, loop: true },
      { id: 'wave', url: `${base}/anim_wave.glb`, meshyActionId: 290, loop: false },
      { id: 'turn_left', url: `${base}/anim_turn_left.glb`, meshyActionId: 576, loop: false },
      { id: 'confused', url: `${base}/anim_confused.glb`, meshyActionId: 36, loop: false },
    ],
    faceCalibration: DEFAULT_CALIBRATION,
    preview: `${base}/preview.png`,
  },
];

/**
 * Looks: the same character (same face, generated by editing the hero concept
 * image) with a different hairstyle and outfit, each as its own Meshy model
 * rigged on the identical 24-bone skeleton, so all hero animations apply.
 */
const SIZE = { wavy: [1961108,4778744,8091260], bob: [1685556,3813140,5235932] };

function look(id: string, name: string, prompt: string, ids: Record<string, string>, tris: number, sizes: [number, number, number], hairstyleId: string, outfit: string, skinSource: string): CharacterAsset {
  const hero = CHARACTER_ASSETS[0];
  const b = `/models/${id}`;
  return {
    ...hero,
    id, name, prompt, version: '1.0.0', meshyTaskIds: ids, createdAt: '2026-12-03',
    meshyModel: 'nano-banana-pro image-to-image (identity kept from hero concept) → Meshy 7 image-to-3D ultra, 4K PBR → remesh 240k → auto-rig',
    masterTriangles: tris,
    optimisationStatus: 'LOD mobile (91k tris, 1K WebP), high (240k, 2K WebP), ultra (240k, 4K WebP); meshopt + quantisation',
    qualityNotes: [
      'Same face and body as the hero; hair and outfit differ.',
      'Hair and clothes are still part of the body mesh (one model per look).',
      'Shares all hero animations (identical skeleton).',
      'No mouth cavity/teeth/separate eyeballs, fingers not individually rigged (as hero).',
    ],
    lods: [
      { id: 'mobile', url: `${b}/mobile.glb`, triangles: 91_000, textureSize: 1024, bytes: sizes[0] },
      { id: 'high', url: `${b}/high.glb`, triangles: 240_000, textureSize: 2048, bytes: sizes[1] },
      { id: 'ultra', url: `${b}/ultra.glb`, triangles: 240_000, textureSize: 4096, bytes: sizes[2] },
    ],
    preview: `${b}/concept.jpg`,
    look: { hairstyleId, outfit },
    skinSource,
  };
}

CHARACTER_ASSETS.push(
  look('aiwoman_look_wavy_casual_v1', 'Look: long wavy hair, knit top & jeans',
    'Same woman; long loose softly wavy dark brown hair; fitted cream ribbed knit long-sleeve top tucked into high-waisted mid-blue straight-leg jeans; barefoot; A-pose',
    { concept: '01a23d5b-61ca-7781-b131-e141ff71bdd9', model: '01a23d5c-52a0-763a-8882-18a4de3eeec5', remesh: '01a23d5f-382b-7590-88bd-71486d24c5a4', rig: '01a23d64-2c82-7285-a436-27b21e6b9a76' },
    561_280, [SIZE.wavy[0], SIZE.wavy[1], SIZE.wavy[2]], 'long wavy loose', 'Cream knit top, blue jeans', '#be9888'),
  look('aiwoman_look_bob_dress_v1', 'Look: chestnut bob, navy sheath dress',
    'Same woman; chin-length sleek straight chestnut bob with side part; fitted sleeveless knee-length navy sheath dress; barefoot; A-pose',
    { concept: '01a23d5b-6c98-71e3-a372-cab8d6cb09be', model: '01a23d5c-5e23-7437-99a4-07fa450faa78', remesh: '01a23d5f-3d41-75d3-87ac-f0ff9ca1053e', rig: '01a23d64-4d43-73d1-856d-3db7c1ca4d80' },
    432_862, [SIZE.bob[0], SIZE.bob[1], SIZE.bob[2]], 'bob straight', 'Navy sheath dress', '#c9a494'),
);

export function characterAsset(id: string): CharacterAsset {
  return CHARACTER_ASSETS.find((a) => a.id === id) ?? CHARACTER_ASSETS[0];
}

/** Meshy furniture (text-to-3D preview + refine, 2K PBR), web-optimised to ~40k triangles, 1K WebP. */
export interface PropAsset { id: string; name: string; url: string; meshyTaskIds: { preview: string; refine: string }; triangles: number; createdAt: string }

export const FURNITURE_ASSETS: PropAsset[] = [
  { id: 'furniture_sofa_v1', name: 'Three-seat sofa (lavender-grey)', url: '/models/furniture/sofa.glb', meshyTaskIds: { preview: '01a23d5a-fe21-72a8-8c25-c05284ce34d6', refine: '01a23d5c-68f1-739d-864b-d0b8caff6c25' }, triangles: 40_000, createdAt: '2026-12-03' },
  { id: 'furniture_coffee_table_v1', name: 'Oak coffee table', url: '/models/furniture/coffee_table.glb', meshyTaskIds: { preview: '01a23d5b-0afe-768b-b570-bf08c17353bf', refine: '01a23d5c-6def-7362-8d44-81530d1e4e5a' }, triangles: 40_000, createdAt: '2026-12-03' },
  { id: 'furniture_armchair_v1', name: 'Boucle lounge armchair', url: '/models/furniture/armchair.glb', meshyTaskIds: { preview: '01a23d5b-1786-75f8-b16b-f5fcd2194523', refine: '01a23d5c-729a-7795-8262-39c17de8bcf5' }, triangles: 40_000, createdAt: '2026-12-03' },
  { id: 'furniture_floor_lamp_v1', name: 'Brass floor lamp', url: '/models/furniture/floor_lamp.glb', meshyTaskIds: { preview: '01a23d5b-2275-700b-83ec-86a9c3d23527', refine: '01a23d5c-7787-7197-bc06-ca86ec38f38e' }, triangles: 40_000, createdAt: '2026-12-03' },
  { id: 'furniture_bookshelf_v1', name: 'Oak bookshelf with books', url: '/models/furniture/bookshelf.glb', meshyTaskIds: { preview: '01a23d5b-2da3-706c-9a86-bc878e11eb17', refine: '01a23d5c-7c55-7454-8fe2-d71299365652' }, triangles: 40_000, createdAt: '2026-12-03' },
];

export function propAsset(id?: string): PropAsset | undefined {
  return id ? FURNITURE_ASSETS.find((a) => a.id === id) : undefined;
}
