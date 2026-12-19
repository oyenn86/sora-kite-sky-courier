// The Sora Kite herself, drawn in screen space for the chase camera, plus
// the cockpit frame for the pilot's-eye camera. Cream fuselage, vermilion
// wing tips, a paper-lantern tail light: an aeroplane that looks built.

import { clamp } from './world.js';

export function drawPlane(ctx, W, H, p, t) {
  const cx = W / 2, cy = H * 0.66 + Math.sin(t * 2.1) * 3 - p.pitch * 46;
  const s = Math.min(W, H) / 720 * 0.86;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-p.bank * 0.82);
  ctx.scale(s, s);
  // Soft shadow blob is skipped: the terrain pass owns the ground.

  // Tailplane and fin, behind the fuselage.
  ctx.fillStyle = '#d9542e';
  wing(ctx, -118, 58, -30, 34, 30, 34, 118, 58, 96, 74, -96, 74);
  ctx.beginPath();
  ctx.moveTo(-9, 44); ctx.lineTo(0, -34); ctx.lineTo(13, 40); ctx.closePath();
  ctx.fillStyle = '#e8873a'; ctx.fill();
  ctx.fillStyle = '#fff0b8';
  ctx.beginPath(); ctx.arc(1, -26, 6.5, 0, 7); ctx.fill();      // lantern tail light

  // Main wing with dihedral, vermilion tips, cream centre.
  const flapDrop = p.flaps * 9;
  ctx.fillStyle = '#c94a28';
  wing(ctx, -342, 6, -120, -16, 120, -16, 342, 6, 330, 34 + flapDrop, -330, 34 + flapDrop);
  ctx.fillStyle = '#f3e3c2';
  wing(ctx, -210, -8, -90, -17, 90, -17, 210, -8, 200, 22, -200, 22);
  ctx.fillStyle = 'rgba(120,60,30,.35)';
  for (const x of [-300, -240, -160, 160, 240, 300]) ctx.fillRect(x - 2, -6, 4, 30);
  // Navigation lights: red left, green right, blinking strobe.
  navLight(ctx, -340, 16, '#ff4444', 1);
  navLight(ctx, 340, 16, '#3dff7a', 1);
  if (t % 1.1 < 0.09) navLight(ctx, 0, 66, '#ffffff', 2.2);

  // Fuselage: tapered body from tail cone to engine cowling.
  const body = ctx.createLinearGradient(0, -58, 0, 74);
  body.addColorStop(0, '#fff6df'); body.addColorStop(0.55, '#f0dcba'); body.addColorStop(1, '#c9a877');
  ctx.beginPath();
  ctx.moveTo(-30, 66);
  ctx.bezierCurveTo(-40, 6, -34, -34, -16, -52);
  ctx.bezierCurveTo(-6, -62, 6, -62, 16, -52);
  ctx.bezierCurveTo(34, -34, 40, 6, 30, 66);
  ctx.bezierCurveTo(14, 76, -14, 76, -30, 66);
  ctx.closePath(); ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(110,70,35,.55)'; ctx.lineWidth = 2; ctx.stroke();
  // Vermilion cheatline and registration.
  ctx.fillStyle = '#d9542e'; ctx.fillRect(-33, 26, 66, 9);
  ctx.fillStyle = '#5a3a1e'; ctx.font = '700 15px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center'; ctx.fillText('SK-07', 0, 58);

  // Canopy: tinted glass, frame hoops, pilot silhouette with scarf.
  const glass = ctx.createLinearGradient(0, -58, 0, -6);
  glass.addColorStop(0, 'rgba(190,230,255,.95)'); glass.addColorStop(1, 'rgba(70,130,180,.9)');
  ctx.beginPath();
  ctx.moveTo(-21, -8);
  ctx.bezierCurveTo(-22, -42, -12, -56, 0, -56);
  ctx.bezierCurveTo(12, -56, 22, -42, 21, -8);
  ctx.closePath(); ctx.fillStyle = glass; ctx.fill();
  ctx.fillStyle = '#3a2a1c';
  ctx.beginPath(); ctx.arc(0, -30, 9, 0, 7); ctx.fill();          // helmet
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(-9, -36, 18, 5);       // goggles strap
  ctx.strokeStyle = '#d9542e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(6, -22);
  ctx.quadraticCurveTo(20 + Math.sin(t * 9) * 4, -14, 30 + Math.sin(t * 9 + 1) * 6, -4);
  ctx.stroke();                                                    // scarf in the slipstream
  ctx.strokeStyle = 'rgba(60,40,20,.8)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, -56); ctx.lineTo(0, -8);
  ctx.moveTo(-21, -8); ctx.lineTo(21, -8); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.beginPath(); ctx.ellipse(-9, -40, 5, 13, 0.35, 0, 7); ctx.fill();

  // Landing gear legs and spats when down.
  if (p.gear) {
    ctx.strokeStyle = '#4a4a52'; ctx.lineWidth = 6;
    for (const sx of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(sx * 26, 52); ctx.lineTo(sx * 58, 96); ctx.stroke();
      ctx.fillStyle = '#2c2c33';
      ctx.beginPath(); ctx.ellipse(sx * 60, 104, 13, 17, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#d9542e';
      ctx.beginPath(); ctx.ellipse(sx * 60, 96, 14, 10, 0, Math.PI, 0); ctx.fill();
    }
  }
  ctx.restore();
}

function wing(ctx, x1, y1, x2, y2, x3, y3, x4, y4, x5, y5, x6, y6) {
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4); ctx.lineTo(x5, y5); ctx.lineTo(x6, y6);
  ctx.closePath(); ctx.fill();
}
function navLight(ctx, x, y, col, r) {
  const g = ctx.createRadialGradient(x, y, 1, x, y, 16 * r);
  g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 16 * r, 0, 7); ctx.fill();
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 3.4 * r, 0, 7); ctx.fill();
}

// Pilot's-eye frame: glareshield, pillars, nose and spinning prop arc.
export function drawCockpit(ctx, W, H, p, t) {
  const s = Math.min(W, H) / 720;
  ctx.save();
  // Window pillars.
  ctx.fillStyle = '#2e2620';
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + sx * W * 0.5, 0);
    ctx.lineTo(W / 2 + sx * W * 0.435, 0);
    ctx.lineTo(W / 2 + sx * W * 0.465, H * 0.72);
    ctx.lineTo(W / 2 + sx * W * 0.5, H * 0.72);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillRect(0, 0, W, H * 0.055);
  // Nose cowling ahead, dropping with pitch.
  const noseY = H * 0.70 - p.pitch * 60 * s;
  const cowl = ctx.createLinearGradient(0, noseY - 90 * s, 0, noseY + 40 * s);
  cowl.addColorStop(0, '#f7e8c8'); cowl.addColorStop(1, '#c9a877');
  ctx.beginPath();
  ctx.moveTo(W / 2 - 120 * s, H * 0.78);
  ctx.bezierCurveTo(W / 2 - 95 * s, noseY - 60 * s, W / 2 - 40 * s, noseY - 84 * s, W / 2, noseY - 84 * s);
  ctx.bezierCurveTo(W / 2 + 40 * s, noseY - 84 * s, W / 2 + 95 * s, noseY - 60 * s, W / 2 + 120 * s, H * 0.78);
  ctx.closePath(); ctx.fillStyle = cowl; ctx.fill();
  ctx.fillStyle = '#d9542e'; ctx.fillRect(W / 2 - 118 * s, H * 0.735, 236 * s, 9 * s);
  // Prop blur disc.
  const propR = 150 * s;
  ctx.strokeStyle = `rgba(40,36,32,${0.10 + p.throttle * 0.16})`;
  ctx.lineWidth = 26 * s;
  ctx.beginPath(); ctx.arc(W / 2, noseY - 70 * s, propR, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,150,.35)'; ctx.lineWidth = 3 * s;
  ctx.beginPath(); ctx.arc(W / 2, noseY - 70 * s, propR + 12 * s, 0, 7); ctx.stroke();
  // Glareshield.
  ctx.fillStyle = '#241d18';
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, H * 0.80);
  ctx.quadraticCurveTo(W / 2, H * 0.735, W, H * 0.80);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function propBlurAlpha(p) { return clamp(p.throttle, 0, 1); }
