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
}

const base = '/models/aiwoman_hero_v1';

export const CHARACTER_ASSETS: CharacterAsset[] = [
  {
    id: 'aiwoman_hero_v1',
    name: 'AI Woman – hero base (adult female, 28)',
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

export function characterAsset(id: string): CharacterAsset {
  return CHARACTER_ASSETS.find((a) => a.id === id) ?? CHARACTER_ASSETS[0];
}
