import type { Match } from '../sim/Match';

/** Top-down minimap generated from the same map data (north-up). */
export class Minimap {
  readonly canvas: HTMLCanvasElement;
  private bg: HTMLCanvasElement;
  private scale: number;
  private readonly size = 220;

  constructor(private readonly match: Match) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = this.size;
    this.canvas.className = 'minimap';
    const b = match.map.bounds;
    this.scale = this.size / Math.max(b.x1 - b.x0, b.z1 - b.z0);
    this.bg = document.createElement('canvas');
    this.bg.width = this.bg.height = this.size;
    const g = this.bg.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = 'rgba(11,20,32,0.85)';
    g.fillRect(0, 0, this.size, this.size);
    const def = match.opts.map;
    // walkable area = cells that are not walls
    const cs = def.cell * this.scale;
    def.grid.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '#' || ch === 'q') continue;
        g.fillStyle = ch === '.' || ch === 'd' || ch === '/' ? 'rgba(239,235,228,0.22)' : 'rgba(239,235,228,0.45)';
        g.fillRect(c * cs, r * cs, cs + 0.5, cs + 0.5);
      }
    });
    for (const s of def.sites) {
      const [x0, y0] = this.toPx(s.min[0], s.min[2]);
      const [x1, y1] = this.toPx(s.max[0], s.max[2]);
      g.fillStyle = 'rgba(255,181,71,0.18)';
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      g.fillStyle = '#FFB547';
      g.font = 'bold 16px Oswald, Arial Narrow, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(s.id, (x0 + x1) / 2, (y0 + y1) / 2);
    }
  }

  toPx(x: number, z: number): [number, number] {
    const b = this.match.map.bounds;
    return [(x - b.x0) * this.scale, (z - b.z0) * this.scale];
  }

  draw(viewYaw: number): void {
    const g = this.canvas.getContext('2d');
    if (!g) return;
    const m = this.match;
    const p = m.player;
    g.clearRect(0, 0, this.size, this.size);
    g.drawImage(this.bg, 0, 0);
    // Closed doors
    for (const d of m.doors.list) {
      if (!d.closed) continue;
      const [x0, y0] = this.toPx(d.solid.minX, d.solid.minZ);
      const [x1, y1] = this.toPx(d.solid.maxX, d.solid.maxZ);
      g.fillStyle = '#FFB547';
      g.fillRect(x0, y0 - 1, Math.max(2, x1 - x0), Math.max(2, y1 - y0) + 2);
    }
    const team = p?.team ?? 0;
    const c = m.charge.planted ?? m.charge.dropped;
    if (c) {
      const [x, y] = this.toPx(c.x, c.z);
      g.fillStyle = m.charge.planted ? '#FF3B30' : '#FFB547';
      g.fillRect(x - 4, y - 4, 8, 8);
    }
    for (const a of m.actors) {
      if (!a.alive) continue;
      const ally = a.team === team;
      if (!ally && !m.visibleTo[team].has(a.id)) continue;
      const [x, y] = this.toPx(a.body.x, a.body.z);
      const col = a.team === m.rsm.attackers ? '#FF5A4E' : '#2EC4B6';
      g.fillStyle = col;
      g.strokeStyle = ally ? '#EFEBE4' : '#0B1420';
      g.lineWidth = a === p ? 2 : 1;
      g.beginPath();
      g.arc(x, y, a === p ? 5 : 4, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      if (a.hasCharge && ally) {
        g.fillStyle = '#FFB547';
        g.fillRect(x + 3, y - 7, 4, 4);
      }
      if (ally) {
        const yaw = a === p ? viewYaw : a.yaw;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - Math.sin(yaw) * 10, y - Math.cos(yaw) * 10);
        g.stroke();
      }
    }
  }
}
