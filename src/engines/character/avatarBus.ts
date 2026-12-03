/**
 * Small command bus between the AI brain / UI and the live 3D character.
 * The 3D scene registers the active controller; engines call through here so
 * an action is only reported as done once the controller actually did it.
 */
import type { CharacterController, Expression } from '../animation/characterController';

type Listener = (c: CharacterController | null) => void;

let controller: CharacterController | null = null;
const listeners = new Set<Listener>();

export const avatarBus = {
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
