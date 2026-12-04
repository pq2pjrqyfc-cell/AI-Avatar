/**
 * Navigation (spec §13, §19): a navigation grid built from object footprints,
 * A* path finding with 8-neighbour moves and line-of-sight path smoothing so
 * the character walks natural straight segments around furniture.
 */
export interface Rect { x: number; z: number; w: number; d: number; rot?: number } // centre, size (m), rotation (rad)
export interface Vec2 { x: number; z: number }

export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  readonly blocked: Uint8Array;
  constructor(readonly minX: number, readonly minZ: number, readonly width: number, readonly depth: number, readonly cell = 0.1) {
    this.cols = Math.ceil(width / cell);
    this.rows = Math.ceil(depth / cell);
    this.blocked = new Uint8Array(this.cols * this.rows);
  }

  static build(bounds: { minX: number; minZ: number; maxX: number; maxZ: number }, obstacles: Rect[], agentRadius = 0.25, cell = 0.1) {
    const g = new NavGrid(bounds.minX, bounds.minZ, bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ, cell);
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const p = g.center(c, r);
        const nearWall = p.x - bounds.minX < agentRadius || bounds.maxX - p.x < agentRadius || p.z - bounds.minZ < agentRadius || bounds.maxZ - p.z < agentRadius;
        if (nearWall || obstacles.some((o) => inRect(p, o, agentRadius))) g.blocked[r * g.cols + c] = 1;
      }
    }
    return g;
  }

  center(c: number, r: number): Vec2 {
    return { x: this.minX + (c + 0.5) * this.cell, z: this.minZ + (r + 0.5) * this.cell };
  }
  toCell(p: Vec2): [number, number] {
    return [
      Math.max(0, Math.min(this.cols - 1, Math.floor((p.x - this.minX) / this.cell))),
      Math.max(0, Math.min(this.rows - 1, Math.floor((p.z - this.minZ) / this.cell))),
    ];
  }
  isFree(c: number, r: number) {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows && !this.blocked[r * this.cols + c];
  }
  isFreePoint(p: Vec2) {
    const [c, r] = this.toCell(p);
    return this.isFree(c, r);
  }

  /** Nearest free cell to a point (BFS), used when a target is inside an obstacle. */
  nearestFree(p: Vec2): Vec2 | null {
    const [c0, r0] = this.toCell(p);
    if (this.isFree(c0, r0)) return this.center(c0, r0);
    for (let rad = 1; rad < Math.max(this.cols, this.rows); rad++) {
      let best: Vec2 | null = null, bd = Infinity;
      for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad || !this.isFree(c0 + dc, r0 + dr)) continue;
        const q = this.center(c0 + dc, r0 + dr);
        const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
        if (d < bd) { bd = d; best = q; }
      }
      if (best) return best;
    }
    return null;
  }

  lineOfSight(a: Vec2, b: Vec2): boolean {
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(dist / (this.cell * 0.5));
    for (let i = 0; i <= steps; i++) {
      const t = steps ? i / steps : 0;
      if (!this.isFreePoint({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })) return false;
    }
    return true;
  }

  findPath(start: Vec2, goal: Vec2): Vec2[] | null {
    const s = this.isFreePoint(start) ? start : this.nearestFree(start);
    const g = this.isFreePoint(goal) ? goal : this.nearestFree(goal);
    if (!s || !g) return null;
    const [sc, sr] = this.toCell(s);
    const [gc, gr] = this.toCell(g);
    const N = this.cols * this.rows;
    const gScore = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const open: number[] = [];
    const f = new Float32Array(N).fill(Infinity);
    const h = (i: number) => {
      const c = i % this.cols, r = (i / this.cols) | 0;
      const dx = Math.abs(c - gc), dz = Math.abs(r - gr);
      return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
    };
    const si = sr * this.cols + sc, gi = gr * this.cols + gc;
    gScore[si] = 0; f[si] = h(si); open.push(si);
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[bi]]) bi = i;
      const cur = open.splice(bi, 1)[0];
      if (cur === gi) break;
      closed[cur] = 1;
      const c = cur % this.cols, r = (cur / this.cols) | 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nc = c + dc, nr = r + dr;
        if (!this.isFree(nc, nr)) continue;
        if (dr && dc && (!this.isFree(c + dc, r) || !this.isFree(c, r + dr))) continue; // no corner cutting
        const ni = nr * this.cols + nc;
        if (closed[ni]) continue;
        const ng = gScore[cur] + (dr && dc ? Math.SQRT2 : 1);
        if (ng < gScore[ni]) {
          gScore[ni] = ng; came[ni] = cur; f[ni] = ng + h(ni);
          if (!open.includes(ni)) open.push(ni);
        }
      }
    }
    if (came[gi] === -1 && gi !== si) return null;
    const cells: Vec2[] = [];
    for (let i = gi; i !== -1; i = came[i]) cells.push(this.center(i % this.cols, (i / this.cols) | 0));
    cells.reverse();
    cells[0] = s;
    cells[cells.length - 1] = g;
    return this.smooth(cells);
  }

  smooth(path: Vec2[]): Vec2[] {
    if (path.length <= 2) return path;
    const out = [path[0]];
    let anchor = 0;
    for (let i = 2; i < path.length; i++) {
      if (!this.lineOfSight(path[anchor], path[i])) {
        out.push(path[i - 1]);
        anchor = i - 1;
      }
    }
    out.push(path[path.length - 1]);
    return out;
  }
}

export function inRect(p: Vec2, o: Rect, pad = 0): boolean {
  const rot = o.rot ?? 0;
  const dx = p.x - o.x, dz = p.z - o.z;
  const c = Math.cos(-rot), s = Math.sin(-rot);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) <= o.w / 2 + pad && Math.abs(lz) <= o.d / 2 + pad;
}

export function pathLength(p: Vec2[]): number {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z);
  return s;
}
