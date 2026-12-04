/** Hand-off of an action chosen on another screen to the live 3D scene on Home. */
import type { WorldObject } from '../engines/world/rooms';

let pending: { o: WorldObject; label: string } | null = null;
export function queueWorldAction(o: WorldObject, label: string) { pending = { o, label }; }
export function takeWorldAction() { const p = pending; pending = null; return p; }
