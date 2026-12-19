// Renderer: a hand-rolled perspective painter on 2D canvas. Terrain is a
// projected heightfield mesh drawn far-to-near; the aircraft, rings, trees,
// houses and clouds are sorted into the same depth pass so the world reads
// as one place. No library, no assets, everything drawn from code.

import { terrainHeight, riverCenterX, isWater, hash2, clamp, lerp, RUNWAY } from './world.js';
import { headingDeg, wrapAngle } from './flight.js';

export function makeCamera(plane, mode) {
  const back = mode === 'cockpit' ? 0 : 34;
  const up = mode === 'cockpit' ? 2.2 : 10.5;
  return {
    x: plane.x - Math.sin(plane.heading) * back,
    y: plane.y + up,
    z: plane.z - Math.cos(plane.heading) * back,
    heading: plane.heading, pitch: plane.pitch * 0.72 - 0.045, bank: plane.bank * 0.55,
  };
}

// World point -> screen point (or null behind the camera). f = focal length.
export function project(cam, W, H, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const sh = Math.sin(-cam.heading), ch = Math.cos(-cam.heading);
  let fwd = dx * Math.sin(cam.heading) + dz * Math.cos(cam.heading);
  let side = dx * Math.cos(cam.heading) - dz * Math.sin(cam.heading);
  const sp = Math.sin(-cam.pitch), cp = Math.cos(-cam.pitch);
  const up = dy * cp - fwd * sp;
  fwd = dy * sp + fwd * cp;
  if (fwd < 6) return null;
  const f = H * 1.12;
  let sx = W / 2 + side / fwd * f;
  let sy = H / 2 - up / fwd * f;
  const cb = Math.cos(-cam.bank), sb = Math.sin(-cam.bank);
  const ox = sx - W / 2, oy = sy - H / 2;
  sx = W / 2 + ox * cb - oy * sb;
  sy = H / 2 + ox * sb + oy * cb;
  return { x: sx, y: sy, d: fwd, s: f / fwd };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

export function drawSky(ctx, W, H, cam, palette, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, palette[0]); g.addColorStop(0.55, palette[1]); g.addColorStop(1, palette[3]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Sun, placed by heading so it wheels around as you turn.
  const sunAz = wrapAngle(2.35 - cam.heading);
  if (Math.abs(sunAz) < 1.5) {
    const sx = W / 2 + Math.tan(sunAz) * H * 1.12;
    const sy = H * (palette[0] === '#3a3f7d' ? 0.46 : 0.2) + cam.pitch * H;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
    glow.addColorStop(0, palette[2]); glow.addColorStop(0.18, 'rgba(255,240,200,.75)');
    glow.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = glow; ctx.fillRect(sx - 200, sy - 200, 400, 400);
    ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.arc(sx, sy, 30, 0, 7); ctx.fill();
  }
  // Far mountain silhouettes, two parallax ridges.
  for (const [amp, base, col, seed] of [[46, 0.52, 'rgba(90,120,165,.45)', 3], [30, 0.56, 'rgba(70,105,140,.55)', 9]]) {
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 16) {
      const a = cam.heading + (x / W - 0.5) * 1.7;
      const y = H * base - Math.abs(Math.sin(a * 3 + seed)) * amp
        - Math.abs(Math.sin(a * 7.3 + seed * 2)) * amp * 0.5 + cam.pitch * H * 0.9;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  }
}

const FIELD = ['#7fae4e', '#93bc57', '#6d9c46', '#a8c464', '#c9b96a', '#86a852'];
function groundColor(x, z, h) {
  if (h < 1.5) return '#2e7fb8';                                   // sea
  const river = Math.abs(x - riverCenterX(z));
  if (river < 62) return '#3a93c4';                                // river
  if (h > 330) return '#8d97a3';                                   // bare rock
  if (h > 255) return '#7d8f63';
  const cell = hash2(Math.floor(x / 340), Math.floor(z / 340));
  if (h < 60 && cell > 0.42) return FIELD[Math.floor(cell * 997) % FIELD.length];
  return cell > 0.5 ? '#5f9c4a' : '#549145';
}

export function drawTerrain(ctx, W, H, cam, fog) {
  const rows = 46, cols = 42;
  const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
  const grid = [];
  for (let r = 0; r <= rows; r++) {
    const dist = 24 + Math.pow(r / rows, 1.5) * 6800;
    const row = [];
    for (let c = 0; c <= cols; c++) {
      const side = (c / cols - 0.5) * (1100 + dist * 2.1);
      const wx = cam.x + sh * dist + ch * side;
      const wz = cam.z + ch * dist - sh * side;
      row.push({ wx, wz, p: project(cam, W, H, wx, terrainHeight(wx, wz), wz) });
    }
    grid.push(row);
  }
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = 0; c < cols; c++) {
      const a = grid[r][c], b = grid[r][c + 1], d = grid[r + 1][c + 1], e = grid[r + 1][c];
      if (!a.p || !b.p || !d.p || !e.p) continue;
      const mx = (a.wx + d.wx) / 2, mz = (a.wz + d.wz) / 2;
      const h = terrainHeight(mx, mz);
      let col = groundColor(mx, mz, h);
      const shade = clamp(0.9 + (terrainHeight(mx + 90, mz) - h) / 170, 0.74, 1.1);
      col = shadeColor(col, shade);
      const fogAmt = clamp((a.p.d - 2600) / 4600, 0, 0.82);
      if (fogAmt > 0) col = mixColor(col, fog, fogAmt);
      poly(ctx, [a.p, b.p, d.p, e.p], col);
    }
  }
}

function shadeColor(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * f, 0, 255), g = clamp(((n >> 8) & 255) * f, 0, 255), b = clamp((n & 255) * f, 0, 255);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
function mixColor(hex, other, t) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(other.slice(1), 16);
  const r = lerp((a >> 16) & 255, (b >> 16) & 255, t), g = lerp((a >> 8) & 255, (b >> 8) & 255, t), bl = lerp(a & 255, b & 255, t);
  return `rgb(${r | 0},${g | 0},${bl | 0})`;
}

export function drawRunway(ctx, W, H, cam) {
  const hw = RUNWAY.halfWidth, hl = RUNWAY.halfLength, y = 6.4;
  for (let z = -hl; z < hl; z += 60) {
    quad(ctx, W, H, cam, -hw - 7, z, hw + 7, z + 60, y - 0.25, '#8a7a5a');
    quad(ctx, W, H, cam, -hw, z, hw, z + 60, y, '#3c4148');
    quad(ctx, W, H, cam, -hw, z, -hw + 1.6, z + 60, y + 0.12, '#f5f2e4');
    quad(ctx, W, H, cam, hw - 1.6, z, hw, z + 60, y + 0.12, '#f5f2e4');
  }
  // Threshold piano keys, centreline dashes, edge lights, big 36 numerals feel.
  for (let i = 0; i < 16; i++) {
    const z = -hl + 30 + i * 52;
    quad(ctx, W, H, cam, -2.2, z, 2.2, z + 26, y + 0.15, '#f5f2e4');
  }
  for (const zz of [-hl + 8, hl - 44]) {
    for (let i = 0; i < 6; i++) quad(ctx, W, H, cam, -hw + 4 + i * 8, zz, -hw + 8 + i * 8, zz + 36, y + 0.15, '#ffffff');
  }
  for (let i = 0; i <= 14; i++) {
    const z = -hl + i * (hl * 2 / 14);
    for (const x of [-hw - 3, hw + 3]) {
      const p = project(cam, W, H, x, y + 1.6, z);
      if (p) { ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 1.1, 1, 5), 0, 7); ctx.fill(); }
    }
  }
  // Windsock and the little terminal with a lantern tower.
  drawBuilding(ctx, W, H, cam, 175, 6, -30, 64, 20, 44, '#e8dcc4', '#b3542e');
  drawBuilding(ctx, W, H, cam, 228, 6, 55, 18, 52, 18, '#f3ead8', '#37506e');
  const sock = project(cam, W, H, 70, 22, -300);
  if (sock) {
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = clamp(sock.s * 0.5, 1, 4);
    ctx.beginPath(); ctx.moveTo(sock.x, sock.y + sock.s * 14); ctx.lineTo(sock.x, sock.y); ctx.stroke();
    ctx.fillStyle = '#f2792f';
    ctx.beginPath(); ctx.moveTo(sock.x, sock.y);
    ctx.lineTo(sock.x + sock.s * 11, sock.y + sock.s * 2.4);
    ctx.lineTo(sock.x, sock.y + sock.s * 4.6); ctx.closePath(); ctx.fill();
  }
}

function quad(ctx, W, H, cam, x1, z1, x2, z2, y, col) {
  const pts = [[x1, z1], [x2, z1], [x2, z2], [x1, z2]].map(([x, z]) => project(cam, W, H, x, y, z));
  if (pts.every(Boolean)) poly(ctx, pts, col);
}

function drawBuilding(ctx, W, H, cam, x, y, z, w, h, d, wall, roof) {
  const c = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  const base = c.map(([dx, dz]) => project(cam, W, H, x + dx, y, z + dz));
  const top = c.map(([dx, dz]) => project(cam, W, H, x + dx, y + h, z + dz));
  if (base.some((p) => !p) || top.some((p) => !p)) return;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    poly(ctx, [base[i], base[j], top[j], top[i]], shadeColor(wall, 0.72 + i * 0.11));
  }
  poly(ctx, top, roof);
  const win = project(cam, W, H, x, y + h * 0.55, z - d / 2 - 0.5);
  if (win) { ctx.fillStyle = '#ffe9a8'; ctx.fillRect(win.x - win.s * 6, win.y - win.s * 3, win.s * 12, win.s * 6); }
}

// Trees, houses and harbour lanterns scattered on a deterministic lattice.
export function drawProps(ctx, W, H, cam, t) {
  const cell = 260, range = 7;
  const cx = Math.floor(cam.x / cell), cz = Math.floor(cam.z / cell);
  const items = [];
  for (let ix = cx - range; ix <= cx + range; ix++) {
    for (let iz = cz - range; iz <= cz + range; iz++) {
      const h1 = hash2(ix, iz), h2 = hash2(ix * 3 + 1, iz * 5 + 2);
      if (h1 < 0.34) continue;
      const x = ix * cell + h2 * cell, z = iz * cell + hash2(iz, ix) * cell;
      if (Math.abs(x) < 130 && Math.abs(z) < 560) continue;      // keep strip clear
      const y = terrainHeight(x, z);
      if (y < 2 || y > 300 || isWater(x, z)) continue;
      const p = project(cam, W, H, x, y, z);
      if (!p || p.d > 4200) continue;
      items.push({ p, x, y, z, h1, h2 });
    }
  }
  items.sort((a, b) => b.p.d - a.p.d);
  for (const it of items) {
    const s = it.p.s;
    if (it.h1 > 0.93) {                                          // cottage
      drawBuilding(ctx, W, H, cam, it.x, it.y, it.z, 26, 15, 22,
        it.h2 > 0.5 ? '#f0e2c8' : '#e6d3e8', it.h2 > 0.5 ? '#a84a32' : '#37506e');
    } else {                                                     // pine / round tree
      const th = (15 + it.h2 * 13) * s;
      ctx.strokeStyle = '#5d4226'; ctx.lineWidth = clamp(s * 1.1, 1, 6);
      ctx.beginPath(); ctx.moveTo(it.p.x, it.p.y); ctx.lineTo(it.p.x, it.p.y - th * 0.4); ctx.stroke();
      ctx.fillStyle = it.h2 > 0.45 ? '#2e6b34' : '#3d7f3a';
      ctx.beginPath();
      ctx.moveTo(it.p.x, it.p.y - th);
      ctx.lineTo(it.p.x - th * 0.34, it.p.y - th * 0.32);
      ctx.lineTo(it.p.x + th * 0.34, it.p.y - th * 0.32);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.14)';
      ctx.beginPath();
      ctx.moveTo(it.p.x, it.p.y - th);
      ctx.lineTo(it.p.x, it.p.y - th * 0.32);
      ctx.lineTo(it.p.x + th * 0.34, it.p.y - th * 0.32);
      ctx.closePath(); ctx.fill();
    }
  }
}

export function drawClouds(ctx, W, H, cam, t) {
  for (let i = 0; i < 26; i++) {
    const a = hash2(i, 77) * Math.PI * 2, rad = 1400 + hash2(i, 78) * 4200;
    const x = cam.x + Math.sin(a) * rad + Math.sin(t * 0.01 + i) * 60;
    const z = cam.z + Math.cos(a) * rad;
    const y = 620 + hash2(i, 79) * 380;
    const p = project(cam, W, H, x, y, z);
    if (!p) continue;
    const w = p.s * (190 + hash2(i, 80) * 170);
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    for (const [ox, oy, r] of [[0, 0, 0.5], [-0.42, 0.1, 0.36], [0.42, 0.08, 0.38], [0.1, -0.16, 0.34]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * w * 0.4, r * w, r * w * 0.42, 0, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,205,225,.35)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + w * 0.13, w * 0.52, w * 0.1, 0, 0, 7); ctx.fill();
  }
}

// Courier rings: the next one burns gold with a beacon, later ones wait pale.
export function drawRings(ctx, W, H, cam, rings, next, t) {
  const sorted = rings.map((r, i) => ({ r, i })).sort((a, b) =>
    Math.hypot(b.r.x - cam.x, b.r.z - cam.z) - Math.hypot(a.r.x - cam.x, a.r.z - cam.z));
  for (const { r, i } of sorted) {
    if (i < next) continue;
    const active = i === next;
    const pts = [];
    for (let k = 0; k < 28; k++) {
      const a = k / 28 * Math.PI * 2;
      const lx = Math.cos(a) * r.r, ly = Math.sin(a) * r.r;
      const wx = r.x + lx * Math.cos(r.heading), wz = r.z - lx * Math.sin(r.heading);
      pts.push(project(cam, W, H, wx, r.y + ly, wz));
    }
    if (pts.some((p) => !p)) continue;
    const pulse = active ? 1 + Math.sin(t * 4) * 0.16 : 1;
    ctx.beginPath();
    pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.strokeStyle = active ? 'rgba(255,190,60,.35)' : 'rgba(190,230,255,.20)';
    ctx.lineWidth = clamp(pts[0].s * 7 * pulse, 2, 26); ctx.stroke();
    ctx.strokeStyle = active ? '#ffbe3c' : 'rgba(210,240,255,.75)';
    ctx.lineWidth = clamp(pts[0].s * 2.6 * pulse, 1.2, 9); ctx.stroke();
    // Lantern beads around the hoop.
    for (let k = 0; k < 8; k++) {
      const p = pts[k * 3 + (active ? Math.floor(t * 3) % 3 : 0)];
      ctx.fillStyle = active ? '#fff0b8' : '#dff4ff';
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 2.2, 1, 6), 0, 7); ctx.fill();
    }
    if (active) {
      const c = project(cam, W, H, r.x, r.y, r.z);
      const top = project(cam, W, H, r.x, r.y + 900, r.z);
      if (c && top) {
        const g = ctx.createLinearGradient(0, top.y, 0, c.y);
        g.addColorStop(0, 'rgba(255,190,60,0)'); g.addColorStop(1, 'rgba(255,190,60,.22)');
        ctx.fillStyle = g;
        ctx.fillRect(c.x - clamp(c.s * 1.6, 1, 7), top.y, clamp(c.s * 3.2, 2, 14), c.y - top.y);
      }
    }
  }
}
