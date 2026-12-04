/**
 * Autonomous Agent + Notification Engine (spec §18, §21).
 *
 * Proactive behaviour is bounded by the character's autonomy level and only
 * happens while the app is open and the user has been quiet for a while.
 * Daily-life simulation is a separate opt-in (off by default) and only picks
 * idle animations – it never invents events or claims real-world activity.
 * Notifications use the Notification API only after the user grants
 * permission; nothing is sent from a server.
 */
import type { Character } from '../customization/types';
import type { MemoryRecord } from '../memory/types';

export interface ProactiveSuggestion { kind: 'follow-up' | 'check-in' | 'idea'; text: string }

/** Minutes of silence before the character may take initiative, by autonomy. */
export function initiativeDelayMin(autonomy: number): number | null {
  if (autonomy < 30) return null; // mostly responsive – never initiates
  if (autonomy < 60) return 6;
  if (autonomy < 85) return 3;
  return 1.5;
}

/**
 * Decide whether to take initiative now. Uses only stored, approved memories
 * so a follow-up never refers to something the user didn't say.
 */
export function proactiveSuggestion(c: Character, idleMs: number, memories: MemoryRecord[], alreadyThisSession: number): ProactiveSuggestion | null {
  const delay = initiativeDelayMin(c.settings.autonomy);
  if (delay === null || idleMs < delay * 60_000) return null;
  if (alreadyThisSession >= (c.settings.autonomy > 80 ? 3 : 1)) return null;
  const goal = memories.find((m) => m.status === 'approved' && (m.category === 'goal' || m.category === 'project'));
  if (goal) return { kind: 'follow-up', text: `Earlier you mentioned: "${goal.text}". How is that going?` };
  const interest = memories.find((m) => m.status === 'approved' && m.category === 'interest');
  if (interest) return { kind: 'idea', text: `I was thinking about what you told me – ${interest.text.toLowerCase()} Want to talk about it?` };
  return { kind: 'check-in', text: 'Still here if you want to chat – or ask me to sit down, walk around or look at something.' };
}

export const notifications = {
  supported: () => typeof window !== 'undefined' && 'Notification' in window,
  permission: () => (typeof Notification !== 'undefined' ? Notification.permission : 'denied'),
  async request() {
    if (typeof Notification === 'undefined') return 'denied';
    return Notification.requestPermission();
  },
  /** Only shows when permitted and the page is hidden (no spam while in use). */
  show(title: string, body: string) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || document.visibilityState === 'visible') return false;
    new Notification(title, { body, icon: '/icons/icon-192.png', tag: 'ai-woman' });
    return true;
  },
};

/** Daily life (opt-in): pick an idle activity clip – a visual state only. */
export function dailyLifeActivity(hour: number): 'stretch' | 'look_around' | null {
  if (hour >= 6 && hour < 10) return 'stretch';
  if (hour >= 10 && hour < 22) return Math.random() < 0.5 ? 'look_around' : null;
  return null;
}
