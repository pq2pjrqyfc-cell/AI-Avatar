/**
 * Virtual Environment Engine – room & object metadata (spec §19, §22).
 * Each object has a footprint (collision + nav mesh), interaction points and
 * optional seats. Furniture geometry is resolved via the asset registry; the
 * current furniture uses simple procedural meshes and is marked as such in
 * DEVELOPMENT_STATUS.md until Meshy furniture assets are generated.
 */
import type { Rect, Vec2 } from './navigation';

export type ObjectKind = 'sofa' | 'armchair' | 'coffee-table' | 'lamp' | 'plant' | 'bookshelf' | 'rug' | 'window' | 'bed' | 'desk' | 'chair';

export interface Seat {
  id: string;
  /** Where the character stands before sitting down. */
  approach: Vec2;
  /** Where the hips end up, and which way the character faces when seated. */
  position: Vec2;
  facing: number; // yaw radians, 0 = +Z
  height: number;
}

export interface WorldObject {
  id: string;
  name: string;
  kind: ObjectKind;
  footprint: Rect;
  height: number;
  color: string;
  blocking: boolean;
  seats?: Seat[];
  actions: string[]; // offered when the user taps the object
  assetId?: string; // Meshy asset in the registry (FURNITURE_ASSETS)
  modelYaw?: number; // rotation applied to the asset so its front faces the room
}

export interface Room {
  id: string;
  name: string;
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
  floor: string;
  walls: string;
  objects: WorldObject[];
  spawn: Vec2;
}

const sofa: WorldObject = {
  id: 'sofa_1', name: 'sofa', kind: 'sofa',
  footprint: { x: 0, z: -2.1, w: 2.2, d: 0.9 }, height: 0.85, color: '#6f6a8a', blocking: true,
  seats: [
    { id: 'sofa_1_left', approach: { x: -0.55, z: -1.15 }, position: { x: -0.55, z: -2.0 }, facing: 0, height: 0.45 },
    { id: 'sofa_1_mid', approach: { x: 0, z: -1.15 }, position: { x: 0, z: -2.0 }, facing: 0, height: 0.45 },
    { id: 'sofa_1_right', approach: { x: 0.55, z: -1.15 }, position: { x: 0.55, z: -2.0 }, facing: 0, height: 0.45 },
  ],
  actions: ['Sit down', 'Move closer', 'Look at sofa', 'Stand up'],
  assetId: 'furniture_sofa_v1',
};

export const LIVING_ROOM: Room = {
  id: 'living_room',
  name: 'Living room',
  bounds: { minX: -3.5, minZ: -3, maxX: 3.5, maxZ: 3 },
  floor: '#8a6f55',
  walls: '#d9d3cb',
  spawn: { x: 0, z: 1.0 },
  objects: [
    sofa,
    { id: 'table_1', name: 'coffee table', kind: 'coffee-table', footprint: { x: 0, z: -0.5, w: 1.1, d: 0.55 }, height: 0.42, color: '#5b4636', blocking: true, actions: ['Move closer', 'Look at coffee table'], assetId: 'furniture_coffee_table_v1' },
    {
      id: 'armchair_1', name: 'armchair', kind: 'armchair', footprint: { x: 2.2, z: -0.6, w: 0.85, d: 0.85, rot: -Math.PI / 2.4 }, height: 0.9, color: '#8b6f9c', blocking: true,
      seats: [{ id: 'armchair_1_seat', approach: { x: 1.35, z: -0.35 }, position: { x: 2.15, z: -0.58 }, facing: -Math.PI / 2.4, height: 0.45 }],
      actions: ['Sit down', 'Move closer', 'Look at armchair', 'Stand up'],
      assetId: 'furniture_armchair_v1',
    },
    { id: 'lamp_1', name: 'floor lamp', kind: 'lamp', footprint: { x: -1.6, z: -2.4, w: 0.35, d: 0.35 }, height: 1.6, color: '#d8c7a0', blocking: true, actions: ['Move closer', 'Look at floor lamp'], assetId: 'furniture_floor_lamp_v1' },
    { id: 'plant_1', name: 'plant', kind: 'plant', footprint: { x: -3.0, z: 2.4, w: 0.5, d: 0.5 }, height: 1.2, color: '#3f7a4a', blocking: true, actions: ['Move closer', 'Look at plant'] },
    { id: 'shelf_1', name: 'bookshelf', kind: 'bookshelf', footprint: { x: -3.25, z: -0.5, w: 0.35, d: 1.6 }, height: 1.9, color: '#5b4636', blocking: true, actions: ['Move closer', 'Look at bookshelf'], assetId: 'furniture_bookshelf_v1', modelYaw: Math.PI / 2 },
    { id: 'window_1', name: 'window', kind: 'window', footprint: { x: 0, z: 2.98, w: 2.4, d: 0.04 }, height: 1.5, color: '#bcd7ef', blocking: false, actions: ['Move closer', 'Look at window'] },
  ],
};

export const ROOMS: Room[] = [LIVING_ROOM];

export function findObject(room: Room, query: string): WorldObject | undefined {
  const q = query.toLowerCase();
  return room.objects.find((o) => q.includes(o.name) || q.includes(o.kind.replace('-', ' ')) || (o.kind === 'sofa' && /couch/.test(q)) || (o.kind === 'armchair' && /\bchair\b/.test(q)));
}

export function obstacles(room: Room): Rect[] {
  return room.objects.filter((o) => o.blocking).map((o) => o.footprint);
}
