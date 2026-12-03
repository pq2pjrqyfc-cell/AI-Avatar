/**
 * Interaction Engine (spec §16, §20): executes world intents on the live
 * character and resolves only when the action has *actually* happened
 * (arrived, seated, standing). Results feed the conversation so replies are
 * truthful.
 */
import { avatarBus } from '../character/avatarBus';
import type { WorldIntent } from '../conversation/intent';
import { NavGrid, type Vec2 } from './navigation';
import { findObject, obstacles, type Room, type WorldObject } from './rooms';

export interface ActionResult { ok: boolean; summary: string }

let grid: { room: string; nav: NavGrid } | null = null;
function nav(room: Room) {
  if (!grid || grid.room !== room.id) grid = { room: room.id, nav: NavGrid.build(room.bounds, obstacles(room), 0.28) };
  return grid.nav;
}

function waitFor(pred: () => boolean, timeoutMs = 25000): Promise<boolean> {
  return new Promise((res) => {
    const t0 = performance.now();
    const tick = () => {
      if (pred()) return res(true);
      if (performance.now() - t0 > timeoutMs) return res(false);
      setTimeout(tick, 100);
    };
    tick();
  });
}

function nearestSeat(o: WorldObject, from: Vec2) {
  return [...(o.seats ?? [])].sort((a, b) => Math.hypot(a.position.x - from.x, a.position.z - from.z) - Math.hypot(b.position.x - from.x, b.position.z - from.z))[0];
}

export async function executeWorldIntent(room: Room, a: WorldIntent, cameraPos?: Vec2): Promise<ActionResult> {
  const c = avatarBus.get();
  if (!c) return { ok: false, summary: 'The 3D character is not loaded yet.' };
  const here = { x: c.root.position.x, z: c.root.position.z };
  const g = nav(room);
  switch (a.kind) {
    case 'sit': {
      const o = a.target ? findObject(room, a.target) : room.objects.find((x) => x.seats?.length);
      if (!o?.seats?.length) return { ok: false, summary: `There is no ${a.target ?? 'seat'} I can sit on here.` };
      const seat = nearestSeat(o, here);
      const approach = c.sitApproach(seat);
      const path = g.findPath(here, approach.point);
      if (!path) return { ok: false, summary: `I can't find a way to the ${o.name}.` };
      // The grid keeps a safety margin around furniture; the last short step
      // goes exactly to the approach point so the sit clip starts in place.
      const last = path[path.length - 1];
      if (Math.hypot(last.x - approach.point.x, last.z - approach.point.z) > 0.02) {
        if (Math.hypot(last.x - approach.point.x, last.z - approach.point.z) > 0.6) return { ok: false, summary: `There isn't enough room in front of the ${o.name}.` };
        path.push(approach.point);
      }
      c.walkPath(path, { approach: approach.point, position: seat.position, facing: seat.facing });
      const done = await waitFor(() => c.state === 'seated', 40000);
      return done ? { ok: true, summary: `Walked to the ${o.name} and sat down.` } : { ok: false, summary: `I tried to sit on the ${o.name} but didn't manage it.` };
    }
    case 'stand': {
      if (c.state !== 'seated' && c.state !== 'sitting-down') return { ok: true, summary: 'Already standing.' };
      c.standUp();
      const done = await waitFor(() => c.state === 'idle', 15000);
      return { ok: done, summary: done ? 'Stood up.' : 'Could not stand up.' };
    }
    case 'goto': {
      const o = findObject(room, a.target);
      if (!o) return { ok: false, summary: `I can't see a ${a.target} here.` };
      const target = g.nearestFree({ x: o.footprint.x, z: o.footprint.z }) ?? here;
      const path = g.findPath(here, target);
      if (!path) return { ok: false, summary: `I can't find a way to the ${o.name}.` };
      c.walkPath(path);
      const done = await waitFor(() => c.state === 'idle', 30000);
      c.faceTowards({ x: o.footprint.x, z: o.footprint.z });
      return { ok: done, summary: done ? `Walked over to the ${o.name}.` : `Couldn't reach the ${o.name}.` };
    }
    case 'come': {
      const cam = cameraPos ?? { x: 0, z: 3 };
      // Stop about 1.2 m from the viewer.
      const d = Math.hypot(cam.x - here.x, cam.z - here.z) || 1;
      const goal = { x: cam.x - ((cam.x - here.x) / d) * 1.2, z: cam.z - ((cam.z - here.z) / d) * 1.2 };
      const path = g.findPath(here, goal);
      if (!path) return { ok: false, summary: 'I can’t get any closer from here.' };
      c.walkPath(path);
      const done = await waitFor(() => c.state === 'idle', 30000);
      c.faceTowards(cam);
      return { ok: done, summary: done ? 'Walked closer to you.' : 'Could not come closer.' };
    }
    case 'look': {
      const o = findObject(room, a.target);
      if (!o) return { ok: false, summary: `I can't see a ${a.target}.` };
      c.lookTarget.set(o.footprint.x, o.height * 0.7, o.footprint.z);
      if (c.state === 'idle') c.faceTowards({ x: o.footprint.x, z: o.footprint.z });
      return { ok: true, summary: `Looked at the ${o.name}.` };
    }
    case 'wave':
      if (c.state !== 'idle') return { ok: false, summary: 'I can only wave while standing.' };
      c.gesture('wave');
      return { ok: true, summary: 'Waved.' };
    case 'stop':
      c.stop();
      return { ok: true, summary: 'Stopped.' };
  }
}

/** Walk to a tapped floor point (nearest walkable cell). */
export async function walkToPoint(room: Room, p: Vec2): Promise<ActionResult> {
  const c = avatarBus.get();
  if (!c) return { ok: false, summary: 'The 3D character is not loaded yet.' };
  if (c.state === 'seated' || c.state === 'sitting-down') return { ok: false, summary: 'I need to stand up first.' };
  const g = nav(room);
  const goal = g.nearestFree(p);
  const path = goal && g.findPath({ x: c.root.position.x, z: c.root.position.z }, goal);
  if (!path) return { ok: false, summary: "I can't get there from here." };
  c.walkPath(path);
  const done = await waitFor(() => c.state === 'idle', 30000);
  return { ok: done, summary: done ? 'Walked there.' : "Couldn't get there." };
}

/** Natural confirmation used when no cloud AI is configured (truthful, based on the real result). */
export function confirmation(r: ActionResult): string {
  if (!r.ok) return r.summary;
  const map: Record<string, string> = {
    'Already standing.': "I'm already on my feet.",
    'Stood up.': 'There we go – standing again.',
    'Waved.': 'Hi there! 👋',
    'Stopped.': 'Okay, I’ll stay right here.',
  };
  return map[r.summary] ?? `Done – ${r.summary.charAt(0).toLowerCase()}${r.summary.slice(1)}`;
}
