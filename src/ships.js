// Modelos procedurales de naves. Todos miran hacia +Z y caben en una esfera de radio 1;
// después se escalan con el radio de la nave.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHIPS } from './data.js';

const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sph: new THREE.SphereGeometry(0.5, 20, 14),
  cone: new THREE.ConeGeometry(0.5, 1, 14).rotateX(Math.PI / 2), // punta hacia +Z
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14).rotateX(Math.PI / 2), // eje Z
  torus: new THREE.TorusGeometry(0.5, 0.045, 8, 40), // eje Z
  ico: new THREE.IcosahedronGeometry(0.5, 1),
};

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.5, flatShading: true, ...o });
const glow = (color, k = 1.6) => {
  const m = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  m.color.multiplyScalar(k);
  return m;
};

const MATS = {
  human: {
    hull: std(0xb9b6ae),
    dark: std(0x4a4a4e, { metalness: 0.7 }),
    accent: std(0x2f7fd6, { metalness: 0.3, roughness: 0.6 }),
    glow: glow(0x66ccff),
    light: glow(0xffe2a0, 1.2),
  },
  alien: {
    hull: std(0x5a2f72, { metalness: 0.25, roughness: 0.65 }),
    dark: std(0x231030, { metalness: 0.3, roughness: 0.7 }),
    accent: std(0x8d3fb0, { metalness: 0.2, roughness: 0.5 }),
    glow: glow(0x9dff4d),
    light: glow(0xd8ff7a, 1.3),
  },
};

function P(g, geo, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}

// Estela del motor: cono con la punta hacia atrás, anclado en z (popa).
function engine(g, m, x, y, z, s) {
  const e = P(g, G.cone, m.glow, x, y, z - s, s, s, s * 2, 0, Math.PI, 0);
  e.userData.z0 = z;
  e.userData.s = s;
  g.userData.engines.push(e);
}

const H = {
  fighter(g, m) {
    P(g, G.cone, m.hull, 0, 0, 0.45, 0.38, 0.26, 1.1);
    P(g, G.box, m.hull, 0, 0, -0.3, 0.4, 0.26, 0.7);
    P(g, G.box, m.accent, 0, 0, -0.35, 1.9, 0.05, 0.5);
    P(g, G.box, m.dark, 0.93, 0.1, -0.4, 0.05, 0.34, 0.6);
    P(g, G.box, m.dark, -0.93, 0.1, -0.4, 0.05, 0.34, 0.6);
    P(g, G.sph, m.light, 0, 0.12, 0.25, 0.16, 0.12, 0.3);
    engine(g, m, 0, 0, -0.65, 0.2);
  },
  corvette(g, m) {
    P(g, G.box, m.hull, 0, 0, 0, 0.5, 0.34, 1.6);
    P(g, G.cone, m.hull, 0, 0, 0.95, 0.5, 0.34, 0.4);
    P(g, G.box, m.accent, 0.42, 0, -0.2, 0.3, 0.2, 1.0);
    P(g, G.box, m.accent, -0.42, 0, -0.2, 0.3, 0.2, 1.0);
    P(g, G.cyl, m.dark, 0, 0.24, 0.2, 0.2, 0.2, 0.5);
    P(g, G.box, m.dark, 0, 0.2, -0.5, 0.26, 0.16, 0.36);
    engine(g, m, 0.42, 0, -0.7, 0.18);
    engine(g, m, -0.42, 0, -0.7, 0.18);
  },
  collector(g, m) {
    P(g, G.box, m.hull, 0, 0, -0.1, 0.7, 0.5, 1.2);
    P(g, G.cyl, m.dark, 0, -0.05, 0.7, 0.7, 0.55, 0.5);
    P(g, G.sph, m.accent, 0, 0.32, -0.25, 0.6, 0.45, 0.7);
    P(g, G.box, m.dark, 0.5, -0.1, 0.1, 0.25, 0.18, 0.9);
    P(g, G.box, m.dark, -0.5, -0.1, 0.1, 0.25, 0.18, 0.9);
    P(g, G.cyl, m.light, 0, -0.05, 0.96, 0.4, 0.3, 0.03);
    engine(g, m, 0.25, 0, -0.7, 0.16);
    engine(g, m, -0.25, 0, -0.7, 0.16);
  },
  frigate(g, m) {
    P(g, G.box, m.hull, 0, 0, 0, 0.36, 0.3, 1.8);
    P(g, G.box, m.hull, 0, 0, 0.75, 0.22, 0.2, 0.5);
    P(g, G.box, m.accent, 0.24, 0, 0.1, 0.12, 0.38, 1.1);
    P(g, G.box, m.accent, -0.24, 0, 0.1, 0.12, 0.38, 1.1);
    P(g, G.box, m.dark, 0, 0.24, -0.45, 0.2, 0.2, 0.4);
    P(g, G.box, m.light, 0, 0.3, -0.26, 0.16, 0.04, 0.02);
    P(g, G.cyl, m.dark, 0, 0.2, 0.3, 0.12, 0.12, 0.5);
    P(g, G.cyl, m.dark, 0, -0.2, 0.3, 0.12, 0.12, 0.5);
    P(g, G.box, m.dark, 0, 0, -0.8, 0.46, 0.36, 0.3);
    engine(g, m, 0.13, 0, -0.95, 0.12);
    engine(g, m, -0.13, 0, -0.95, 0.12);
  },
  destroyer(g, m) {
    P(g, G.box, m.hull, 0, 0, -0.1, 0.34, 0.26, 1.7);
    P(g, G.box, m.hull, 0.16, 0, 0.75, 0.1, 0.16, 0.5);
    P(g, G.box, m.hull, -0.16, 0, 0.75, 0.1, 0.16, 0.5);
    P(g, G.cyl, m.glow, 0, 0, 0.72, 0.08, 0.08, 0.4);
    P(g, G.box, m.accent, 0, -0.14, 0, 0.5, 0.08, 1.2);
    P(g, G.box, m.dark, 0, 0.2, -0.4, 0.2, 0.22, 0.5);
    P(g, G.box, m.dark, 0, 0.36, -0.5, 0.1, 0.14, 0.2);
    P(g, G.box, m.light, 0, 0.26, -0.14, 0.16, 0.03, 0.02);
    for (const z of [0.3, 0, -0.7]) {
      P(g, G.cyl, m.dark, 0.2, 0.15, z, 0.09, 0.09, 0.3);
      P(g, G.cyl, m.dark, -0.2, 0.15, z, 0.09, 0.09, 0.3);
    }
    P(g, G.box, m.dark, 0, 0, -0.88, 0.5, 0.34, 0.24);
    engine(g, m, 0.15, 0, -1.0, 0.11);
    engine(g, m, -0.15, 0, -1.0, 0.11);
    engine(g, m, 0, 0.1, -1.0, 0.08);
  },
  mothership(g, m) {
    P(g, G.box, m.hull, 0, 0, 0, 0.34, 0.3, 1.7);
    P(g, G.box, m.hull, 0, 0, 0.92, 0.22, 0.2, 0.3);
    P(g, G.box, m.dark, 0, -0.2, 0.15, 0.5, 0.14, 0.7);
    P(g, G.box, m.light, 0, -0.2, 0.505, 0.4, 0.06, 0.01);
    P(g, G.box, m.dark, 0, 0.24, -0.4, 0.16, 0.22, 0.3);
    P(g, G.box, m.light, 0, 0.3, -0.245, 0.12, 0.03, 0.01);
    P(g, G.box, m.accent, 0.175, 0.05, 0.3, 0.01, 0.08, 0.9);
    P(g, G.box, m.accent, -0.175, 0.05, 0.3, 0.01, 0.08, 0.9);
    P(g, G.box, m.dark, 0, 0, -0.82, 0.44, 0.36, 0.26);
    const ring = new THREE.Group();
    ring.position.z = -0.1;
    P(ring, G.torus, m.hull, 0, 0, 0, 1.2, 1.2, 2.2);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      P(ring, G.box, m.dark, Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0, 0.5, 0.03, 0.05, 0, 0, a);
      P(ring, G.box, m.accent, Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0, 0.12, 0.16, 0.2, 0, 0, a);
    }
    g.add(ring);
    g.userData.spin.push(ring);
    engine(g, m, 0.13, 0.06, -0.95, 0.1);
    engine(g, m, -0.13, 0.06, -0.95, 0.1);
    engine(g, m, 0, -0.08, -0.95, 0.1);
  },
};

function spikes(g, mat, n, r, z, len, w, tilt, back = false) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const c = new THREE.Mesh(G.cone, mat);
    c.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.8, z);
    c.scale.set(w, w, len);
    const dir = new THREE.Vector3(Math.cos(a) * tilt, Math.sin(a) * tilt, back ? -1 : 1).normalize();
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    g.add(c);
  }
}

const A = {
  fighter(g, m) {
    P(g, G.sph, m.hull, 0, 0, 0, 0.7, 0.3, 1.2);
    P(g, G.cone, m.accent, 0.5, 0, 0.35, 0.18, 0.12, 1.2, 0, -0.25, 0);
    P(g, G.cone, m.accent, -0.5, 0, 0.35, 0.18, 0.12, 1.2, 0, 0.25, 0);
    P(g, G.sph, m.light, 0, 0.08, 0.3, 0.2, 0.14, 0.3);
    engine(g, m, 0, 0, -0.5, 0.2);
  },
  corvette(g, m) {
    P(g, G.sph, m.hull, 0, 0, -0.1, 0.7, 0.45, 1.5);
    spikes(g, m.accent, 3, 0.3, 0.45, 1.0, 0.16, 0.25);
    P(g, G.sph, m.light, 0, 0, 0.5, 0.24, 0.2, 0.3);
    P(g, G.ico, m.dark, 0, 0.2, -0.4, 0.4, 0.3, 0.5);
    engine(g, m, 0, 0, -0.75, 0.24);
  },
  collector(g, m) {
    P(g, G.sph, m.hull, 0, 0, -0.15, 1.0, 0.8, 1.2);
    P(g, G.cone, m.dark, 0.4, 0, 0.6, 0.2, 0.3, 0.9, 0, -0.5, 0);
    P(g, G.cone, m.dark, -0.4, 0, 0.6, 0.2, 0.3, 0.9, 0, 0.5, 0);
    P(g, G.sph, m.light, 0, 0, 0.42, 0.3, 0.3, 0.2);
    P(g, G.ico, m.accent, 0, 0.3, -0.3, 0.6, 0.4, 0.6);
    engine(g, m, 0, 0, -0.7, 0.2);
  },
  frigate(g, m) {
    P(g, G.sph, m.hull, 0, 0, 0, 0.6, 0.48, 1.9);
    P(g, G.ico, m.dark, 0, 0.14, -0.3, 0.44, 0.4, 0.9);
    spikes(g, m.accent, 4, 0.22, 0.5, 0.9, 0.12, 0.2);
    P(g, G.sph, m.light, 0, 0, 0.85, 0.16, 0.16, 0.2);
    for (const z of [0.3, 0, -0.3]) {
      P(g, G.sph, m.glow, 0.26, 0.05, z, 0.08, 0.08, 0.08);
      P(g, G.sph, m.glow, -0.26, 0.05, z, 0.08, 0.08, 0.08);
    }
    spikes(g, m.dark, 3, 0.15, -0.75, 0.6, 0.12, 0.5, true);
    engine(g, m, 0, 0, -0.9, 0.16);
  },
  destroyer(g, m) {
    P(g, G.sph, m.hull, 0, 0, -0.1, 0.62, 0.5, 1.8);
    P(g, G.ico, m.dark, 0, 0.12, -0.4, 0.5, 0.46, 0.9);
    spikes(g, m.accent, 6, 0.22, 0.5, 1.0, 0.1, 0.22);
    P(g, G.sph, m.glow, 0, 0, 0.72, 0.2, 0.2, 0.2);
    for (const z of [0.4, 0.15, -0.1, -0.35]) {
      P(g, G.sph, m.glow, 0.28, 0.06, z, 0.06, 0.06, 0.06);
      P(g, G.sph, m.glow, -0.28, 0.06, z, 0.06, 0.06, 0.06);
    }
    spikes(g, m.dark, 5, 0.18, -0.8, 0.5, 0.1, 0.6, true);
    engine(g, m, 0.1, 0, -0.95, 0.12);
    engine(g, m, -0.1, 0, -0.95, 0.12);
  },
  mothership(g, m) {
    P(g, G.sph, m.hull, 0, 0, 0, 0.8, 0.62, 1.6);
    P(g, G.ico, m.dark, 0, 0.16, -0.3, 0.7, 0.5, 0.9);
    P(g, G.ico, m.accent, 0, -0.18, 0.1, 0.6, 0.36, 0.8);
    P(g, G.sph, m.glow, 0, 0, 0.7, 0.26, 0.24, 0.24);
    spikes(g, m.accent, 7, 0.3, 0.5, 1.0, 0.1, 0.3);
    spikes(g, m.dark, 6, 0.26, -0.7, 0.7, 0.12, 0.7, true);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      P(g, G.sph, m.glow, Math.cos(a) * 0.39, Math.sin(a) * 0.3, 0.1, 0.05, 0.05, 0.05);
    }
    const halo = new THREE.Group();
    halo.position.z = -0.15;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      P(halo, G.ico, m.dark, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0, 0.14, 0.14, 0.22);
      P(halo, G.sph, m.light, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.1, 0.05, 0.05, 0.05);
    }
    g.add(halo);
    g.userData.spin.push(halo);
    engine(g, m, 0, 0, -0.85, 0.2);
  },
};

const BUILDERS = { human: H, alien: A };

// Detalle procedural del casco en espacio de objeto: paneles y ventanas (humanos)
// o venas bioluminiscentes (alienígenas), más un borde de luz con el color de la facción.
const DETAIL = {
  human: {
    color: `
      float row = floor(q.x / 2.6);
      vec2 g = vec2(q.x / 2.6, q.y / (3.5 + 6.0 * h21(vec2(row, 5.0))) + h21(vec2(row, 1.0)) * 9.0);
      vec2 id = floor(g), f = fract(g), w = fwidth(g) * 1.2 + 0.03;
      float line = max(1.0 - smoothstep(0.0, w.x, min(f.x, 1.0 - f.x)), 1.0 - smoothstep(0.0, w.y, min(f.y, 1.0 - f.y)));
      float fade = 1.0 - smoothstep(0.25, 0.9, max(w.x, w.y));
      diffuseColor.rgb *= mix(1.0, (0.7 + 0.45 * h21(id)) * (0.85 + 0.3 * h21(floor(q / 13.0))) * (1.0 - 0.45 * line), fade);`,
    glow: `
      vec2 gw = q / vec2(1.1, 0.8);
      vec2 fw = fract(gw);
      float on = step(0.93, h21(floor(gw) + 7.0)) * step(0.55, h21(floor(q / 9.0) + 3.0));
      float win = on * step(0.25, fw.x) * step(fw.x, 0.75) * step(0.3, fw.y) * step(fw.y, 0.7);
      totalEmissiveRadiance += vec3(1.0, 0.82, 0.5) * win * 1.6 * step(9.5, uS);`,
    rim: 'vec3(0.06, 0.15, 0.26)',
  },
  alien: {
    color: `
      float n = vn(vO * 0.35) * 0.6 + vn(vO * 1.1) * 0.4;
      diffuseColor.rgb *= 0.55 + 0.9 * n;`,
    glow: `
      float v = abs(vn(vO * 0.16 + 4.0) + 0.5 * vn(vO * 0.4) - 0.75);
      totalEmissiveRadiance += vec3(0.42, 1.0, 0.16) * (1.0 - smoothstep(0.0, 0.035, v)) * (0.5 + 0.35 * sin(uT * 2.0 + vO.z * 0.12));`,
    rim: 'vec3(0.28, 0.42, 0.10)',
  },
};
export const shipTime = { value: 0 };

function detailed(mat, faction, scale) {
  const m = mat.clone();
  const D = DETAIL[faction];
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uS = { value: scale };
    sh.uniforms.uT = shipTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uS; varying vec3 vO; varying vec3 vON;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position * uS; vON = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uS; uniform float uT; varying vec3 vO; varying vec3 vON;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float vn(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an = abs(vON);
        vec2 q = an.x > 0.6 ? vO.yz : (an.y > 0.6 ? vO.xz : vO.xy);
        { ${D.color} }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { ${D.glow} }
        totalEmissiveRadiance += ${D.rim} * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);`);
  };
  m.customProgramCacheKey = () => faction;
  return m;
}

const templates = {};

// Plantilla por tipo: una malla por material y otra para los motores (se estira según el empuje).
function template(faction, type) {
  const key = faction + type;
  if (templates[key]) return templates[key];
  const g = new THREE.Group();
  g.userData.engines = [];
  g.userData.spin = [];
  BUILDERS[faction][type](g, MATS[faction]);
  g.updateMatrixWorld(true);
  const bake = (meshes, inv) =>
    mergeGeometries(meshes.map((m) => {
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      return geo.applyMatrix4(inv ? inv.clone().multiply(m.matrixWorld) : m.matrixWorld);
    }));
  const scale = SHIPS[faction][type].radius;
  const mats = new Map();
  const group = (root, skip, inv) => {
    const by = new Map();
    root.traverse((m) => {
      if (!m.isMesh || skip(m)) return;
      if (!by.has(m.material)) by.set(m.material, []);
      by.get(m.material).push(m);
    });
    return [...by].map(([mat, list]) => {
      if (mat.isMeshStandardMaterial && !mats.has(mat)) mats.set(mat, detailed(mat, faction, scale));
      return { geo: bake(list, inv), mat: mats.get(mat) || mat };
    });
  };
  const { engines, spin } = g.userData;
  const inSpin = (m) => {
    for (let p = m; p; p = p.parent) if (spin.includes(p)) return true;
    return false;
  };
  const z0 = engines[0].userData.z0;
  return (templates[key] = {
    parts: group(g, (m) => engines.includes(m) || inSpin(m)),
    spin: spin.map((r) => ({ z: r.position.z, parts: group(r, () => false, r.matrixWorld.clone().invert()) })),
    engine: { z: z0, mat: engines[0].material, geo: bake(engines).translate(0, 0, -z0 - 0.012) },
  });
}

export function buildShipMesh(faction, type) {
  const T = template(faction, type);
  const root = new THREE.Group();
  const hull = new THREE.Group(); // se inclina al virar
  root.add(hull);
  for (const p of T.parts) hull.add(new THREE.Mesh(p.geo, p.mat));
  const spin = T.spin.map((s) => {
    const r = new THREE.Group();
    r.position.z = s.z;
    for (const p of s.parts) r.add(new THREE.Mesh(p.geo, p.mat));
    hull.add(r);
    return r;
  });
  const engine = new THREE.Mesh(T.engine.geo, T.engine.mat);
  engine.position.z = T.engine.z;
  hull.add(engine);
  return { root, hull, spin, engine };
}
