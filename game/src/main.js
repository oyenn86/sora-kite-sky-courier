// Sora Kite — Sky Courier. Game loop, input, mission logic and the
// deterministic screenshot scenes (?shot=cover|runway|cockpit|sunset).

import { SORTIES, SKIES, clamp, terrainHeight } from './world.js';
import { newPlane, stepFlight, wrapAngle } from './flight.js';
import { makeCamera, drawSky, drawTerrain, drawRunway, drawProps, drawClouds, drawRings, project } from './render.js';
import { drawPlane, drawCockpit } from './aircraft.js';
import { drawHud } from './hud.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const menu = document.getElementById('menu');
const banner = document.getElementById('banner');
const sound = new SoundBank();

const game = {
  sortie: SORTIES[0], plane: newPlane(), next: 0, score: 0, combo: 1,
  time: 0, ringDist: 0, state: 'menu', camera: 'chase', particles: [],
  prevRingSide: 0, bannerUntil: 0, finished: false,
};
const keys = new Set();
const mouse = { x: 0, y: 0, down: false };
let last = performance.now(), clock = 0;

// ---- mission picker -------------------------------------------------------
const missionsEl = document.getElementById('missions');
SORTIES.forEach((sortie, i) => {
  const b = document.createElement('button');
  b.textContent = sortie.name;
  b.title = sortie.blurb;
  if (i === 0) b.classList.add('sel');
  b.onclick = () => {
    game.sortie = sortie;
    missionsEl.querySelectorAll('button').forEach((el) => el.classList.remove('sel'));
    b.classList.add('sel');
    reset();
  };
  missionsEl.appendChild(b);
});
document.getElementById('flyBtn').onclick = () => start();

function reset() {
  game.plane = newPlane();
  game.next = 0; game.score = 0; game.combo = 1; game.time = 0;
  game.finished = false; game.particles = []; game.prevRingSide = 0;
}
function start() {
  reset();
  game.state = 'flying';
  menu.classList.add('hidden');
  sound.start();
  showBanner(game.sortie.name, `${game.sortie.blurb} Full throttle with W, rotate gently.`);
}
function showBanner(title, sub) {
  banner.innerHTML = `${title}<small>${sub}</small>`;
  banner.classList.remove('hidden');
  game.bannerUntil = clock + 4.2;
}

// ---- input ----------------------------------------------------------------
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Space' && game.state === 'menu') start();
  if (game.state !== 'flying') return;
  const p = game.plane;
  if (e.code === 'KeyF') p.flaps = (p.flaps + 1) % 3;
  if (e.code === 'KeyG' && p.airborne) p.gear = !p.gear;
  if (e.code === 'KeyC') game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
  if (e.code === 'KeyP') game.state = game.state === 'paused' ? 'flying' : 'paused';
  if (e.code === 'KeyR') start();
  if (e.code === 'Escape') { game.state = 'menu'; menu.classList.remove('hidden'); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('mousemove', (e) => {
  mouse.x = (e.clientX / innerWidth - 0.5) * 2;
  mouse.y = (e.clientY / innerHeight - 0.5) * 2;
});
canvas.addEventListener('mousedown', () => { mouse.down = true; sound.start(); });
addEventListener('mouseup', () => { mouse.down = false; });
canvas.addEventListener('wheel', (e) => {
  game.plane.throttle = clamp(game.plane.throttle - Math.sign(e.deltaY) * 0.08, 0, 1);
}, { passive: true });

function readInput() {
  const k = (code) => keys.has(code) ? 1 : 0;
  const mouseSteer = mouse.down || Math.abs(mouse.x) > 0.06 || Math.abs(mouse.y) > 0.06;
  return {
    throttle: k('KeyW') - k('KeyS') + k('ShiftLeft') - k('ControlLeft'),
    roll: clamp(k('KeyD') - k('KeyA') + k('ArrowRight') - k('ArrowLeft')
      + (mouseSteer ? mouse.x * 0.9 : 0), -1, 1),
    pitch: clamp(k('ArrowUp') - k('ArrowDown') + (mouseSteer ? -mouse.y * 0.85 : 0), -1, 1),
    rudder: k('KeyE') - k('KeyQ'),
    brake: keys.has('KeyB') || keys.has('Space'),
  };
}

// ---- mission logic --------------------------------------------------------
function updateMission(dt) {
  const p = game.plane;
  game.time += dt;
  const ring = game.sortie.rings[game.next];
  if (ring) {
    game.ringDist = Math.hypot(ring.x - p.x, ring.y - p.y, ring.z - p.z);
    // Crossed the ring plane? Score by how central the crossing was.
    const nx = Math.sin(ring.heading), nz = Math.cos(ring.heading);
    const side = (p.x - ring.x) * nx + (p.z - ring.z) * nz;
    if (game.prevRingSide !== 0 && Math.sign(side) !== Math.sign(game.prevRingSide) && p.airborne) {
      const off = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
      if (off < ring.r) {
        const centred = 1 - off / ring.r;
        const points = Math.round((300 + centred * 500) * game.combo);
        game.score += points;
        game.combo = Math.min(5, game.combo + (centred > 0.55 ? 1 : 0));
        burst(ring.x, ring.y, ring.z, '#ffbe3c');
        sound.chime(game.combo);
        game.next++;
        showBanner(game.next < game.sortie.rings.length ? `Ring cleared  +${points}` : 'Course complete!',
          game.next < game.sortie.rings.length
            ? (centred > 0.55 ? 'Dead centre — combo up.' : 'Through. The next lantern is lit.')
            : 'Bring her home: gear down, flaps, gentle sink.');
        game.prevRingSide = 0;
        return;
      }
    }
    game.prevRingSide = side;
  }
  if (p.crashed && !game.finished) {
    game.finished = true;
    sound.thud(true);
    burst(p.x, p.y + 4, p.z, '#ff8a5e');
    showBanner('The Kite is down', `${p.crashReason}. Score ${game.score}. Press R to fly again.`);
  }
  if (!p.airborne && p.landed && game.next >= game.sortie.rings.length && !game.finished
      && Math.abs(p.x) < 26 && Math.abs(p.z) < 420 && p.speed < 6) {
    game.finished = true;
    const q = p.touchdown ? p.touchdown.quality : 'firm';
    const bonus = q === 'greased' ? 900 : q === 'firm' ? 550 : 250;
    const fuelBonus = Math.round(p.fuel * 4);
    game.score += bonus + fuelBonus;
    sound.fanfare();
    showBanner('Delivered!', `${q} landing +${bonus}, fuel saved +${fuelBonus}. Final score ${game.score} in ${Math.round(game.time)}s. R to fly again.`);
  }
}

function burst(x, y, z, col) {
  for (let i = 0; i < 42; i++) {
    const a = Math.random() * Math.PI * 2, v = 14 + Math.random() * 30;
    game.particles.push({
      x, y, z, vx: Math.cos(a) * v, vy: Math.random() * 26 - 6, vz: Math.sin(a) * v,
      life: 1, col,
    });
  }
}
function drawParticles(ctx2, W, H, cam, dt) {
  game.particles = game.particles.filter((pt) => (pt.life -= dt * 0.8) > 0);
  for (const pt of game.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt; pt.vy -= 22 * dt;
    const s = project(cam, W, H, pt.x, pt.y, pt.z);
    if (!s) continue;
    ctx2.globalAlpha = clamp(pt.life, 0, 1);
    ctx2.fillStyle = pt.col;
    ctx2.beginPath(); ctx2.arc(s.x, s.y, clamp(s.s * 2.4, 1, 7), 0, 7); ctx2.fill();
  }
  ctx2.globalAlpha = 1;
}

// ---- frame ----------------------------------------------------------------
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now; clock += dt;
  resize();
  const W = canvas.width, H = canvas.height;
  const p = game.plane;

  if (game.state === 'flying') {
    const wind = {
      x: Math.sin(clock * 0.13) * 2.4, z: Math.cos(clock * 0.09) * 1.6,
      lift: Math.max(0, Math.sin(clock * 0.4 + p.x * 0.001)) * 1.1,  // ridge lift
    };
    const wasAirborne = p.airborne;
    stepFlight(p, readInput(), dt, wind);
    if (wasAirborne && !p.airborne && !p.crashed) sound.thud(p.touchdown && p.touchdown.quality === 'rough');
    updateMission(dt);
    sound.update(p);
  } else if (game.state === 'menu') {
    // Attract mode: the Kite circles the coast behind the menu.
    p.heading += dt * 0.16; p.bank = 0.42; p.pitch = 0.03;
    p.speed = 58; p.throttle = 0.72; p.airborne = true; p.gear = false;
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;
    p.y = 340 + Math.sin(clock * 0.35) * 36;
    if (Math.hypot(p.x, p.z) > 2600) { p.x *= 0.4; p.z *= 0.4; }
  }
  if (clock > game.bannerUntil) banner.classList.add('hidden');

  const cam = makeCamera(p, game.camera);
  if (p.shake > 0) {
    cam.x += (Math.random() - 0.5) * p.shake * 2.4;
    cam.y += (Math.random() - 0.5) * p.shake * 2.4;
  }
  const palette = SKIES[game.sortie.time];
  drawSky(ctx, W, H, cam, palette, clock);
  drawTerrain(ctx, W, H, cam, palette[3]);
  drawRunway(ctx, W, H, cam);
  drawProps(ctx, W, H, cam, clock);
  drawRings(ctx, W, H, cam, game.sortie.rings, game.next, clock);
  drawClouds(ctx, W, H, cam, clock);
  drawParticles(ctx, W, H, cam, dt);
  if (game.camera === 'cockpit' && game.state !== 'menu') drawCockpit(ctx, W, H, p, clock);
  else drawPlane(ctx, W, H, p, clock);
  if (game.state !== 'menu') drawHud(ctx, W, H, p, game);
  if (game.state === 'paused') {
    ctx.fillStyle = 'rgba(8,16,28,.55)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff7e6'; ctx.font = '800 44px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, H / 2);
    ctx.font = '600 17px Trebuchet MS, sans-serif';
    ctx.fillText('P to resume · R restart · Esc menu', W / 2, H / 2 + 38);
  }
}

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 1.6);
  const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
}

// ---- deterministic screenshot scenes --------------------------------------
// Real renders of this same code with the plane parked in a chosen moment:
// ?shot=cover | runway | cockpit | sunset
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  menu.classList.add('hidden');
  game.state = 'flying';
  const p = game.plane;
  if (shot === 'cover') {
    game.sortie = SORTIES[0]; game.next = 1; game.score = 1240; game.combo = 2; game.time = 47;
    Object.assign(p, { x: 400, y: 315, z: 1930, heading: 0.58, pitch: 0.05, bank: -0.3,
      speed: 64, throttle: 0.78, fuel: 82, gear: false, airborne: true });
  } else if (shot === 'runway') {
    game.sortie = SORTIES[0]; game.next = 0; game.time = 6;
    Object.assign(p, { x: 0, y: 15, z: -250, heading: 0.02, pitch: 0.13, bank: 0.05,
      speed: 38, throttle: 1, fuel: 97, gear: true, airborne: true });
  } else if (shot === 'cockpit') {
    game.sortie = SORTIES[1]; game.next = 2; game.score = 2180; game.combo = 3; game.time = 96;
    game.camera = 'cockpit';
    Object.assign(p, { x: 1180, y: 176, z: 2680, heading: 0.34, pitch: -0.02, bank: 0.22,
      speed: 52, throttle: 0.64, fuel: 71, gear: false, flaps: 1, airborne: true });
  } else if (shot === 'sunset') {
    game.sortie = SORTIES[2]; game.next = 3; game.score = 3310; game.combo = 4; game.time = 158;
    Object.assign(p, { x: -1150, y: 340, z: 260, heading: -2.9, pitch: 0.02, bank: -0.28,
      speed: 59, throttle: 0.7, fuel: 54, gear: false, airborne: true });
  }
  game.ringDist = 640;
  clock = 12.5;
  // Freeze time: render this exact moment every frame.
  const frozen = () => {
    resize();
    const W = canvas.width, H = canvas.height;
    const cam = makeCamera(p, game.camera);
    const palette = SKIES[game.sortie.time];
    drawSky(ctx, W, H, cam, palette, clock);
    drawTerrain(ctx, W, H, cam, palette[3]);
    drawRunway(ctx, W, H, cam);
    drawProps(ctx, W, H, cam, clock);
    drawRings(ctx, W, H, cam, game.sortie.rings, game.next, clock);
    drawClouds(ctx, W, H, cam, clock);
    if (game.camera === 'cockpit') drawCockpit(ctx, W, H, p, clock);
    else drawPlane(ctx, W, H, p, clock);
    drawHud(ctx, W, H, p, game);
    requestAnimationFrame(frozen);
  };
  requestAnimationFrame(frozen);
} else {
  requestAnimationFrame(frame);
}
