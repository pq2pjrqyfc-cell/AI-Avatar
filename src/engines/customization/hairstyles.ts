/**
 * Hairstyle library – 100 distinct styles (spec §9.8).
 *
 * Each style is a structured design (length, texture, form, part, bangs) plus
 * a production prompt for the Meshy pipeline. A style only renders as 3D
 * geometry once its asset has been generated and registered in the asset
 * registry (`assetId`). Until then the UI marks it "not generated" – it is
 * never faked with primitives.
 */
export type HairLength = 'pixie' | 'short' | 'bob' | 'medium' | 'long' | 'very long';
export type HairTexture = 'straight' | 'wavy' | 'curly' | 'coily';
export type HairForm =
  | 'loose' | 'ponytail' | 'high ponytail' | 'low bun' | 'top knot' | 'braid'
  | 'two braids' | 'french braid' | 'half-up' | 'chignon' | 'side swept' | 'layered';

export interface Hairstyle {
  id: string;
  name: string;
  length: HairLength;
  texture: HairTexture;
  form: HairForm;
  part: 'left' | 'center' | 'right' | 'none';
  bangs: 'none' | 'curtain' | 'blunt' | 'side' | 'wispy';
  meshyPrompt: string;
  assetId?: string;
}

const LENGTH_FORMS: Record<HairLength, HairForm[]> = {
  pixie: ['loose', 'side swept', 'layered'],
  short: ['loose', 'side swept', 'layered'],
  bob: ['loose', 'side swept', 'layered', 'half-up'],
  medium: ['loose', 'ponytail', 'low bun', 'half-up', 'braid', 'layered', 'side swept'],
  long: ['loose', 'ponytail', 'high ponytail', 'low bun', 'top knot', 'braid', 'two braids', 'french braid', 'half-up', 'chignon', 'layered', 'side swept'],
  'very long': ['loose', 'ponytail', 'high ponytail', 'braid', 'two braids', 'french braid', 'half-up', 'chignon'],
};
const TEXTURES: HairTexture[] = ['straight', 'wavy', 'curly', 'coily'];
const PARTS: Hairstyle['part'][] = ['center', 'left', 'right', 'none'];
const BANGS: Hairstyle['bangs'][] = ['none', 'curtain', 'side', 'blunt', 'wispy'];

function title(s: string) {
  return s.replace(/(^|\s)\S/g, (m) => m.toUpperCase());
}

function build(): Hairstyle[] {
  const out: Hairstyle[] = [];
  const seen = new Set<string>();
  let i = 0;
  // Walk the design space in a fixed order so ids stay stable.
  for (const texture of TEXTURES) {
    for (const length of Object.keys(LENGTH_FORMS) as HairLength[]) {
      for (const form of LENGTH_FORMS[length]) {
        if (out.length >= 100) break;
        const part = PARTS[i % PARTS.length];
        const bangs = BANGS[(i * 3 + TEXTURES.indexOf(texture)) % BANGS.length];
        const key = `${length}|${texture}|${form}`;
        if (seen.has(key)) continue;
        seen.add(key);
        i++;
        const id = `hair_${String(out.length + 1).padStart(3, '0')}`;
        const bangsTxt = bangs === 'none' ? 'no bangs' : `${bangs} bangs`;
        const partTxt = part === 'none' ? 'no visible part' : `${part} part`;
        out.push({
          id,
          name: `${title(length)} ${texture} ${form}`,
          length, texture, form, part, bangs,
          meshyPrompt:
            `Realistic ${length} ${texture} women's hairstyle, ${form}, ${partTxt}, ${bangsTxt}, ` +
            'hair only as a separate cap mesh fitting an average adult female head, photorealistic hair cards, ' +
            'natural strand detail, no head, no face, PBR materials',
        });
      }
    }
  }
  return out;
}

export const HAIRSTYLES: Hairstyle[] = build();

export function hairstyle(id: string): Hairstyle | undefined {
  return HAIRSTYLES.find((h) => h.id === id);
}
