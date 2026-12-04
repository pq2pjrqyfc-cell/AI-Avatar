/**
 * Fashion Studio (spec §26): design garments, build a wardrobe, combine
 * outfits and collections, and get stylist suggestions. 3D garments come
 * from the Meshy pipeline; until a garment's asset exists it is a design only
 * and is labelled as such.
 */
import { useState } from 'react';
import { useApp } from '../state/store';
import { uid, type Garment, type GarmentCategory, type Outfit } from '../engines/customization/types';
import { stylistSuggestions, garmentPrompt } from '../engines/fashion/stylist';
import { CHARACTER_ASSETS } from '../engines/assets/registry';

const CATEGORIES: GarmentCategory[] = ['t-shirt', 'shirt', 'blouse', 'sweater', 'jacket', 'trousers', 'jeans', 'skirt', 'dress', 'shoes', 'accessory', 'sportswear', 'formal', 'casual'];
const OCCASIONS = ['everyday', 'work', 'evening', 'sport', 'home', 'travel', 'party', 'formal'];

const blank = (): Omit<Garment, 'id' | 'createdAt' | 'status'> => ({ name: '', category: 'blouse', color: '#2b2d42', material: 'cotton', fit: 'regular', style: 'minimal', occasion: ['everyday'], description: '' });

export default function FashionView() {
  const character = useApp((s) => s.active())!;
  const update = useApp((s) => s.updateCharacter);
  const [tab, setTab] = useState<'design' | 'wardrobe' | 'outfits' | 'stylist'>('design');
  const [g, setG] = useState(blank());
  const [sel, setSel] = useState<string[]>([]);
  const [outfitName, setOutfitName] = useState('');
  const [occasion, setOccasion] = useState('everyday');
  const w = character.wardrobe;

  const saveGarment = () => {
    const garment: Garment = { ...g, name: g.name.trim() || `${g.color} ${g.category}`, id: uid('gar'), createdAt: Date.now(), status: 'design' };
    void update(character.id, (c) => { c.wardrobe.garments.push(garment); }, { kind: 'wardrobe', summary: `Designed "${garment.name}"` });
    setG(blank());
    setTab('wardrobe');
  };
  const saveOutfit = () => {
    const o: Outfit = { id: uid('out'), name: outfitName.trim() || 'New outfit', garmentIds: sel, occasion, createdAt: Date.now() };
    void update(character.id, (c) => { c.wardrobe.outfits.push(o); }, { kind: 'wardrobe', summary: `Created outfit "${o.name}"` });
    setSel([]); setOutfitName('');
  };

  return (
    <div className="page">
      <h2>Fashion Studio</h2>
      <div className="card">
        <b>Wear a look</b>
        <div className="row" style={{ marginTop: 8 }}>
          {CHARACTER_ASSETS.map((a) => (
            <button key={a.id} className={`chip ${character.appearance.modelId === a.id ? 'on' : ''}`}
              onClick={() => void update(character.id, (c) => { c.appearance.modelId = a.id; }, { kind: 'wardrobe', summary: `Changed look to "${a.look?.outfit}"` })}>
              {a.look?.outfit}
            </button>
          ))}
        </div>
        <p className="muted small">Each look is a complete Meshy 3D model (outfit + hair) of the same character. Single garments you design below are saved as designs; generating them as separate 3D pieces costs Meshy credits and needs approval.</p>
      </div>
      <div className="tabs" style={{ margin: '10px 0' }}>
        {(['design', 'wardrobe', 'outfits', 'stylist'] as const).map((t) => <button key={t} className={`chip ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
      </div>

      {tab === 'design' && (
        <div className="card">
          <label className="field"><span>Name</span><input type="text" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} placeholder="e.g. Silk evening blouse" /></label>
          <div className="row">
            <label className="field" style={{ flex: 1 }}><span>Category</span>
              <select value={g.category} onChange={(e) => setG({ ...g, category: e.target.value as GarmentCategory })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
            </label>
            <label className="field"><span>Colour</span><input type="color" value={g.color} onChange={(e) => setG({ ...g, color: e.target.value })} style={{ width: 56, height: 40 }} /></label>
          </div>
          <div className="row">
            <label className="field" style={{ flex: 1 }}><span>Material</span>
              <select value={g.material} onChange={(e) => setG({ ...g, material: e.target.value })}>{['cotton', 'linen', 'silk', 'wool', 'cashmere', 'denim', 'leather', 'knit', 'satin', 'technical'].map((m) => <option key={m}>{m}</option>)}</select>
            </label>
            <label className="field" style={{ flex: 1 }}><span>Fit</span>
              <select value={g.fit} onChange={(e) => setG({ ...g, fit: e.target.value })}>{['slim', 'regular', 'relaxed', 'oversized', 'tailored'].map((m) => <option key={m}>{m}</option>)}</select>
            </label>
            <label className="field" style={{ flex: 1 }}><span>Style</span>
              <select value={g.style} onChange={(e) => setG({ ...g, style: e.target.value })}>{['minimal', 'classic', 'romantic', 'sporty', 'bohemian', 'edgy', 'elegant', 'streetwear'].map((m) => <option key={m}>{m}</option>)}</select>
            </label>
          </div>
          <div className="row" style={{ margin: '6px 0' }}>
            {OCCASIONS.map((o) => { const on = g.occasion.includes(o); return <button key={o} className={`chip ${on ? 'on' : ''}`} onClick={() => setG({ ...g, occasion: on ? g.occasion.filter((x) => x !== o) : [...g.occasion, o] })}>{o}</button>; })}
          </div>
          <label className="field"><span>Description</span><textarea value={g.description} onChange={(e) => setG({ ...g, description: e.target.value })} placeholder="Details: neckline, sleeves, length, pattern…" /></label>
          <details className="small muted"><summary>Meshy production prompt</summary><p>{garmentPrompt({ ...g, id: '', createdAt: 0, status: 'design' })}</p></details>
          <button className="btn primary" style={{ marginTop: 10 }} onClick={saveGarment}>Save design to wardrobe</button>
        </div>
      )}

      {tab === 'wardrobe' && (
        <div className="card">
          {w.garments.length === 0 && <p className="muted">No garments yet. Design one first.</p>}
          {w.garments.map((x) => (
            <div key={x.id} className="list-item">
              <span className="swatch" style={{ background: x.color, flex: '0 0 34px' }} />
              <div className="body"><b>{x.name}</b><div className="muted small">{x.category} · {x.material} · {x.fit} · {x.occasion.join(', ')}</div></div>
              <div className="actions">
                <span className={`tag ${x.status === 'ready' ? 'ok' : 'off'}`}>{x.status === 'ready' ? '3D ready' : 'Design only'}</span>
                <button className="btn ghost" disabled title="Needs approval for Meshy credit spending">Generate 3D</button>
                <button className="btn danger" onClick={() => void update(character.id, (c) => { c.wardrobe.garments = c.wardrobe.garments.filter((y) => y.id !== x.id); c.wardrobe.outfits.forEach((o) => { o.garmentIds = o.garmentIds.filter((id) => id !== x.id); }); })}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'outfits' && (
        <>
          <div className="card">
            <b>New outfit</b>
            <div className="row" style={{ margin: '8px 0' }}>
              {w.garments.map((x) => { const on = sel.includes(x.id); return <button key={x.id} className={`chip ${on ? 'on' : ''}`} onClick={() => setSel(on ? sel.filter((i) => i !== x.id) : [...sel, x.id])}><span className="dot" style={{ background: x.color }} />{x.name}</button>; })}
              {!w.garments.length && <span className="muted small">Add garments first.</span>}
            </div>
            <div className="row">
              <input type="text" value={outfitName} onChange={(e) => setOutfitName(e.target.value)} placeholder="Outfit name" style={{ flex: 2 }} />
              <select value={occasion} onChange={(e) => setOccasion(e.target.value)} style={{ flex: 1 }}>{OCCASIONS.map((o) => <option key={o}>{o}</option>)}</select>
              <button className="btn primary" disabled={!sel.length} onClick={saveOutfit}>Save</button>
            </div>
          </div>
          <div className="card">
            {w.outfits.map((o) => (
              <div key={o.id} className="list-item">
                <div className="body"><b>{o.name}</b> {w.currentOutfitId === o.id && <span className="tag ok">Current</span>}
                  <div className="muted small">{o.occasion} · {o.garmentIds.map((id) => w.garments.find((x) => x.id === id)?.name).filter(Boolean).join(', ')}</div></div>
                <div className="actions">
                  <button className="btn ghost" onClick={() => void update(character.id, (c) => { c.wardrobe.currentOutfitId = o.id; }, { kind: 'wardrobe', summary: `Chose outfit "${o.name}"` })}>Set current</button>
                  <button className="btn danger" onClick={() => void update(character.id, (c) => { c.wardrobe.outfits = c.wardrobe.outfits.filter((x) => x.id !== o.id); })}>Delete</button>
                </div>
              </div>
            ))}
            {!w.outfits.length && <p className="muted">No outfits yet.</p>}
            <p className="muted small">"Current" is stored; it becomes visible on the 3D character once its garments are generated.</p>
          </div>
        </>
      )}

      {tab === 'stylist' && (
        <div className="card">
          <div className="row"><span className="muted small">Occasion</span>{OCCASIONS.map((o) => <button key={o} className={`chip ${occasion === o ? 'on' : ''}`} onClick={() => setOccasion(o)}>{o}</button>)}</div>
          <ul>{stylistSuggestions(w.garments, occasion).map((s) => <li key={s} style={{ margin: '8px 0' }}>{s}</li>)}</ul>
          <p className="muted small">Rule-based stylist (colour harmony, occasion, completeness). With Cloud AI it can also be asked in conversation on Home.</p>
        </div>
      )}
    </div>
  );
}
