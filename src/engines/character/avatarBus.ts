/**
 * Small command bus between the AI brain / UI and the live 3D character.
 * The 3D scene registers the active controller; engines call through here so
 * an action is only reported as done once the controller actually did it.
 */
import type { CharacterController, ControllerSnapshot, Expression } from '../animation/characterController';

type Listener = (c: CharacterController | null) => void;

let controller: CharacterController | null = null;
const listeners = new Set<Listener>();

export const avatarBus = {
  /** Set when the active model is torn down, so an immediate rebuild continues where it was. */
  handoff: null as ControllerSnapshot | null,
  set(c: CharacterController | null) {
    controller = c;
    listeners.forEach((l) => l(c));
  },
  get() {
    return controller;
  },
  subscribe(l: Listener) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  expression(e: Expression) {
    controller?.setExpression(e);
  },
};

// Read-only hook for automated end-to-end tests (`?e2e=1`); not used by the app.
if (typeof window !== 'undefined' && /[?&]e2e=1\b/.test(window.location.search)) {
  (window as unknown as { __avatar: typeof avatarBus }).__avatar = avatarBus;
}
