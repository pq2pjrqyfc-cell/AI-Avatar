/**
 * Fashion engine helpers (spec §26): Meshy garment prompts and a rule-based
 * stylist (colour harmony, occasion fit, outfit completeness).
 */
import type { Garment, GarmentCategory } from '../customization/types';

export function garmentPrompt(g: Garment): string {
  return [
    `A single ${g.fit} ${g.style} ${g.material} ${g.category} for an adult woman, colour ${g.color}`,
    g.description && `details: ${g.description}`,
    'realistic fabric with natural folds and seams, PBR materials, game-ready topology, A-pose fitting, isolated garment only, no body, no mannequin',
  ].filter(Boolean).join('; ');
}

function hsl(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return { h, s, l };
}

export function isNeutral(hex: string) { const c = hsl(hex); return c.s < 0.18 || c.l < 0.12 || c.l > 0.9; }

/** 0..1 – neutrals go with anything; analogous or complementary hues score high. */
export function colorHarmony(a: string, b: string): number {
  if (isNeutral(a) || isNeutral(b)) return 1;
  const d = Math.abs(hsl(a).h - hsl(b).h) % 360;
  const diff = Math.min(d, 360 - d);
  if (diff < 35) return 0.9;
  if (diff > 150 && diff < 210) return 0.8;
  if (diff > 100 && diff < 140) return 0.6;
  return 0.35;
}

const TOPS: GarmentCategory[] = ['t-shirt', 'shirt', 'blouse', 'sweater'];
const BOTTOMS: GarmentCategory[] = ['trousers', 'jeans', 'skirt'];

export function stylistSuggestions(garments: Garment[], occasion: string): string[] {
  if (!garments.length) return ['Start by designing a few basics: a neutral top, a pair of trousers or jeans, and shoes.'];
  const fit = garments.filter((g) => g.occasion.includes(occasion));
  const out: string[] = [];
  const dress = fit.find((g) => g.category === 'dress' || g.category === 'formal');
  const tops = fit.filter((g) => TOPS.includes(g.category));
  const bottoms = fit.filter((g) => BOTTOMS.includes(g.category));
  const shoes = fit.find((g) => g.category === 'shoes');
  const jacket = fit.find((g) => g.category === 'jacket');
  let best: [Garment, Garment, number] | null = null;
  for (const t of tops) for (const b of bottoms) { const s = colorHarmony(t.color, b.color); if (!best || s > best[2]) best = [t, b, s]; }
  if (best) out.push(`For ${occasion}: ${best[0].name} with ${best[1].name}${best[2] >= 0.8 ? ' – the colours work well together' : ' – a neutral layer would tie the colours together'}.`);
  if (dress) out.push(`${dress.name} works on its own for ${occasion}${jacket ? `, with ${jacket.name} if it's cool` : ''}.`);
  if (!shoes) out.push(`There are no shoes tagged for ${occasion} yet – add a pair to complete outfits.`);
  if (!tops.length && !dress) out.push(`No tops tagged for ${occasion}. A ${occasion === 'work' ? 'tailored blouse' : occasion === 'sport' ? 'technical sports top' : 'neutral knit'} would fill the gap.`);
  if (!bottoms.length && !dress) out.push(`No bottoms tagged for ${occasion}.`);
  const nonNeutral = garments.filter((g) => !isNeutral(g.color));
  if (nonNeutral.length > garments.length * 0.7) out.push('Most pieces are strong colours – a few neutrals (black, white, beige, grey) would make everything easier to combine.');
  return out.length ? out : [`Your ${occasion} pieces are complete – try combining them in Outfits.`];
}
