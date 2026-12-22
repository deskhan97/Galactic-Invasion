// Arranque, cámara, controles y bucle de renderizado.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FACTIONS, SHIPS, MAP, BUILD_ORDER, BUILD_KEYS } from './data.js';
import { Sim, FORMATIONS, enemyOf } from './sim.js';
import { buildShipMesh, shipTime } from './ships.js';
import { bakeSky, addLights, buildAsteroids, buildDust } from './space.js';
import { FX } from './fx.js';
import { startAudio, play } from './audio.js';
import { UI } from './ui.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view'), over = $('overlay'), ctx = over.getContext('2d');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const camera = new THREE.PerspectiveCamera(50, 1, 1, 30000);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const renderPass = new RenderPass(new THREE.Scene(), camera);
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.55, 0.5, 0.95);
composer.addPass(renderPass);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const sky = bakeSky(renderer, matchMedia('(pointer:coarse)').matches ? 768 : 1536);
const env = new THREE.PMREMGenerator(renderer).fromCubemap(sky).texture;

let W = 1, H = 1, DPR = 1;
function resize() {
  W = innerWidth; H = innerHeight;
  DPR = Math.min(devicePixelRatio || 1, 2);
  const rdpr = Math.min(DPR, 1.5);
  renderer.setPixelRatio(rdpr);
  renderer.setSize(W, H, false);
  composer.setPixelRatio(rdpr);
  composer.setSize(W, H);
  over.width = W * DPR; over.height = H * DPR;
  camera.aspect = W / H;
  // En el menú, la nave se desplaza a la derecha para no quedar tras el texto.
  if (game.demo && W > 900) camera.setViewOffset(W, H, -W * 0.24, 0, W, H);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// ---------- Estado ----------
export const game = {
  sim: null, scene: null, fx: null, player: 'human', level: 'normal', running: false, paused: false, speed: 1,
  fog: true, bloom: true, selected: new Set(), groups: {}, mode: null, formation: 'delta', hover: null, tactical: false, ended: false,
};
const cam = { focus: new THREE.Vector3(), yaw: 0.6, pitch: 0.42, dist: 420, tFocus: new THREE.Vector3(), tDist: 420, follow: false, saved: null };
let views = new Map(), tickRocks = null, tickDust = null, acc = 0;
const ptr = { x: 0, y: 0, down: null, shift: false, box: null };
const disc = { pos: new THREE.Vector3(), y: 0, valid: false };
const keys = new Set();
const v = new THREE.Vector3(), v2 = new THREE.Vector3();
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

const visible = (s) => !game.fog || s.seen[game.player];
const mine = (s) => s.faction === game.player && !s.dead;
const selection = () => [...game.selected].filter((s) => !s.dead);

function newScene() {
  // Libera la memoria de la GPU de la partida anterior (lo compartido se vuelve a subir solo).
  game.scene?.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  const scene = new THREE.Scene();
  scene.background = sky;
  scene.environment = env;
  scene.environmentIntensity = 0.7;
  addLights(scene);
  renderPass.scene = scene;
  views = new Map();
  return scene;
}

export function startGame(player, level, demo = false) {
  const ai = demo ? { human: 'normal', alien: 'normal' } : { [enemyOf(player)]: level };
  Object.assign(game, { player, level, sim: new Sim({ ai, seed: demo ? 7 : MAP.seed }), running: !demo, demo, paused: false, speed: 1, fog: !demo, selected: new Set(), groups: {}, mode: null, hover: null, tactical: false, ended: false });
  game.scene = newScene();
  game.fx = new FX(game.scene);
  tickRocks = buildAsteroids(game.scene, game.sim.asteroids);
  tickDust = buildDust(game.scene);
  acc = 0;
  const m = game.sim.teams[player].mother;
  cam.follow = false;
  cam.saved = null;
  if (demo) {
    cam.focus.copy(m.pos);
    Object.assign(cam, { yaw: -2.3, pitch: 0.14, dist: 330, tDist: 330 });
  } else {
    cam.focus.copy(m.pos).addScaledVector(m.fwd, 60);
    Object.assign(cam, { yaw: m.fwd.x > 0 ? -2.2 : 2.2, pitch: 0.4, dist: 900, tDist: 460 });
    game.selected.add(m);
  }
  cam.tFocus.copy(cam.focus);
  resize();
  ui.reset();
}

// ---------- Cámara ----------
export function focusOn(pos, dist) {
  cam.tFocus.copy(pos);
  if (dist) cam.tDist = dist;
}

export function toggleTactical(on = !game.tactical) {
  game.tactical = on;
  if (on) {
    cam.saved = { dist: cam.tDist, pitch: cam.pitch };
    cam.tDist = 3600;
    cam.pitch = Math.max(cam.pitch, 0.85);
  } else if (cam.saved) {
    cam.tDist = cam.saved.dist;
    cam.pitch = cam.saved.pitch;
    const s = selection();
    if (s.length) cam.tFocus.copy(centroid(s));
  }
}

const centroid = (list) => {
  const c = new THREE.Vector3();
  for (const s of list) c.add(s.pos);
  return c.divideScalar(list.length || 1);
};

export function focusSelection() {
  const s = selection();
  if (!s.length) return;
  const c = centroid(s);
  let R = 0;
  for (const x of s) R = Math.max(R, x.pos.distanceTo(c) + x.radius);
  game.tactical = false;
  cam.follow = true;
  focusOn(c, Math.max(70, Math.min(1500, R * 3.4)));
}

function updateCamera(dt) {
  if (game.demo) cam.yaw += dt * 0.012;
  const pan = v.set(0, 0, 0);
  if (keys.has('w') || keys.has('arrowup')) pan.z -= 1;
  if (keys.has('s') || keys.has('arrowdown')) pan.z += 1;
  if (keys.has('a') || keys.has('arrowleft')) pan.x -= 1;
  if (keys.has('d') || keys.has('arrowright')) pan.x += 1;
  if (pan.lengthSq() && game.running) {
    cam.follow = false;
    pan.normalize().multiplyScalar(cam.dist * dt * 1.1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, cam.yaw);
    cam.tFocus.add(pan);
  }
  if (cam.follow) {
    const s = selection();
    if (s.length) cam.tFocus.copy(centroid(s));
    else cam.follow = false;
  }
  const flat = Math.hypot(cam.tFocus.x, cam.tFocus.z);
  if (flat > MAP.half * 1.1) { cam.tFocus.x *= (MAP.half * 1.1) / flat; cam.tFocus.z *= (MAP.half * 1.1) / flat; }
  cam.focus.lerp(cam.tFocus, 1 - Math.exp(-dt * 9));
  cam.dist += (cam.tDist - cam.dist) * (1 - Math.exp(-dt * 7));
  const cp = Math.cos(cam.pitch);
  camera.position.set(Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp).multiplyScalar(cam.dist).add(cam.focus);
  camera.lookAt(cam.focus);
  camera.updateMatrixWorld();
}

function orbit(dx, dy) {
  cam.yaw -= dx * 0.005;
  cam.pitch = Math.max(-1.45, Math.min(1.5, cam.pitch + dy * 0.005));
}
function zoom(f) {
  cam.tDist = Math.max(28, Math.min(5200, cam.tDist * f));
  if (game.tactical && cam.tDist < 2000) game.tactical = false;
}
function panScreen(dx, dy) {
  const k = (2 * cam.dist * Math.tan((camera.fov * Math.PI) / 360)) / H;
  cam.follow = false;
  cam.tFocus.addScaledVector(v.setFromMatrixColumn(camera.matrix, 0), -dx * k).addScaledVector(v2.setFromMatrixColumn(camera.matrix, 1), dy * k);
}

// ---------- Proyección y selección ----------
function project(pos, radius, out) {
  v2.copy(pos).applyMatrix4(camera.matrixWorldInverse);
  if (v2.z > -1) return false;
  const f = H / (2 * Math.tan((camera.fov * Math.PI) / 360));
  out.r = (radius * f) / -v2.z;
  out.x = W / 2 + (v2.x * f) / -v2.z;
  out.y = H / 2 - (v2.y * f) / -v2.z;
  out.z = -v2.z;
  return true;
}

function pick(x, y, pad = 12) {
  let best = null, bs = 1;
  for (const s of game.sim.ships) {
    if (!visible(s) || !s.scr) continue;
    const R = Math.max(pad, s.scr.r * (s.mother ? 0.6 : 0.85));
    const k = Math.hypot(s.scr.x - x, s.scr.y - y) / R + (s.mother ? 0.3 : 0);
    if (k < bs) { bs = k; best = s; }
  }
  if (best) return best;
  const o = {};
  for (const a of game.sim.asteroids) {
    if (a.res <= 0 || !project(a.pos, a.radius, o)) continue;
    const k = Math.hypot(o.x - x, o.y - y) / Math.max(pad * 0.8, o.r);
    if (k < bs) { bs = k; best = a; }
  }
  return best;
}

function groundPoint(x, y, height) {
  ray.setFromCamera(v2.set((x / W) * 2 - 1, 1 - (y / H) * 2, 0), camera);
  plane.constant = -height;
  const p = new THREE.Vector3();
  const lim = Math.max(1500, cam.dist * 4);
  const hit = ray.ray.intersectPlane(plane, p);
  if (!hit || p.distanceTo(camera.position) > lim) {
    p.copy(ray.ray.direction).setY(0).normalize().multiplyScalar(lim * 0.6).add(cam.focus);
    p.y = height;
  }
  return p;
}

export function select(list, add = false) {
  if (!add) game.selected.clear();
  for (const s of list) if (mine(s)) game.selected.add(s);
  if (game.selected.size) play('select');
  cam.follow = false;
  setMode(null);
}

export function selectType(type, onlyScreen = false) {
  select(game.sim.ships.filter((s) => mine(s) && s.type === type && (!onlyScreen || (s.scr && s.scr.x > 0 && s.scr.x < W && s.scr.y > 0 && s.scr.y < H))));
}
export const selectArmy = () => select(game.sim.ships.filter((s) => mine(s) && s.def.weapons.length && !s.mother));

// ---------- Órdenes ----------
const HINTS = {
  move: 'Elige destino. Mantén Mayús y mueve el ratón para cambiar la altura',
  attack: 'Ataque: elige un enemigo o un punto al que avanzar combatiendo',
  guard: 'Escolta: elige una nave propia',
  rally: 'Elige dónde se reunirán las naves nuevas',
};
export function setMode(m) {
  if (m && m !== 'rally' && !selection().length) m = null;
  game.mode = m;
  if (m) disc.y = Math.round(m === 'rally' ? game.sim.teams[game.player].mother.pos.y : centroid(selection()).y);
  ui.hint(m ? HINTS[m] : '');
  updateDisc();
}

function updateDisc() {
  if (!game.mode || game.mode === 'guard') return;
  disc.pos.copy(groundPoint(ptr.x, ptr.y, game.mode ? disc.y : 0));
  disc.valid = true;
}

function ack(pos, color) {
  play('order');
  game.fx.ring(pos, Math.max(14, cam.dist * 0.035), 0.5, color, true);
}

export function command(cmd) {
  const s = selection();
  const sim = game.sim;
  if (cmd === 'stop') { sim.orderStop(s); play('order'); }
  else if (cmd === 'mine') { for (const x of s) if (x.type === 'collector') sim.autoMine(x); play('order'); }
  else if (cmd === 'dock') { sim.orderDock(s); play('order'); }
  else if (cmd === 'formation') game.formation = FORMATIONS[(FORMATIONS.indexOf(game.formation) + 1) % FORMATIONS.length];
  else setMode(game.mode === cmd ? null : cmd);
  ui.dirty = true;
}

// Orden contextual sobre un objeto o un punto del espacio.
function issue(target, point, attack = false) {
  const s = selection(), sim = game.sim;
  if (!s.length) return;
  if (target?.asteroid) {
    const col = s.filter((x) => x.type === 'collector');
    if (col.length) { sim.orderMine(col, target); ack(target.pos, 0xffb25c); return; }
    target = null;
  }
  if (target && target.faction !== game.player) {
    if (s.some((x) => x.def.weapons.length)) { sim.orderAttack(s, target); ack(target.pos, 0xff5a3c); }
    return;
  }
  if (target && !attack) {
    if (target.mother) { const col = s.filter((x) => x.type === 'collector'); if (col.length) sim.orderDock(col); }
    sim.orderGuard(s, target);
    ack(target.pos, 0x7dffb0);
    return;
  }
  sim.orderMove(s, point, { attack, formation: game.formation });
  ack(point, attack ? 0xff5a3c : FACTIONS[game.player].color);
}

function confirmMode(x, y) {
  const m = game.mode;
  const t = pick(x, y);
  updateDisc();
  const p = disc.pos.clone();
  if (m === 'move') { game.sim.orderMove(selection(), p, { formation: game.formation }); ack(p, FACTIONS[game.player].color); }
  else if (m === 'attack') issue(t && !t.asteroid && t.faction !== game.player ? t : null, p, true);
  else if (m === 'guard') { if (t && !t.asteroid && t.faction === game.player) issue(t); else return; }
  else if (m === 'rally') { game.sim.teams[game.player].rally = p; ack(p, 0x7dffb0); }
  setMode(null);
}

function contextOrder(x, y) {
  const s = selection();
  if (!s.length) return;
  issue(pick(x, y), groundPoint(x, y, centroid(s).y));
}

// ---------- Entrada: ratón y táctil ----------
const touches = new Map();
let pinch = null, lastTap = { t: 0, id: null };

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  startAudio();
  if (!game.running) return;
  document.activeElement?.blur?.();
  canvas.setPointerCapture(e.pointerId);
  ptr.x = e.clientX; ptr.y = e.clientY;
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    ptr.down = touches.size === 1 ? { b: 'touch', x: e.clientX, y: e.clientY, moved: false } : null;
    pinch = null;
    return;
  }
  ptr.down = { b: e.button, x: e.clientX, y: e.clientY, moved: false };
});
canvas.addEventListener('pointermove', (e) => {
  if (!game.running) return;
  const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
  if (e.pointerType === 'touch') {
    const t = touches.get(e.pointerId);
    if (!t) return;
    const ddx = e.clientX - t.x, ddy = e.clientY - t.y;
    t.x = e.clientX; t.y = e.clientY;
    if (touches.size === 1 && ptr.down) {
      if (Math.hypot(t.x - ptr.down.x, t.y - ptr.down.y) > 10) ptr.down.moved = true;
      if (ptr.down.moved) orbit(ddx, ddy);
      ptr.x = t.x; ptr.y = t.y;
    } else if (touches.size === 2) {
      const [p, q] = [...touches.values()];
      const c = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, d: Math.hypot(p.x - q.x, p.y - q.y) || 1 };
      if (pinch) { zoom(pinch.d / c.d); panScreen(c.x - pinch.x, c.y - pinch.y); }
      pinch = c;
    }
    return;
  }
  const d = ptr.down;
  if (game.mode && game.mode !== 'guard' && e.shiftKey && !d) {
    // Altura del disco de movimiento.
    disc.y = Math.max(-900, Math.min(900, disc.y - dy * cam.dist * 0.0022));
    disc.pos.y = disc.y;
    ptr.x = e.clientX; ptr.y = e.clientY;
    ptr.lift = true;
    return;
  }
  ptr.x = e.clientX; ptr.y = e.clientY;
  ptr.lift = false;
  if (!d) return;
  if (Math.hypot(ptr.x - d.x, ptr.y - d.y) > 5) d.moved = true;
  if (!d.moved) return;
  if (d.b === 2) orbit(dx, dy);
  else if (d.b === 1) panScreen(dx, dy);
  else if (d.b === 0 && !game.mode) ptr.box = { x0: Math.min(d.x, ptr.x), y0: Math.min(d.y, ptr.y), x1: Math.max(d.x, ptr.x), y1: Math.max(d.y, ptr.y) };
});

function clickSelect(x, y, add, pad) {
  const t = pick(x, y, pad);
  const now = performance.now();
  if (t && !t.asteroid && mine(t)) {
    if (lastTap.id === t.id && now - lastTap.t < 350) selectType(t.type, true);
    else if (add && game.selected.has(t)) { game.selected.delete(t); ui.dirty = true; }
    else select([t], add);
    lastTap = { t: now, id: t.id };
    return true;
  }
  return false;
}

canvas.addEventListener('pointerup', (e) => {
  const d = ptr.down;
  if (e.pointerType === 'touch') {
    touches.delete(e.pointerId);
    pinch = null;
    ptr.down = null;
    if (!d || d.moved || !game.running) return;
    const x = e.clientX, y = e.clientY;
    if (game.mode) confirmMode(x, y);
    else if (!clickSelect(x, y, false, 24)) contextOrder(x, y);
    return;
  }
  ptr.down = null;
  if (!d || !game.running) return;
  if (d.b === 0) {
    if (ptr.box) {
      const b = ptr.box;
      ptr.box = null;
      let list = game.sim.ships.filter((s) => mine(s) && s.scr && s.scr.x > b.x0 && s.scr.x < b.x1 && s.scr.y > b.y0 && s.scr.y < b.y1);
      if (list.some((s) => !s.mother)) list = list.filter((s) => !s.mother);
      if (list.some((s) => s.def.weapons.length)) list = list.filter((s) => s.def.weapons.length);
      select(list, e.shiftKey);
    } else if (game.mode) {
      if (!ptr.lift) { ptr.x = e.clientX; ptr.y = e.clientY; confirmMode(ptr.x, ptr.y); }
      else confirmLifted();
    } else if (!clickSelect(e.clientX, e.clientY, e.shiftKey) && !e.shiftKey) select([]);
  } else if (d.b === 2 && !d.moved) {
    if (game.mode) setMode(null);
    else contextOrder(e.clientX, e.clientY);
  }
});
canvas.addEventListener('pointercancel', (e) => { touches.delete(e.pointerId); ptr.down = null; ptr.box = null; pinch = null; });

// Con altura ajustada, el punto queda fijado: no se recalcula con el ratón.
function confirmLifted() {
  const p = disc.pos.clone(), m = game.mode;
  if (m === 'rally') { game.sim.teams[game.player].rally = p; ack(p, 0x7dffb0); }
  else issue(null, p, m === 'attack');
  ptr.lift = false;
  setMode(null);
}

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (game.running) zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0013));
}, { passive: false });

addEventListener('keydown', (e) => {
  if (!game.running || e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { if (game.mode) setMode(null); else if (!ui.panelOpen() && ui.techOpen()) ui.toggleTech(); else ui.togglePanel(); return; }
  if (ui.panelOpen()) return;
  if (/^[1-9]$/.test(e.key) || /^Digit[1-9]$/.test(e.code)) {
    const n = e.code.slice(-1);
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) { game.groups[n] = selection(); ui.log(`Grupo ${n} asignado`); }
    else {
      const g = (game.groups[n] || []).filter((s) => !s.dead);
      if (!g.length) return;
      const same = g.length === game.selected.size && g.every((s) => game.selected.has(s));
      if (same) focusSelection(); else select(g);
    }
    e.preventDefault();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  keys.add(k);
  if (e.repeat) return;
  const b = BUILD_KEYS.indexOf(k);
  if (b >= 0) ui.build(BUILD_ORDER[b]);
  else if (k === ' ') { e.preventDefault(); toggleTactical(); }
  else if (k === 'f') focusSelection();
  else if (k === 'm') command('move');
  else if (k === 'q') command('attack');
  else if (k === 'g') command('guard');
  else if (k === 'h') command('stop');
  else if (k === 't') command('formation');
  else if (k === 'r') command('rally');
  else if (k === 'i') ui.toggleTech();
  else if (k === 'e') selectArmy();
  else if (k === 'p') ui.togglePause();
  else if (k === 'n') { const m = game.sim.teams[game.player].mother; if (!m.dead) { select([m]); focusOn(m.pos, 460); } }
  else if (k === 'arrowup' || k === 'arrowdown') e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

// ---------- Sincronización de la escena ----------
function syncShips(dt) {
  const seen = new Set(game.sim.ships);
  for (const [s, o] of views) if (!seen.has(s)) { game.scene.remove(o.root); views.delete(s); }
  for (const s of game.sim.ships) {
    let o = views.get(s);
    if (!o) {
      o = buildShipMesh(s.faction, s.type);
      o.root.scale.setScalar(s.radius);
      game.scene.add(o.root);
      views.set(s, o);
    }
    s.scr ||= {};
    const inFront = project(s.pos, s.radius, s.scr);
    if (!inFront) s.scr.x = s.scr.y = -9999;
    o.root.visible = visible(s) && inFront && s.scr.r > 0.6;
    if (!o.root.visible) continue;
    o.root.position.copy(s.pos);
    o.root.quaternion.copy(s.quat);
    o.hull.rotation.z = -s.bank * (s.def.size === 'S' ? 1 : s.def.size === 'M' ? 0.5 : 0.12);
    for (const r of o.spin) r.rotation.z += dt * 0.18;
    const th = s.mother ? 0.35 + s.throttle * 0.5 : s.throttle;
    o.engine.scale.set(1, 1, Math.max(0.05, th * (0.9 + Math.random() * 0.25)));
    if (s.mining && dt > 0) game.fx.minerBeam(s, s.order.asteroid, s.faction);
  }
}

function handleEvents() {
  const { sim, fx, player } = game;
  const vol = (p) => Math.min(1, 260 / (p.distanceTo(camera.position) + 60)) ** 1.1;
  for (const e of sim.events) {
    if (e.t === 'shot') { if (!game.demo && e.pos.distanceTo(camera.position) < 2500) play(e.kind, vol(e.pos)); }
    else if (e.t === 'beam') { if (visible(e.from) || visible(e.to)) { fx.beam(e.from, e.to, e.faction); if (!game.demo) play('beam', vol(e.from.pos)); } }
    else if (e.t === 'hit') fx.hit(e.pos, e.faction, e.kind !== 'bolt' && e.kind !== 'plasma');
    else if (e.t === 'boom') {
      const s = e.ship;
      if (visible(s)) {
        fx.boom(s.pos, s.vel, s.radius, s.faction);
        if (!game.demo) play(s.mother ? 'bigboom' : 'boom', s.mother ? 1 : vol(s.pos) * (s.radius > 12 ? 1 : 0.5));
        if (s.radius > 25) for (let i = 1; i < 7; i++) setTimeout(() => game.fx === fx && fx.boom(v.randomDirection().multiplyScalar(s.radius * 0.7).add(s.pos), s.vel, s.radius * 0.35, s.faction), i * 160);
      }
      game.selected.delete(s);
      if (game.running && s.faction === player && s.def.pop >= 4) ui.log(`Hemos perdido: ${s.def.name}`, true, s.pos);
    } else if (!game.running) continue;
    else if (e.t === 'built' && e.ship.faction === player) { ui.log(`${e.ship.def.name} listo`, false, e.ship.pos); play('built'); }
    else if (e.t === 'tech') { if (e.faction === player) ui.techDone(e); }
    else if (e.t === 'alert' && e.ship.faction === player && (e.ship.mother || e.ship.type === 'collector')) ui.alert(e.ship);
    else if (e.t === 'win') {
      game.ended = true;
      focusOn(sim.teams[enemyOf(e.winner)].mother.pos, 520);
      setTimeout(() => game.sim === sim && ui.end(e.winner), 4200);
    }
  }
  sim.events.length = 0;
}

// ---------- Capa 2D: selección, iconos, disco de movimiento ----------
const ICON = { S: 3.6, M: 4.6, L: 6, XL: 7.5 };
function icon(x, y, s) {
  const r = ICON[s.def.size] * (s.mother ? 1.4 : 1);
  ctx.beginPath();
  if (s.mother) { ctx.arc(x, y, r, 0, 7); ctx.moveTo(x + r * 0.45, y); ctx.arc(x, y, r * 0.45, 0, 7); }
  else if (s.type === 'collector') ctx.rect(x - r * 0.75, y - r * 0.75, r * 1.5, r * 1.5);
  else if (s.def.size === 'S') { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r * 0.8); ctx.lineTo(x - r, y + r * 0.8); ctx.closePath(); }
  else if (s.def.size === 'M') { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); }
  else { for (let i = 0; i < 6; i++) ctx.lineTo(x + Math.cos(i * 1.0472) * r, y + Math.sin(i * 1.0472) * r); ctx.closePath(); }
}

const A = {}, B = {};
function line(p, q, color, dash) {
  if (!project(p, 1, A) || !project(q, 1, B)) return;
  ctx.setLineDash(dash || []);
  ctx.strokeStyle = color;
  ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
  ctx.setLineDash([]);
}
function circle3D(c, R, color) {
  ctx.strokeStyle = color;
  ctx.beginPath();
  let pen = false;
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    if (!project(v.set(c.x + Math.cos(a) * R, c.y, c.z + Math.sin(a) * R), 1, A)) { pen = false; continue; }
    if (pen) ctx.lineTo(A.x, A.y); else ctx.moveTo(A.x, A.y);
    pen = true;
  }
  ctx.stroke();
}

function drawOverlay() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (!game.running) return;
  const { sim, player } = game;
  ctx.lineWidth = 1;

  if (game.tactical) {
    ctx.globalAlpha = 0.35;
    for (let i = 1; i <= 4; i++) circle3D(v2.set(0, 0, 0).clone(), (MAP.half * i) / 4, 'rgba(236,230,220,.35)');
    for (const s of sim.ships) if (visible(s) && Math.abs(s.pos.y) > 25) line(s.pos, new THREE.Vector3(s.pos.x, 0, s.pos.z), FACTIONS[s.faction].css);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffb25c';
    const o = {};
    for (const a of sim.asteroids) if (a.res > 0 && project(a.pos, 1, o)) { ctx.globalAlpha = 0.65; ctx.fillRect(o.x - 1.5, o.y - 1.5, 3, 3); }
    ctx.globalAlpha = 1;
  }

  // Órdenes de las naves seleccionadas
  const drawn = new Set();
  for (const s of game.selected) {
    if (s.dead) continue;
    const o = s.order;
    if (o.type === 'move' || o.type === 'attackmove') {
      ctx.globalAlpha = 0.45;
      line(s.pos, o.dest, o.type === 'move' ? FACTIONS[player].css : '#ff6a4d', [4, 6]);
    } else if (o.type === 'attack' && !drawn.has(o.target)) { drawn.add(o.target); ctx.globalAlpha = 0.6; line(s.pos, o.target.pos, '#ff6a4d', [4, 6]); }
    ctx.globalAlpha = 1;
  }

  for (const s of sim.ships) {
    if (!visible(s)) continue;
    const { x, y, r } = s.scr;
    if (x < -80 || y < -80 || x > W + 80 || y > H + 80) continue;
    const sel = game.selected.has(s), hov = game.hover === s;
    const col = FACTIONS[s.faction].css;
    if (r < 7) {
      ctx.globalAlpha = Math.min(1, (8 - r) / 4);
      icon(x, y, s);
      ctx.fillStyle = col;
      ctx.fill('evenodd');
      if (sel) { ctx.strokeStyle = '#fff'; ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    if (sel || hov) {
      const q = Math.max(9, r * 0.85), c = Math.max(4, q * 0.3);
      ctx.strokeStyle = sel ? '#fff' : col;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.moveTo(x + sx * q, y + sy * (q - c)); ctx.lineTo(x + sx * q, y + sy * q); ctx.lineTo(x + sx * (q - c), y + sy * q);
      }
      ctx.stroke();
    }
    if (sel || hov || sim.time - s.hitT < 3) {
      const w = Math.max(16, Math.min(110, r * 1.5)), k = s.hp / s.maxHp, yy = y - Math.max(12, r * 0.85) - 6;
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - w / 2 - 1, yy - 1, w + 2, 5);
      ctx.fillStyle = k < 0.35 ? '#ff6a4d' : col; ctx.fillRect(x - w / 2, yy, w * k, 3);
      if (s.type === 'collector' && mine(s)) { ctx.fillStyle = '#ffb25c'; ctx.fillRect(x - w / 2, yy + 5, (w * s.cargo) / s.def.cargo, 2); }
    }
  }
  const hv = game.hover;
  if (hv) {
    const o = {};
    if (project(hv.pos, hv.radius, o)) {
      ctx.font = '600 14px Saira, system-ui, sans-serif';
      ctx.textAlign = 'center';
      const t = hv.asteroid ? `Asteroide · ${Math.ceil(hv.res)} de mineral` : hv.def.name;
      const yy = o.y + Math.max(12, o.r * 0.9) + 18;
      ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 3; ctx.strokeText(t, o.x, yy); ctx.lineWidth = 1;
      ctx.fillStyle = hv.asteroid ? '#ffb25c' : FACTIONS[hv.faction].css;
      ctx.fillText(t, o.x, yy);
    }
  }

  // Punto de reunión
  const team = sim.teams[player];
  if (team.rally && game.selected.has(team.mother)) { circle3D(team.rally, 40, '#7dffb0'); line(team.mother.pos, team.rally, 'rgba(125,255,176,.5)', [4, 6]); }

  // Disco de movimiento
  if (game.mode && game.mode !== 'guard' && disc.valid) {
    const from = game.mode === 'rally' ? team.mother.pos : centroid(selection());
    const col = game.mode === 'attack' ? '#ff6a4d' : game.mode === 'rally' ? '#7dffb0' : FACTIONS[player].css;
    const base = new THREE.Vector3(from.x, disc.y, from.z);
    const R = Math.hypot(disc.pos.x - from.x, disc.pos.z - from.z);
    ctx.globalAlpha = 0.5; circle3D(base, R, col);
    ctx.globalAlpha = 0.9; line(from, disc.pos, col);
    circle3D(disc.pos, Math.max(10, cam.dist * 0.025), col);
    const flat = new THREE.Vector3(disc.pos.x, from.y, disc.pos.z);
    if (Math.abs(disc.pos.y - from.y) > 2) { line(disc.pos, flat, col); ctx.globalAlpha = 0.5; circle3D(new THREE.Vector3(from.x, from.y, from.z), R, col); }
    ctx.globalAlpha = 1;
    if (project(disc.pos, 1, A)) {
      ctx.font = '600 14px Saira, system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = col;
      const dh = Math.round(disc.pos.y - from.y);
      ctx.fillText(`${Math.round(from.distanceTo(disc.pos))} m${dh ? `  altura ${dh > 0 ? '+' : ''}${dh}` : ''}`, A.x + 14, A.y - 8);
    }
  }

  if (ptr.box) {
    const b = ptr.box;
    ctx.strokeStyle = FACTIONS[player].css; ctx.fillStyle = FACTIONS[player].css;
    ctx.globalAlpha = 0.12; ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    ctx.globalAlpha = 1; ctx.strokeRect(b.x0 + 0.5, b.y0 + 0.5, b.x1 - b.x0, b.y1 - b.y0);
  }
}

// ---------- Bucle ----------
export const ui = new UI({ game, cam, camera, startGame, select, selectType, selectArmy, command, focusOn, focusSelection, toggleTactical, visible, selection });

let prev = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - prev) / 1000);
  prev = now;
  const sdt = game.paused ? 0 : dt * game.speed;
  acc += sdt;
  const h = 1 / 60;
  let n = 0;
  while (acc >= h && n++ < 26) { game.sim.step(h); acc -= h; }
  if (n >= 26) acc = 0;
  shipTime.value += sdt;
  updateCamera(dt);
  syncShips(sdt);
  handleEvents();
  tickRocks(sdt);
  tickDust(camera);
  game.fx.update(sdt, game.sim, visible, H * renderer.getPixelRatio(), camera);
  game.hover = game.running && !ptr.down && !touches.size && matchMedia('(hover:hover)').matches ? pick(ptr.x, ptr.y) : null;
  if (game.mode && !ptr.lift) updateDisc();
  canvas.style.cursor = !game.running ? 'default' : game.mode ? 'crosshair' : game.hover ? 'pointer' : 'default';
  bloom.enabled = game.bloom;
  composer.render(dt);
  drawOverlay();
  ui.update(dt);
}

startGame('human', 'normal', true);
requestAnimationFrame(frame);
if (import.meta.env?.DEV) Object.assign(window, { game: Object.assign(game, { cameraRef: camera }), cam, THREE });
