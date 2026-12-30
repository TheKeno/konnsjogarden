// Where one can walk. Used by the page and by kontroll.mjs, so the check tests the same rules as the page.
export class Gang {
  // the ground is split in grids: fine ones round the buildings, a coarse one over the rest. The first that covers a place counts
  constructor(meta, buf) { this.meta = meta; this.g = meta.gang; let o = 0; this.nat = meta.gang.nat.map(g => { const n = g.nx * g.ny * g.k, f = new Int16Array(buf, o, n), h = new Uint8Array(buf, o + n * 2, n); o += n * 3 + n % 2; return { ...g, f, h }; }); this.doors = meta.dorrar.map(d => ({ ...d, v: d.start ? d.open : 0, mal: d.start ? d.open : 0 })); }
  cell(x, z) { for (const g of this.nat) { const i = Math.floor((x - g.x0) / g.c), j = Math.floor((-z - g.y0) / g.c); if (i >= 0 && j >= 0 && i < g.nx && j < g.ny) return { g, c: (i * g.ny + j) * g.k }; } return null; }
  // the floor nearest to height y, at most one step up or down
  at(x, z, y, max = this.g.steg) { const q = this.cell(x, z); if (!q) return null; const { g, c } = q; let best = null; for (let k = 0; k < g.k; k++) { const v = g.f[c + k]; if (v === -32768) continue; const d = Math.abs(v / 1000 - y); if (d <= max + .001 && (!best || d < best.d)) best = { y: v / 1000, rum: g.h[c + k] / 100, d }; } return best; }
  leaf(d) { const a = (d.shut + d.v) * Math.PI / 180; return [d.p[0], d.p[2], d.p[0] + Math.cos(a) * d.w * d.side, d.p[2] - Math.sin(a) * d.w * d.side]; }
  doorDist(d, x, z) { const [ax, az, bx, bz] = this.leaf(d), ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz))); return Math.hypot(x - ax - ux * t, z - az - uz * t); }
  blocked(x0, z0, x1, z1, y) { return this.doors.some(d => Math.abs(d.v) < 45 && y > d.p[1] - .6 && y < d.p[1] + 1.2 && this.doorDist(d, x1, z1) < .20 && this.doorDist(d, x1, z1) < this.doorDist(d, x0, z0)); }
  // a climb through a door that sits high: close to one end, on the way to the other, door open. Gives the far end
  climb(p, dx, dz) { const n = Math.hypot(dx, dz); if (!n) return null; for (const l of this.meta.kliv || []) if (Math.abs(this.doors[l.dorr].v) > 45) for (const [a, b] of [[l.a, l.b], [l.b, l.a]]) { const u = b[0] - a[0], w = b[2] - a[2], m = Math.hypot(u, w); if (Math.abs(p.y - a[1]) < .35 && Math.hypot(p.x - a[0], p.z - a[2]) < .50 && (dx * u + dz * w) / (n * m) > .6) return b; } return null; }
  // moves p {x,y,z} by dx, dz with sliding along walls
  go(p, dx, dz) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .04)); dx /= n; dz /= n;
    for (let s = 0; s < n; s++) for (const [a, b] of [[dx, dz], [dx, 0], [0, dz]]) {
      if (!a && !b) continue; const f = this.at(p.x + a, p.z + b, p.y); if (f && !this.blocked(p.x, p.z, p.x + a, p.z + b, p.y)) { p.x += a; p.z += b; p.y = f.y; p.rum = f.rum; break; }
    }
    return p;
  }
}
// a room is a box in its building's own coords
export const iRum = (r, x, z) => { const dx = x - r.o[0], dy = -z - r.o[1], a = r.o[2] * dx + r.o[3] * dy, b = r.o[2] * dy - r.o[3] * dx; return a > r.b[0] && a < r.b[1] && b > r.b[2] && b < r.b[3]; };
export const ut = (r, a, b) => [r.o[0] + r.o[2] * a - r.o[3] * b, -(r.o[1] + r.o[3] * a + r.o[2] * b)];
export function rumVid(meta, x, y, z) { let b = null; for (const r of meta.rum) if (y > r.y - .35 && y < r.y + (r.namn.includes('förrådet') ? 1.6 : .75) && iRum(r, x, z)) { const a = (r.b[1] - r.b[0]) * (r.b[3] - r.b[2]); if (!b || a < b.a) b = { a, r }; } return b && b.r; }
