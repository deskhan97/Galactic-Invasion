// Efectos: proyectiles instanciados, rayos, partículas, ondas expansivas y estelas.
import * as THREE from 'three';
import { FACTIONS } from './data.js';

const MAXP = 7000, MAXS = 900, TRAIL = 18, MAXT = 160;
const Z = new THREE.Vector3(0, 0, 1);
const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), M = new THREE.Matrix4();

export class FX {
  constructor(scene) {
    this.scene = scene;
    // Partículas
    this.p = { pos: new Float32Array(MAXP * 3), col: new Float32Array(MAXP * 4), size: new Float32Array(MAXP), vel: new Float32Array(MAXP * 3), life: new Float32Array(MAXP), max: new Float32Array(MAXP), s0: new Float32Array(MAXP), s1: new Float32Array(MAXP) };
    this.head = 0;
    const g = (this.pg = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.p.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('col', new THREE.BufferAttribute(this.p.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.p.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.pm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { h: { value: 800 } },
      vertexShader: 'attribute vec4 col; attribute float size; varying vec4 c; uniform float h; void main(){ c=col; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(size*h/max(-p.z,1.),700.); if(col.a<=0.) gl_Position=vec4(2.,2.,2.,1.); }',
      fragmentShader: 'varying vec4 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=pow(max(1.-d,0.),2.); gl_FragColor=vec4(c.rgb*(1.+a),a*c.a); }',
    });
    const pts = new THREE.Points(g, this.pm);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    scene.add(pts);

    // Proyectiles
    this.shots = {};
    const geo = new THREE.OctahedronGeometry(1, 0);
    for (const f in FACTIONS) {
      const m = new THREE.MeshBasicMaterial({ color: FACTIONS[f].shot, toneMapped: false });
      m.color.multiplyScalar(2.4);
      const im = new THREE.InstancedMesh(geo, m, MAXS);
      im.frustumCulled = false;
      im.count = 0;
      scene.add(im);
      this.shots[f] = im;
    }

    // Rayos y anillos
    this.beams = [];
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    this.rings = [];
    this.ringGeo = new THREE.RingGeometry(0.86, 1, 64);

    // Estelas
    this.trails = new Map();
    this.tp = new Float32Array(MAXT * TRAIL * 6);
    this.tc = new Float32Array(MAXT * TRAIL * 6);
    this.tg = new THREE.BufferGeometry();
    this.tg.setAttribute('position', new THREE.BufferAttribute(this.tp, 3).setUsage(THREE.DynamicDrawUsage));
    this.tg.setAttribute('color', new THREE.BufferAttribute(this.tc, 3).setUsage(THREE.DynamicDrawUsage));
    const tl = new THREE.LineSegments(this.tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    tl.frustumCulled = false;
    scene.add(tl);
    this.tt = 0;
  }

  emit(x, y, z, vx, vy, vz, r, g, b, life, s0, s1) {
    const i = this.head, p = this.p;
    this.head = (i + 1) % MAXP;
    p.pos.set([x, y, z], i * 3);
    p.vel.set([vx, vy, vz], i * 3);
    p.col.set([r, g, b, 1], i * 4);
    p.life[i] = p.max[i] = life;
    p.s0[i] = s0;
    p.s1[i] = s1;
    p.size[i] = s0;
  }

  hit(pos, faction, big) {
    const c = w.set(...new THREE.Color(FACTIONS[faction].shot).toArray());
    this.emit(pos.x, pos.y, pos.z, 0, 0, 0, c.x * 1.5, c.y * 1.5, c.z * 1.5, 0.15, big ? 26 : 9, 2);
    const n = big ? 12 : 3;
    for (let i = 0; i < n; i++) {
      v.randomDirection().multiplyScalar(20 + Math.random() * (big ? 70 : 35));
      this.emit(pos.x, pos.y, pos.z, v.x, v.y, v.z, 1.4, 0.8, 0.4, 0.3 + Math.random() * 0.4, big ? 4 : 2.2, 0.3);
    }
  }

  boom(pos, vel, radius, faction) {
    const R = radius;
    const alien = faction === 'alien';
    this.emit(pos.x, pos.y, pos.z, 0, 0, 0, 2.2, 2, 1.7, 0.35, R * 9, R * 3);
    this.emit(pos.x, pos.y, pos.z, vel.x * 0.3, vel.y * 0.3, vel.z * 0.3, alien ? 0.6 : 1.4, alien ? 1.3 : 0.6, 0.2, 0.9, R * 4, R * 8);
    const n = Math.min(260, 24 + R * 4);
    for (let i = 0; i < n; i++) {
      v.randomDirection().multiplyScalar(R * (0.6 + Math.random() * 3.2)).addScaledVector(vel, 0.4);
      const hot = Math.random();
      const life = 0.5 + Math.random() * (0.8 + R * 0.03);
      if (alien) this.emit(pos.x, pos.y, pos.z, v.x, v.y, v.z, 0.35 + hot * 0.6, 1.2, 0.2 + hot * 0.4, life, R * (0.4 + Math.random() * 0.7), 0.2);
      else this.emit(pos.x, pos.y, pos.z, v.x, v.y, v.z, 1.6, 0.5 + hot * 0.7, 0.12 + hot * 0.4, life, R * (0.4 + Math.random() * 0.7), 0.2);
    }
    if (R >= 8) this.ring(pos, R * (R > 50 ? 9 : 5), R > 50 ? 2.4 : 0.9, alien ? 0xb8ff70 : 0xffc890);
  }

  ring(pos, size, life, color, flat = false) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.copy(pos);
    if (flat) m.rotation.x = -Math.PI / 2;
    else m.quaternion.random();
    this.scene.add(m);
    this.rings.push({ m, t: 0, life, size, shrink: flat });
  }

  beam(from, to, faction) {
    const c = new THREE.Color(FACTIONS[faction].shot);
    const mk = (k, o) => {
      const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(k), toneMapped: false, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.frustumCulled = false;
      this.scene.add(m);
      return m;
    };
    this.beams.push({ from, to, t: 0, core: mk(3, 1), halo: mk(1, 0.35) });
  }

  minerBeam(from, to, faction) {
    // Chispas que fluyen del asteroide al recolector.
    if (Math.random() > 0.5) return;
    v.randomDirection().multiplyScalar(to.radius * 0.6).add(to.pos);
    w.copy(from.pos).sub(v);
    const alien = faction === 'alien';
    this.emit(v.x, v.y, v.z, w.x * 1.2, w.y * 1.2, w.z * 1.2, alien ? 0.6 : 1.3, alien ? 1.2 : 0.75, 0.25, 0.8, 5, 1.5);
  }

  update(dt, sim, visible, viewH, camera) {
    this.pm.uniforms.h.value = viewH / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const p = this.p;
    for (let i = 0; i < MAXP; i++) {
      if (p.life[i] <= 0) continue;
      p.life[i] -= dt;
      const k = Math.max(0, p.life[i] / p.max[i]);
      const j = i * 3;
      const drag = 1 - dt * 1.1;
      p.pos[j] += p.vel[j] * dt; p.pos[j + 1] += p.vel[j + 1] * dt; p.pos[j + 2] += p.vel[j + 2] * dt;
      p.vel[j] *= drag; p.vel[j + 1] *= drag; p.vel[j + 2] *= drag;
      p.col[i * 4 + 3] = k;
      p.size[i] = p.s1[i] + (p.s0[i] - p.s1[i]) * k;
    }
    for (const a of ['position', 'col', 'size']) this.pg.attributes[a].needsUpdate = true;

    const n = { human: 0, alien: 0 };
    for (const s of sim.shots) {
      if (n[s.faction] >= MAXS || !(visible(s.target) || visible(s.src))) continue;
      q.setFromUnitVectors(Z, v.copy(s.vel).normalize());
      if (s.kind === 'heavy') w.set(1.5, 1.5, 9);
      else if (s.kind === 'plasma') w.set(0.8, 0.8, 3.2);
      else w.set(0.45, 0.45, 6);
      this.shots[s.faction].setMatrixAt(n[s.faction]++, M.compose(s.pos, q, w));
    }
    for (const f in n) { this.shots[f].count = n[f]; this.shots[f].instanceMatrix.needsUpdate = true; }

    this.beams = this.beams.filter((b) => {
      b.t += dt;
      const k = 1 - b.t / 0.55;
      if (k <= 0) {
        for (const m of [b.core, b.halo]) { this.scene.remove(m); m.material.dispose(); }
        return false;
      }
      v.copy(b.from.pos).addScaledVector(b.from.fwd, b.from.radius * 0.95);
      w.copy(b.to.pos).sub(v);
      const L = w.length();
      q.setFromUnitVectors(Z, w.normalize());
      for (const [m, r] of [[b.core, 1.1], [b.halo, 3.6]]) {
        m.position.copy(v);
        m.quaternion.copy(q);
        m.scale.set(r * k, r * k, L);
      }
      return true;
    });

    this.rings = this.rings.filter((r) => {
      r.t += dt;
      const k = r.t / r.life;
      if (k >= 1) { this.scene.remove(r.m); r.m.material.dispose(); return false; }
      r.m.scale.setScalar(r.size * (r.shrink ? 1 - k * 0.8 : 1 - (1 - k) ** 3));
      r.m.material.opacity = (1 - k) * 0.8;
      return true;
    });

    this.updateTrails(dt, sim, visible);
  }

  updateTrails(dt, sim, visible) {
    this.tt += dt;
    const push = this.tt > 0.07;
    if (push) this.tt = 0;
    for (const s of sim.ships) {
      if (s.mother || !visible(s)) { this.trails.delete(s); continue; }
      let t = this.trails.get(s);
      if (!t) this.trails.set(s, (t = Array.from({ length: TRAIL }, () => s.pos.clone())));
      v.copy(s.pos).addScaledVector(s.fwd, -s.radius * 0.9);
      if (push) { const last = t.pop(); t.unshift(last.copy(v)); } else t[0].copy(v);
    }
    let o = 0;
    for (const [s, t] of this.trails) {
      if (s.dead) { this.trails.delete(s); continue; }
      if (o >= MAXT * TRAIL * 6 - TRAIL * 6) break;
      const alien = s.faction === 'alien';
      for (let i = 0; i < TRAIL - 1; i++) {
        const k0 = (1 - i / (TRAIL - 1)) ** 1.5 * 0.7, k1 = (1 - (i + 1) / (TRAIL - 1)) ** 1.5 * 0.7;
        t[i].toArray(this.tp, o); t[i + 1].toArray(this.tp, o + 3);
        const r = alien ? 0.45 : 0.25, g = alien ? 0.95 : 0.6, b = alien ? 0.2 : 1;
        this.tc[o] = r * k0; this.tc[o + 1] = g * k0; this.tc[o + 2] = b * k0;
        this.tc[o + 3] = r * k1; this.tc[o + 4] = g * k1; this.tc[o + 5] = b * k1;
        o += 6;
      }
    }
    this.tg.setDrawRange(0, o / 3);
    this.tg.attributes.position.needsUpdate = true;
    this.tg.attributes.color.needsUpdate = true;
  }
}
