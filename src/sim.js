// Simulación pura del juego: sin DOM ni renderizado, así puede ejecutarse en Node para pruebas.
import { Vector3 as V3, Quaternion, Matrix4 } from 'three';
import { SHIPS, MAP, POP_CAP, START_RES, MAX_QUEUE, TECHS } from './data.js';
import { AI } from './ai.js';

const UP = new V3(0, 1, 0);
const ZERO = new V3();
const SENSOR = { S: 480, M: 520, L: 600, XL: 720 };
const MOTHER_SENSOR = 1000;

const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3();
const _q = new Quaternion(), _m = new Matrix4();

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const enemyOf = (f) => (f === 'human' ? 'alien' : 'human');

export const FORMATIONS = ['delta', 'muro', 'esfera'];

// Posiciones relativas (x: derecha, y: arriba, z: delante) para n naves separadas `s`.
function formationSlots(kind, n, s) {
  const out = [];
  if (kind === 'muro') {
    const w = Math.ceil(Math.sqrt(n * 1.8));
    const rows = Math.ceil(n / w);
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / w);
      const inRow = Math.min(w, n - r * w);
      out.push(new V3(((i % w) - (inRow - 1) / 2) * s, (r - (rows - 1) / 2) * s, 0));
    }
  } else if (kind === 'esfera') {
    const R = n < 2 ? 0 : s * Math.sqrt(n) * 0.42;
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.39996;
      out.push(new V3(Math.cos(a) * r * R, y * R, Math.sin(a) * r * R));
    }
  } else {
    for (let i = 0; i < n; i++) {
      const k = Math.ceil(i / 2);
      const side = i % 2 ? 1 : -1;
      out.push(new V3(side * k * s * 0.85, 0, -k * s * 0.7));
    }
  }
  return out;
}

export class Sim {
  constructor({ ai = {}, seed = MAP.seed } = {}) {
    this.rnd = mulberry(seed);
    this.time = 0;
    this.nextId = 1;
    this.ships = [];
    this.byId = new Map();
    this.asteroids = [];
    this.shots = [];
    this.events = [];
    this.winner = null;
    this.teams = {};
    this.visTimer = 0;
    for (const f of ['human', 'alien']) {
      this.teams[f] = {
        faction: f, res: START_RES, mined: 0, income: 1, queue: [], progress: 0,
        rally: null, mother: null, kills: 0, lost: 0, built: 0,
        // Copia propia de las estadísticas: la investigación la modifica y afecta a las naves ya construidas.
        defs: structuredClone(SHIPS[f]), tech: {}, research: null, techs: 0,
      };
    }
    this.genMap();
    for (const f of ['human', 'alien']) this.spawnBase(f);
    this.ais = Object.entries(ai).map(([f, level]) => new AI(this, f, level));
    this.updateVision();
  }

  genMap() {
    const r = this.rnd;
    MAP.fields.forEach(([x, y, z, R, n, rich], field) => {
      for (let i = 0; i < n; i++) {
        const radius = 13 + r() * 17;
        const pos = new V3();
        for (let t = 0; t < 40; t++) {
          const a = r() * Math.PI * 2;
          const d = Math.sqrt(r()) * R;
          pos.set(x + Math.cos(a) * d, y + (r() - 0.5) * R * 0.5, z + Math.sin(a) * d);
          if (this.asteroids.every((o) => o.pos.distanceTo(pos) > o.radius + radius + 24)) break;
        }
        const res = Math.round(radius * 75 * rich);
        this.asteroids.push({ id: this.nextId++, asteroid: true, field, pos, radius, res, max: res, variant: (r() * 4) | 0, spin: r() * 6 });
      }
    });
  }

  spawnBase(f) {
    const base = new V3(...MAP.bases[f]);
    const face = new V3(-Math.sign(base.x), 0, 0);
    const mother = this.spawn(f, 'mothership', base, face);
    this.teams[f].mother = mother;
    const right = new V3().crossVectors(face, UP);
    MAP.start.forEach((type, i) => {
      const p = base.clone().addScaledVector(face, 130).addScaledVector(right, (i - MAP.start.length / 2 + 0.5) * 26);
      const s = this.spawn(f, type, p, face);
      if (type === 'collector') this.autoMine(s);
    });
  }

  spawn(faction, type, pos, face) {
    const def = this.teams[faction].defs[type];
    const s = {
      id: this.nextId++, faction, type, def, radius: def.radius, mother: type === 'mothership',
      pos: pos.clone(), vel: new V3(), quat: new Quaternion(), fwd: face.clone().normalize(), bank: 0,
      hp: def.hp, maxHp: def.hp, dead: false,
      order: { type: 'idle' }, anchor: pos.clone(), target: null, scan: this.rnd() * 0.4,
      cds: def.weapons.map(() => this.rnd() * 0.5), wTargets: def.weapons.map(() => null),
      cargo: 0, mining: false, breakT: 0, breakTo: new V3(), hitT: -99, throttle: 0,
      seen: { human: faction === 'human', alien: faction === 'alien' },
    };
    s.quat.setFromRotationMatrix(_m.lookAt(s.fwd, ZERO, UP));
    this.ships.push(s);
    this.byId.set(s.id, s);
    return s;
  }

  // ---------- Consultas ----------
  pop(f) {
    let n = 0;
    for (const s of this.ships) if (s.faction === f) n += s.def.pop;
    for (const t of this.teams[f].queue) n += SHIPS[f][t].pop;
    return n;
  }

  nearestAsteroid(pos, field = -1) {
    let best = null, bd = Infinity;
    for (const a of this.asteroids) {
      if (a.res <= 0) continue;
      const d = a.pos.distanceTo(pos) + (a.field === field ? -300 : 0);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  nearestEnemy(s, range, pos = s.pos) {
    let best = null, bs = Infinity;
    const w = s.def.weapons[0];
    for (const e of this.ships) {
      if (e.faction === s.faction || e.dead) continue;
      const d = e.pos.distanceTo(pos) - e.radius;
      if (d > range) continue;
      // Prefiere objetivos cercanos contra los que su arma es eficaz.
      const score = d / (w ? w.mult[e.def.size] : 1) + (e.type === 'collector' ? 40 : 0);
      if (score < bs) { bs = score; best = e; }
    }
    return best;
  }

  // ---------- Órdenes ----------
  autoMine(s) {
    const a = this.nearestAsteroid(s.pos);
    if (a) this.setOrder(s, { type: 'mine', asteroid: a });
  }

  setOrder(s, order) {
    s.order = order;
    s.target = order.type === 'attack' ? order.target : null;
    s.breakT = 0;
    s.mining = false;
    if (order.type === 'idle') s.anchor.copy(s.pos);
  }

  orderMove(ships, dest, { attack = false, formation = 'delta' } = {}) {
    if (!ships.length) return;
    dest = dest.clone();
    const flat = _a.set(dest.x, 0, dest.z);
    if (flat.length() > MAP.half) { flat.setLength(MAP.half); dest.x = flat.x; dest.z = flat.z; }
    dest.y = Math.max(-900, Math.min(900, dest.y));
    const list = [...ships].sort((p, q) => q.radius - p.radius);
    const center = new V3();
    let maxR = 0, cap = Infinity;
    for (const s of list) { center.add(s.pos); maxR = Math.max(maxR, s.radius); cap = Math.min(cap, s.def.speed); }
    center.divideScalar(list.length);
    const f = dest.clone().sub(center).setY(0);
    if (f.lengthSq() < 1) f.copy(list[0].fwd).setY(0);
    if (f.lengthSq() < 1e-4) f.set(0, 0, 1);
    f.normalize();
    const right = new V3().crossVectors(f, UP);
    const slots = formationSlots(formation, list.length, Math.max(20, maxR * 2.6));
    list.forEach((s, i) => {
      const o = slots[i];
      const p = dest.clone().addScaledVector(right, o.x).addScaledVector(UP, o.y).addScaledVector(f, o.z);
      const armed = s.def.weapons.length > 0;
      this.setOrder(s, { type: attack && armed ? 'attackmove' : 'move', dest: p, cap, face: f.clone() });
    });
  }

  orderAttack(ships, target) {
    for (const s of ships) if (s.def.weapons.length) this.setOrder(s, { type: 'attack', target });
  }

  orderMine(ships, asteroid) {
    for (const s of ships) if (s.type === 'collector') this.setOrder(s, { type: 'mine', asteroid });
  }

  orderGuard(ships, target) {
    const list = ships.filter((s) => s !== target && s.def.weapons.length && !s.mother);
    list.forEach((s, i) => {
      const a = (i / list.length) * Math.PI * 2;
      const R = target.radius * 1.5 + s.radius * 2 + 18;
      this.setOrder(s, { type: 'guard', target, offset: new V3(Math.cos(a) * R, (i % 2 ? 1 : -1) * R * 0.25, Math.sin(a) * R) });
    });
  }

  orderDock(ships) {
    for (const s of ships) if (s.type === 'collector') this.setOrder(s, { type: 'mine', asteroid: this.nearestAsteroid(s.pos), returning: true });
  }

  orderStop(ships) {
    for (const s of ships) this.setOrder(s, { type: 'idle' });
  }

  build(f, type) {
    const t = this.teams[f], d = SHIPS[f][type];
    if (!d?.cost || t.mother.dead) return 'no';
    if (!this.unlocked(f, type)) return 'tech';
    if (t.queue.length >= MAX_QUEUE) return 'cola';
    if (t.res < d.cost) return 'mineral';
    if (this.pop(f) + d.pop > POP_CAP) return 'flota';
    t.res -= d.cost;
    t.queue.push(type);
    return null;
  }

  cancel(f, i) {
    const t = this.teams[f];
    if (i < 0 || i >= t.queue.length) return;
    t.res += SHIPS[f][t.queue[i]].cost;
    t.queue.splice(i, 1);
    if (i === 0) t.progress = 0;
  }

  // ---------- Investigación ----------
  techLevel(f, id) { return this.teams[f].tech[id] || 0; }

  nextTech(f, id) { return TECHS[f][id].levels[this.techLevel(f, id)] || null; }

  unlocked(f, type) {
    const i = TECHS[f].shipyard.levels.findIndex((l) => l.unlock === type);
    return i < 0 || this.techLevel(f, 'shipyard') > i;
  }

  // Devuelve null si empieza, o el motivo por el que no puede.
  startResearch(f, id) {
    const t = this.teams[f], n = this.nextTech(f, id);
    if (!n || t.mother.dead) return 'no';
    if (t.research) return 'ocupado';
    if (this.techLevel(f, 'shipyard') < n.req) return 'req';
    if (t.res < n.cost) return 'mineral';
    t.res -= n.cost;
    t.research = { id, progress: 0, cost: n.cost, time: n.time };
    return null;
  }

  cancelResearch(f) {
    const t = this.teams[f];
    if (!t.research) return;
    t.res += t.research.cost;
    t.research = null;
  }

  updateResearch(t, dt) {
    const r = t.research;
    if (!r) return;
    if (t.mother.dead) { t.research = null; return; }
    r.progress += dt / r.time;
    if (r.progress < 1) return;
    t.research = null;
    this.completeTech(t.faction, r.id);
  }

  completeTech(f, id) {
    const t = this.teams[f];
    const done = this.nextTech(f, id);
    if (!done) return;
    t.tech[id] = this.techLevel(f, id) + 1;
    t.techs++;
    this.applyTech(t);
    this.events.push({ t: 'tech', faction: f, id, level: t.tech[id] });
  }

  applyTech(t) {
    const m = { dmg: 1, hp: 1, speed: 1, mine: 1, range: 1, regen: 1 };
    for (const id in t.tech) for (const k in TECHS[t.faction][id].mods) m[k] += TECHS[t.faction][id].mods[k] * t.tech[id];
    for (const type in t.defs) {
      if (type === 'mothership') continue;
      const d = t.defs[type], b = SHIPS[t.faction][type];
      d.hp = Math.round(b.hp * m.hp);
      d.speed = b.speed * m.speed;
      if (b.regen) d.regen = b.regen * m.regen;
      if (b.cargo) { d.cargo = Math.round(b.cargo * m.mine); d.mineRate = b.mineRate * m.mine; }
      b.weapons.forEach((w, i) => { d.weapons[i].dmg = w.dmg * m.dmg; d.weapons[i].range = w.range * m.range; });
    }
    for (const s of this.ships) {
      if (s.faction !== t.faction || s.dead || s.maxHp === s.def.hp) continue;
      s.hp *= s.def.hp / s.maxHp;
      s.maxHp = s.def.hp;
    }
  }

  // ---------- Bucle ----------
  step(dt) {
    if (this.winner) dt *= 0.35; // cámara lenta al terminar
    this.time += dt;
    if (!this.winner) for (const ai of this.ais) ai.update(dt);
    for (const f in this.teams) {
      this.updateProduction(this.teams[f], dt);
      this.updateResearch(this.teams[f], dt);
    }
    for (const s of this.ships) if (!s.dead) this.updateShip(s, dt);
    this.separate();
    this.updateShots(dt);
    this.visTimer -= dt;
    if (this.visTimer <= 0) { this.visTimer = 0.25; this.updateVision(); }
    if (this.ships.some((s) => s.dead)) {
      this.ships = this.ships.filter((s) => {
        if (s.dead) this.byId.delete(s.id);
        return !s.dead;
      });
    }
  }

  updateProduction(t, dt) {
    if (!t.queue.length || t.mother.dead) { t.progress = 0; return; }
    const type = t.queue[0];
    t.progress += dt / SHIPS[t.faction][type].time;
    if (t.progress < 1) return;
    t.progress = 0;
    t.queue.shift();
    t.built++;
    const m = t.mother;
    const def = SHIPS[t.faction][type];
    const out = m.fwd.clone();
    const s = this.spawn(t.faction, type, m.pos.clone().addScaledVector(out, m.radius * 1.05 + def.radius), out);
    s.vel.copy(out).multiplyScalar(def.speed * 0.6);
    if (type === 'collector' && !t.rally) this.autoMine(s);
    else {
      const a = this.rnd() * Math.PI * 2, r = 20 + this.rnd() * 70;
      const base = t.rally ? t.rally.clone() : m.pos.clone().addScaledVector(out, m.radius + 170);
      const right = _a.crossVectors(out, UP);
      base.addScaledVector(right, Math.cos(a) * r).addScaledVector(UP, Math.sin(a) * r * 0.5);
      this.setOrder(s, { type: 'move', dest: base });
    }
    this.events.push({ t: 'built', ship: s });
  }

  updateShip(s, dt) {
    const o = s.order;
    s.mining = false;
    if (s.def.regen && s.hp < s.maxHp) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * s.def.regen * dt);
    if (s.target?.dead) s.target = null;

    const armed = s.def.weapons.length > 0;
    const mainR = armed ? s.def.weapons[0].range : 0;
    s.scan -= dt;
    if (armed && s.scan <= 0) {
      s.scan = 0.35 + this.rnd() * 0.2;
      this.scanTargets(s, mainR);
    }

    switch (o.type) {
      case 'move':
        if (this.fly(s, o.dest, dt, o.cap)) this.arrive(s, o);
        break;
      case 'attackmove':
        if (s.target) this.engage(s, s.target, dt);
        else if (this.fly(s, o.dest, dt, o.cap)) this.arrive(s, o);
        break;
      case 'attack':
        if (!s.target) this.setOrder(s, { type: 'idle' });
        else if (!s.target.seen[s.faction]) this.setOrder(s, { type: 'attackmove', dest: s.target.pos.clone() });
        else this.engage(s, s.target, dt);
        break;
      case 'guard':
        if (o.target.dead) this.setOrder(s, { type: 'idle' });
        else if (s.target) this.engage(s, s.target, dt);
        else this.fly(s, _d.copy(o.target.pos).add(o.offset), dt);
        break;
      case 'mine':
        this.mine(s, o, dt);
        break;
      default:
        if (s.target && !s.mother) this.engage(s, s.target, dt);
        else this.fly(s, s.anchor, dt, Infinity, o.face);
    }
    s.pos.addScaledVector(s.vel, dt);
    if (armed) this.fireWeapons(s, dt);
  }

  arrive(s, o) {
    this.setOrder(s, { type: 'idle', face: o.face });
    s.anchor.copy(o.dest);
  }

  scanTargets(s, mainR) {
    const o = s.order;
    if (o.type !== 'attack') {
      if (o.type === 'move') s.target = null;
      else {
        const origin = o.type === 'guard' ? o.target.pos : o.type === 'idle' ? s.anchor : s.pos;
        const leash = s.mother ? mainR : Math.max(260, mainR * 1.4);
        const keep = s.target && s.target.pos.distanceTo(origin) - s.target.radius < leash * 1.35;
        if (!keep || this.rnd() < 0.25) s.target = this.nearestEnemy(s, leash, origin);
      }
    }
    // Cada torreta elige objetivo propio: el principal si llega; si no, el mejor a tiro.
    s.def.weapons.forEach((w, i) => {
      const t = s.target;
      const main = t && t.pos.distanceTo(s.pos) - t.radius <= w.range;
      if (main && (i === 0 || w.mult[t.def.size] >= 0.8)) s.wTargets[i] = t;
      else s.wTargets[i] = this.bestFor(s, w) || (main ? t : null);
    });
  }

  bestFor(s, w) {
    let best = null, bs = Infinity;
    for (const e of this.ships) {
      if (e.faction === s.faction || e.dead) continue;
      const d = e.pos.distanceTo(s.pos) - e.radius;
      if (d > w.range) continue;
      const k = d / w.mult[e.def.size];
      if (k < bs) { bs = k; best = e; }
    }
    return best;
  }

  engage(s, t, dt) {
    const w = s.def.weapons[0];
    const dist = s.pos.distanceTo(t.pos) - t.radius;
    if (s.def.size === 'S') {
      // Pasadas de ataque: acercarse, disparar, romper y volver.
      if (s.breakT > 0) {
        s.breakT -= dt;
        this.fly(s, s.breakTo, dt, Infinity, null, true);
        return;
      }
      if (dist < 26 + s.radius) {
        s.breakT = 0.9 + this.rnd() * 0.9;
        _c.set(this.rnd() - 0.5, this.rnd() - 0.5, this.rnd() - 0.5).normalize();
        s.breakTo.copy(s.fwd).addScaledVector(_c, 1.6).normalize().multiplyScalar(w.range * 2).add(s.pos);
      }
      _d.copy(t.pos).addScaledVector(t.vel, Math.min(1, dist / 300));
      this.fly(s, _d, dt, Infinity, null, true);
      return;
    }
    const hold = w.range * 0.78;
    if (dist > hold) this.fly(s, t.pos, dt, Infinity, null, true);
    else {
      this.turn(s, _d.copy(t.pos).sub(s.pos).normalize(), dt);
      // Las corbetas orbitan; las grandes se detienen y encaran.
      const v = s.def.size === 'M' ? _b.crossVectors(s.fwd, UP).multiplyScalar(s.def.speed * 0.45 * (s.id % 2 ? 1 : -1)) : _b.set(0, 0, 0);
      s.vel.lerp(v, Math.min(1, dt * 1.2));
      s.throttle = s.vel.length() / s.def.speed;
    }
  }

  turn(s, dir, dt) {
    _q.setFromRotationMatrix(_m.lookAt(dir, ZERO, Math.abs(dir.y) > 0.98 ? _c.set(s.fwd.x, 0, s.fwd.z + 0.01).normalize() : UP));
    const side = s.fwd.x * dir.z - s.fwd.z * dir.x;
    s.quat.rotateTowards(_q, s.def.turn * dt);
    s.fwd.set(0, 0, 1).applyQuaternion(s.quat);
    s.bank += (Math.max(-1, Math.min(1, side * 1.5)) - s.bank) * Math.min(1, dt * 3);
  }

  // Vuela hacia dest. Devuelve true al llegar. `pass`: no frena al acercarse.
  fly(s, dest, dt, cap = Infinity, face = null, pass = false, ignore = null) {
    _a.copy(dest).sub(s.pos);
    const dist = _a.length();
    const eps = Math.max(3, s.radius * 0.35);
    if (dist < eps && !pass) {
      s.vel.multiplyScalar(Math.max(0, 1 - dt * 2.5));
      s.throttle *= 1 - Math.min(1, dt * 2);
      if (face) this.turn(s, face, dt);
      else s.bank *= 1 - Math.min(1, dt * 2);
      return true;
    }
    const max = Math.min(s.def.speed, cap || Infinity);
    _a.divideScalar(dist || 1);
    this.avoid(s, _a, dist, max, ignore);
    this.turn(s, _a, dt);
    const align = Math.max(0, s.fwd.dot(_a));
    let sp = max * (pass ? 0.35 + 0.65 * align : align * align);
    if (!pass) sp = Math.min(sp, Math.max(4, dist * s.def.turn * 0.8));
    s.throttle += (sp / s.def.speed - s.throttle) * Math.min(1, dt * 3);
    s.vel.lerp(_b.copy(s.fwd).multiplyScalar(sp), Math.min(1, dt * (s.def.size === 'S' ? 4 : 1.8)));
    return false;
  }

  // Desvía la dirección para rodear asteroides y naves nodriza.
  avoid(s, dir, dist, speed, ignore) {
    const look = Math.min(dist, speed * 2.5 + s.radius * 2 + 30);
    const test = (o) => {
      if (o === s || o === ignore || o === s.order.target) return;
      _b.copy(o.pos).sub(s.pos);
      const along = _b.dot(dir);
      const R = o.radius * 1.15 + s.radius + 6;
      if (along <= 0 || along > look + R) return;
      _c.copy(dir).multiplyScalar(along).sub(_b); // del centro al punto más cercano del rayo
      const off = _c.length();
      if (off >= R) return;
      if (off < 0.5) _c.crossVectors(dir, UP).addScaledVector(UP, 0.4);
      _c.normalize();
      dir.addScaledVector(_c, (1.3 * (R - off)) / R + 0.25).normalize();
    };
    for (const a of this.asteroids) test(a);
    test(this.teams.human.mother);
    test(this.teams.alien.mother);
  }

  mine(s, o, dt) {
    const team = this.teams[s.faction];
    if (s.cargo >= s.def.cargo) o.returning = true;
    if (o.returning) {
      const m = team.mother;
      if (m.dead) { this.setOrder(s, { type: 'idle' }); return; }
      const reach = m.radius * 0.8 + s.radius + 14;
      if (s.pos.distanceTo(m.pos) < reach) {
        const gain = Math.round(s.cargo * team.income);
        team.res += gain;
        team.mined += gain;
        if (gain) this.events.push({ t: 'deposit', faction: s.faction, pos: s.pos.clone(), n: gain });
        s.cargo = 0;
        o.returning = false;
        if (!o.asteroid) this.setOrder(s, { type: 'idle' });
      } else this.fly(s, m.pos, dt, Infinity, null, true, m);
      return;
    }
    if (!o.asteroid || o.asteroid.res <= 0) {
      o.asteroid = this.nearestAsteroid(o.asteroid ? o.asteroid.pos : s.pos, o.asteroid?.field);
      if (!o.asteroid) {
        if (s.cargo > 0) o.returning = true;
        else this.setOrder(s, { type: 'idle' });
        return;
      }
    }
    const a = o.asteroid;
    if (s.pos.distanceTo(a.pos) < a.radius + s.radius + 16) {
      s.vel.multiplyScalar(Math.max(0, 1 - dt * 3));
      s.throttle *= 1 - Math.min(1, dt * 3);
      this.turn(s, _d.copy(a.pos).sub(s.pos).normalize(), dt);
      const n = Math.min(s.def.mineRate * dt, a.res, s.def.cargo - s.cargo);
      a.res -= n;
      if (a.res < 0.01) a.res = 0;
      s.cargo += n;
      if (s.def.cargo - s.cargo < 0.01) s.cargo = s.def.cargo;
      s.mining = true;
    } else this.fly(s, a.pos, dt, Infinity, null, true, a);
  }

  fireWeapons(s, dt) {
    s.def.weapons.forEach((w, i) => {
      s.cds[i] -= dt;
      const t = s.wTargets[i];
      if (!t || t.dead || s.cds[i] > 0) return;
      const d = _a.copy(t.pos).sub(s.pos).length();
      if (d - t.radius > w.range) return;
      _a.divideScalar(d || 1);
      const cone = s.def.size === 'S' ? 0.86 : w.kind === 'heavy' || w.kind === 'beam' ? 0.92 : -1;
      if (s.fwd.dot(_a) < cone) return;
      s.cds[i] = w.cd * (0.9 + this.rnd() * 0.2);
      const from = s.pos.clone().addScaledVector(_a, s.radius * 0.8);
      if (w.kind === 'beam') {
        this.events.push({ t: 'beam', from: s, to: t, faction: s.faction });
        this.damage(t, w.dmg * w.mult[t.def.size], s, t.pos);
        return;
      }
      const tof = d / w.speed;
      const aim = t.pos.clone().addScaledVector(t.vel, tof).addScaledVector(s.vel, -tof * 0);
      const spread = d * 0.012;
      aim.x += (this.rnd() - 0.5) * spread; aim.y += (this.rnd() - 0.5) * spread; aim.z += (this.rnd() - 0.5) * spread;
      this.shots.push({
        kind: w.kind, faction: s.faction, pos: from, vel: aim.sub(from).setLength(w.speed),
        life: (w.range * 1.35 + t.radius) / w.speed, dmg: w.dmg * w.mult[t.def.size], target: t, src: s,
      });
      this.events.push({ t: 'shot', kind: w.kind, faction: s.faction, pos: from });
    });
  }

  updateShots(dt) {
    let n = 0;
    for (const p of this.shots) {
      const t = p.target;
      p.life -= dt;
      if (p.life <= 0) continue;
      if (!t.dead) {
        if (p.kind === 'heavy') { // ligero guiado
          _a.copy(t.pos).sub(p.pos).setLength(p.vel.length());
          p.vel.lerp(_a, Math.min(1, dt * 2)).setLength(_a.length());
        }
        // Distancia del objetivo al segmento recorrido en este paso.
        const L = p.vel.length() * dt;
        _b.copy(p.vel).normalize();
        const k = Math.max(0, Math.min(L, _a.copy(t.pos).sub(p.pos).dot(_b)));
        _c.copy(p.pos).addScaledVector(_b, k);
        if (_c.distanceTo(t.pos) < t.radius * 0.75 + 2) {
          this.damage(t, p.dmg, p.src, _c, p.kind);
          continue;
        }
      }
      p.pos.addScaledVector(p.vel, dt);
      this.shots[n++] = p;
    }
    this.shots.length = n;
  }

  damage(t, dmg, src, at, kind = 'beam') {
    if (t.dead) return;
    t.hp -= dmg;
    this.events.push({ t: 'hit', pos: at.clone(), kind, faction: src.faction });
    if (this.time - t.hitT > 8) this.events.push({ t: 'alert', ship: t });
    t.hitT = this.time;
    if (t.hp > 0) {
      // Responder al fuego si estaba ocioso o escoltando.
      if (!t.target && !src.dead && t.def.weapons.length && !t.mother && ['idle', 'guard', 'attackmove'].includes(t.order.type)) t.target = src;
      return;
    }
    t.hp = 0;
    t.dead = true;
    this.teams[t.faction].lost++;
    this.teams[src.faction].kills++;
    this.events.push({ t: 'boom', ship: t });
    if (t.mother && !this.winner) {
      this.winner = enemyOf(t.faction);
      this.events.push({ t: 'win', winner: this.winner });
    }
  }

  separate() {
    const S = this.ships;
    for (let i = 0; i < S.length; i++) {
      const a = S[i];
      for (let j = i + 1; j < S.length; j++) {
        const b = S[j];
        const min = (a.radius + b.radius) * 0.95;
        const dx = b.pos.x - a.pos.x;
        if (dx > min || dx < -min) continue;
        const dz = b.pos.z - a.pos.z;
        if (dz > min || dz < -min) continue;
        const dy = b.pos.y - a.pos.y;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.01;
        const push = (min - d) * 0.25;
        const ma = a.radius ** 3, mb = b.radius ** 3;
        const wa = mb / (ma + mb), wb = ma / (ma + mb);
        const nx = d2 < 0.01 ? 1 : dx / d, ny = d2 < 0.01 ? 0 : dy / d, nz = d2 < 0.01 ? 0 : dz / d;
        a.pos.x -= nx * push * wa; a.pos.y -= ny * push * wa; a.pos.z -= nz * push * wa;
        b.pos.x += nx * push * wb; b.pos.y += ny * push * wb; b.pos.z += nz * push * wb;
      }
      for (const r of this.asteroids) {
        const min = r.radius + a.radius * 0.8;
        if (a.pos.distanceToSquared(r.pos) >= min * min) continue;
        _a.copy(a.pos).sub(r.pos);
        const d = _a.length() || 1;
        a.pos.addScaledVector(_a, ((min - d) / d) * 0.3);
      }
    }
  }

  updateVision() {
    for (const s of this.ships) {
      const f = enemyOf(s.faction);
      let seen = false;
      for (const e of this.ships) {
        if (e.faction !== f) continue;
        const R = e.mother ? MOTHER_SENSOR : SENSOR[e.def.size];
        if (e.pos.distanceToSquared(s.pos) < R * R) { seen = true; break; }
      }
      s.seen[f] = seen;
    }
  }
}
