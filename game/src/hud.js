// Instruments and HUD: altitude / speed / heading tapes, a compass ribbon,
// round gauges that look flown, mission card, fuel and damage bars, minimap
// with the course and home strip, and the off-screen ring pointer.

import { clamp, terrainHeight, riverCenterX } from './world.js';
import { headingDeg, wrapAngle } from './flight.js';

const INK = '#eafff2', DIM = 'rgba(234,255,242,.62)', GOLD = '#ffbe3c';

export function drawHud(ctx, W, H, p, game) {
  ctx.save();
  ctx.font = '700 15px Trebuchet MS, sans-serif';
  tape(ctx, 26, H * 0.30, 150, 'ALT', Math.round(p.y * 3.281), 'ft', 100);
  tape(ctx, W - 176, H * 0.30, 150, 'SPEED', Math.round(p.speed * 1.944), 'kt', 10);
  compass(ctx, W, p);
  gauges(ctx, W, H, p);
  missionCard(ctx, W, game);
  bars(ctx, H, p);
  minimap(ctx, W, H, p, game);
  ringPointer(ctx, W, H, p, game);
  if (p.stall > 0.4 && p.airborne) warn(ctx, W, H, 'STALL — nose down, add power');
  else if (p.fuel < 18 && p.airborne) warn(ctx, W, H, 'LOW FUEL — head home');
  else if (p.damage > 65) warn(ctx, W, H, 'AIRFRAME HURTING — land gently');
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,24,38,.58)';
  ctx.strokeStyle = 'rgba(160,230,200,.45)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
}

function tape(ctx, x, y, w, label, value, unit, step) {
  const h = 210;
  panel(ctx, x, y, w, h);
  ctx.fillStyle = DIM; ctx.textAlign = 'center';
  ctx.font = '700 12px Trebuchet MS, sans-serif';
  ctx.fillText(label, x + w / 2, y + 22);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 6, y + 30, w - 12, h - 78); ctx.clip();
  ctx.font = '600 14px Trebuchet MS, sans-serif';
  for (let v = Math.floor((value - step * 4) / step) * step; v < value + step * 4.5; v += step) {
    if (v < 0) continue;
    const yy = y + h / 2 - (v - value) / step * 26;
    ctx.fillStyle = DIM;
    ctx.fillRect(x + 14, yy - 1, 16, 2); ctx.fillRect(x + w - 30, yy - 1, 16, 2);
    ctx.fillText(String(v), x + w / 2, yy + 5);
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(255,190,60,.92)';
  ctx.beginPath(); ctx.roundRect(x + 18, y + h / 2 - 17, w - 36, 34, 8); ctx.fill();
  ctx.fillStyle = '#241203'; ctx.font = '800 21px Trebuchet MS, sans-serif';
  ctx.fillText(`${value} ${unit}`, x + w / 2, y + h / 2 + 7);
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(x + 4, y + h / 2); ctx.lineTo(x + 16, y + h / 2 - 7); ctx.lineTo(x + 16, y + h / 2 + 7);
  ctx.closePath(); ctx.fill();
}

function compass(ctx, W, p) {
  const w = 460, x = W / 2 - w / 2, y = 18, h = 52;
  panel(ctx, x, y, w, h);
  const hdg = headingDeg(p);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 8, y + 6, w - 16, h - 12); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const xx = W / 2 + (d - (hdg % 5)) * 3.1;
    const cardinal = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[deg];
    ctx.fillStyle = cardinal ? GOLD : DIM;
    ctx.fillRect(xx - 1, y + h - 16, 2, cardinal ? 12 : 7);
    if (cardinal || deg % 30 === 0) {
      ctx.font = cardinal ? '800 19px Trebuchet MS, sans-serif' : '600 13px Trebuchet MS, sans-serif';
      ctx.fillText(cardinal || String(deg / 10), xx, y + 26);
    }
  }
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 9, y + h - 2); ctx.lineTo(W / 2 + 9, y + h - 2); ctx.lineTo(W / 2, y + h - 14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = INK; ctx.font = '800 15px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, y + h + 20);
}

function gauge(ctx, cx, cy, r, label, frac, text, danger) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.fillStyle = 'rgba(12,20,30,.85)'; ctx.fill();
  ctx.strokeStyle = danger ? '#ff6a5e' : 'rgba(255,214,140,.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.strokeStyle = DIM; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
    ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffb03a'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10)); ctx.stroke();
  ctx.fillStyle = '#e8e8e8'; ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, 7); ctx.fill();
  ctx.fillStyle = DIM; ctx.font = '700 10.5px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.fillStyle = INK; ctx.font = '800 14px Trebuchet MS, sans-serif';
  ctx.fillText(text, cx, cy + r * 0.52 + 16);
}

function gauges(ctx, W, H, p) {
  const y = H - 74, r = 52;
  gauge(ctx, W / 2 - 178, y, r, 'THROTTLE', p.throttle, `${Math.round(p.throttle * 100)}%`, false);
  // Attitude ball in the middle.
  const cx = W / 2, cy = y;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-p.bank);
  ctx.fillStyle = '#3d7ac2'; ctx.fillRect(-r - 8, -r - 8 + p.pitch * 64, (r + 8) * 2, r + 8);
  ctx.fillStyle = '#7a5a34'; ctx.fillRect(-r - 8, p.pitch * 64, (r + 8) * 2, r + 8);
  ctx.fillStyle = '#fff'; ctx.fillRect(-r, p.pitch * 64 - 1.4, r * 2, 2.8);
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.strokeStyle = 'rgba(255,214,140,.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 10, cy); ctx.lineTo(cx, cy + 7);
  ctx.lineTo(cx + 10, cy); ctx.lineTo(cx + 30, cy); ctx.stroke();
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, 7); ctx.fill();
  gauge(ctx, W / 2 + 178, y, r, 'FUEL', p.fuel / 100, `${Math.round(p.fuel)}%`, p.fuel < 18);
  // Gear / flap lamps.
  lamp(ctx, W / 2 - 86, H - 34, 'GEAR', p.gear ? '#3dff7a' : '#5a6a72');
  lamp(ctx, W / 2 + 86, H - 34, `FLAP ${p.flaps}`, p.flaps ? GOLD : '#5a6a72');
}
function lamp(ctx, x, y, label, col) {
  ctx.fillStyle = 'rgba(10,24,38,.7)';
  ctx.beginPath(); ctx.roundRect(x - 44, y - 13, 88, 26, 8); ctx.fill();
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x - 28, y, 6, 0, 7); ctx.fill();
  ctx.fillStyle = INK; ctx.font = '700 12px Trebuchet MS, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x - 16, y + 4);
}

function missionCard(ctx, W, game) {
  const w = 300, x = 22, y = 18;
  panel(ctx, x, y, w, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD; ctx.font = '800 16px Trebuchet MS, sans-serif';
  ctx.fillText(game.sortie.name.toUpperCase(), x + 16, y + 28);
  ctx.fillStyle = INK; ctx.font = '600 15px Trebuchet MS, sans-serif';
  const goal = game.next < game.sortie.rings.length
    ? `Ring ${game.next + 1} of ${game.sortie.rings.length} — ${Math.round(game.ringDist)} m`
    : 'All rings done — land on the home strip';
  ctx.fillText(goal, x + 16, y + 54);
  ctx.fillStyle = DIM; ctx.font = '600 14px Trebuchet MS, sans-serif';
  const mm = String(Math.floor(game.time / 60)).padStart(2, '0');
  const ss = String(Math.floor(game.time % 60)).padStart(2, '0');
  ctx.fillText(`Score ${game.score}   Time ${mm}:${ss}   Combo x${game.combo}`, x + 16, y + 80);
  // Ring pips.
  game.sortie.rings.forEach((_, i) => {
    ctx.fillStyle = i < game.next ? '#3dff7a' : i === game.next ? GOLD : 'rgba(255,255,255,.3)';
    ctx.beginPath(); ctx.arc(x + 22 + i * 24, y + 94, 6, 0, 7); ctx.fill();
  });
}

function bars(ctx, H, p) {
  const x = 22, y = H - 96;
  panel(ctx, x, y, 230, 74);
  bar(ctx, x + 14, y + 16, 202, 'FUEL', p.fuel / 100, p.fuel < 18 ? '#ff6a5e' : '#ffb03a');
  bar(ctx, x + 14, y + 44, 202, 'HULL', 1 - p.damage / 100, p.damage > 65 ? '#ff6a5e' : '#3dff7a');
}
function bar(ctx, x, y, w, label, frac, col) {
  ctx.fillStyle = DIM; ctx.font = '700 11px Trebuchet MS, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 4);
  ctx.fillStyle = 'rgba(255,255,255,.16)';
  ctx.beginPath(); ctx.roundRect(x + 42, y - 7, w - 42, 13, 6); ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.roundRect(x + 42, y - 7, (w - 42) * clamp(frac, 0, 1), 13, 6); ctx.fill();
}

function minimap(ctx, W, H, p, game) {
  const size = 196, x = W - size - 22, y = H - size - 22;
  panel(ctx, x, y, size, size);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, size - 8, size - 8, 10); ctx.clip();
  const scale = size / 7600;
  const mx = (wx) => x + size / 2 + (wx - p.x) * scale;
  const mz = (wz) => y + size / 2 - (wz - p.z) * scale;
  ctx.fillStyle = '#2e6b8f'; ctx.fillRect(x, y, size, size);       // sea base
  for (let gy = 0; gy < 24; gy++) {
    for (let gx = 0; gx < 24; gx++) {
      const wx = p.x + (gx / 23 - 0.5) * 7600, wz = p.z - (gy / 23 - 0.5) * 7600;
      const h = terrainHeight(wx, wz);
      ctx.fillStyle = h < 1.5 ? '#2e7fb8' : h > 280 ? '#8d97a3' : h > 150 ? '#6d9c46' : '#7fae4e';
      ctx.fillRect(x + gx * size / 24, y + gy * size / 24, size / 24 + 1, size / 24 + 1);
    }
  }
  ctx.strokeStyle = '#3a93c4'; ctx.lineWidth = 5; ctx.beginPath();  // river
  for (let z = p.z - 3800; z <= p.z + 3800; z += 240) {
    const px = mx(riverCenterX(z)), py = mz(z);
    z === p.z - 3800 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.fillStyle = '#3c4148';                                        // home strip
  ctx.fillRect(mx(-26), mz(420), 52 * scale + 3, 840 * scale);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(mx(0), mz(0), 4, 0, 7); ctx.fill();
  game.sortie.rings.forEach((r, i) => {                             // course
    if (i < game.next) return;
    ctx.strokeStyle = i === game.next ? GOLD : 'rgba(220,245,255,.8)';
    ctx.lineWidth = i === game.next ? 3 : 2;
    ctx.beginPath(); ctx.arc(mx(r.x), mz(r.z), i === game.next ? 8 : 5.5, 0, 7); ctx.stroke();
  });
  ctx.save();                                                       // own ship
  ctx.translate(x + size / 2, y + size / 2); ctx.rotate(p.heading);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6, 8); ctx.lineTo(0, 4); ctx.lineTo(-6, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = INK; ctx.font = '700 11px Trebuchet MS, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('LANTERN COAST', x + 12, y + 20);
}

function ringPointer(ctx, W, H, p, game) {
  const ring = game.sortie.rings[game.next];
  const target = ring || { x: 0, y: 60, z: 0 };
  const bearing = Math.atan2(target.x - p.x, target.z - p.z);
  const rel = wrapAngle(bearing - p.heading);
  const dist = Math.round(Math.hypot(target.x - p.x, target.z - p.z));
  const cx = W / 2, cy = H * 0.30;
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(rel);
  ctx.fillStyle = ring ? GOLD : '#3dff7a';
  ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(11, 8); ctx.lineTo(0, 2); ctx.lineTo(-11, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = INK; ctx.font = '800 15px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(ring ? `${dist} m` : `HOME ${dist} m`, cx, cy + 34);
}

function warn(ctx, W, H, text) {
  ctx.fillStyle = 'rgba(120,18,10,.82)';
  const w = ctx.measureText(text).width + 90;
  ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, H * 0.16, w, 40, 10); ctx.fill();
  ctx.fillStyle = '#ffe2d8'; ctx.font = '800 18px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(text, W / 2, H * 0.16 + 27);
}
