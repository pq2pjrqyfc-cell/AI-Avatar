/**
 * World (spec §12, §13, §25): the room plan with the real navigation grid,
 * every interactive object with its actions, and the interior catalogue.
 */
import { useMemo } from 'react';
import { useApp } from '../state/store';
import { ROOMS, obstacles, type WorldObject } from '../engines/world/rooms';
import { NavGrid } from '../engines/world/navigation';
import { queueWorldAction } from './pendingAction';

export default function WorldView() {
  const setTab = useApp((s) => s.setTab);
  const room = ROOMS[0];
  const { minX, minZ, maxX, maxZ } = room.bounds;
  const grid = useMemo(() => NavGrid.build(room.bounds, obstacles(room), 0.28, 0.2), [room]);
  const act = (o: WorldObject, label: string) => { queueWorldAction(o, label); setTab('home'); };
  return (
    <div className="page">
      <h2>World</h2>
      <div className="card">
        <div className="row spread"><b>{room.name}</b><span className="muted small">{(maxX - minX).toFixed(1)} × {(maxZ - minZ).toFixed(1)} m · {room.objects.length} objects</span></div>
        <svg className="map" viewBox={`${minX - 0.2} ${minZ - 0.2} ${maxX - minX + 0.4} ${maxZ - minZ + 0.4}`} role="img" aria-label="Room plan">
          <rect x={minX} y={minZ} width={maxX - minX} height={maxZ - minZ} fill="#1d1836" stroke="#5a4fa0" strokeWidth={0.04} />
          {Array.from({ length: grid.rows }, (_, r) => Array.from({ length: grid.cols }, (_, c) => {
            if (grid.isFree(c, r)) return null;
            const p = grid.center(c, r);
            return <rect key={`${c}-${r}`} x={p.x - 0.1} y={p.z - 0.1} width={0.2} height={0.2} fill="rgba(255,107,138,.08)" />;
          }))}
          {room.objects.map((o) => (
            <g key={o.id} transform={`translate(${o.footprint.x} ${o.footprint.z}) rotate(${-((o.footprint.rot ?? 0) * 180) / Math.PI})`} style={{ cursor: 'pointer' }} onClick={() => act(o, o.actions[0])}>
              <rect x={-o.footprint.w / 2} y={-o.footprint.d / 2} width={o.footprint.w} height={Math.max(0.05, o.footprint.d)} rx={0.05} fill={o.color} opacity={0.85} />
              <text y={0.06} fontSize={0.17} textAnchor="middle" fill="#fff" transform={`rotate(${((o.footprint.rot ?? 0) * 180) / Math.PI})`}>{o.name}</text>
            </g>
          ))}
          {room.objects.flatMap((o) => o.seats ?? []).map((s) => <circle key={s.id} cx={s.position.x} cy={s.position.z} r={0.06} fill="#5fd3a5" />)}
          <circle cx={room.spawn.x} cy={room.spawn.z} r={0.09} fill="#8b6cff" />
          <text x={maxX - 0.1} y={maxZ + 0.15} fontSize={0.14} textAnchor="end" fill="#a49cc4">camera side</text>
        </svg>
        <p className="muted small">Purple: start position · green: seats · red tint: blocked for walking (furniture + clearance). Tap an object to send the character there.</p>
      </div>
      <div className="card">
        <b>Objects & actions</b>
        {room.objects.map((o) => (
          <div key={o.id} className="list-item">
            <div className="body"><b style={{ textTransform: 'capitalize' }}>{o.name}</b><div className="muted small">{o.seats?.length ? `${o.seats.length} seat(s) · ` : ''}{o.assetId ? 'Meshy asset' : 'Procedural placeholder – Meshy asset pending'}</div></div>
            <div className="actions">{o.actions.filter((a) => a !== 'Stand up').map((a) => <button key={a} className="btn ghost" onClick={() => act(o, a)}>{a}</button>)}</div>
          </div>
        ))}
      </div>
      <div className="card">
        <b>Interior shop</b>
        <p className="muted small">The catalogue, placement editor and additional rooms (bedroom, office, studio) are designed in the architecture but not built yet. Furniture will be generated with Meshy once credit spending is approved; there is no real-money shop and nothing can be bought.</p>
      </div>
    </div>
  );
}
