// Naves del Enjambre Xyr. Son criaturas: un cuerpo de carne luminosa cubierto por placas de
// quitina solapadas, con guadañas, membranas y tentáculos. Miran hacia +Z y miden ~1 de radio.
//
// Cada geometría lleva dos datos extra por vértice:
//   uv    = (amplitud, fase) del vaivén que anima el sombreador; (0, 0) es rígido
//   color = degradado de base a punta
import * as THREE from 'three';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const col = (hex) => new THREE.Color(hex);
const WHITE = col(0xffffff);
const SIDES = [1, -1];

const SHELL = [col(0x2b1740), col(0x7a3d9c)]; // placa: raíz y borde
const CLAW = [col(0x34194a), col(0xe6d3b4)]; // guadaña: raíz y punta de hueso
const WEB = [col(0x8a2f86), col(0x3a1650)]; // membrana: raíz y borde

// Malla de (nu + 1) × nv puntos cerrada en v. `fn(u, v, out)` escribe out.p, out.c, out.sway y out.phase.
function surface(nu, nv, fn) {
  const pos = [], uv = [], color = [], idx = [];
  const o = { p: V(0, 0, 0), c: new THREE.Color(), sway: 0, phase: 0 };
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j < nv; j++) {
      o.c.copy(WHITE); o.sway = o.phase = 0;
      fn(i / nu, j / nv, o, i, j);
      pos.push(o.p.x, o.p.y, o.p.z);
      uv.push(o.sway, o.phase);
      color.push(o.c.r, o.c.g, o.c.b);
      if (i === nu) continue;
      const a = i * nv + j, b = i * nv + ((j + 1) % nv);
      idx.push(a, a + nv, b, b, a + nv, b + nv);
    }
  }
  // El volumen con signo dice si las caras miran hacia fuera (al reflejar una pieza se invierten).
  let vol = 0;
  const A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0);
  const O = V(pos[0], pos[1], pos[2]);
  for (let i = 0; i < idx.length; i += 3) {
    A.fromArray(pos, idx[i] * 3).sub(O); B.fromArray(pos, idx[i + 1] * 3).sub(O); C.fromArray(pos, idx[i + 2] * 3).sub(O);
    vol += A.dot(B.cross(C));
  }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function add(g, geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.userData.sway = true; // conserva sus uv al fusionar
  g.add(m);
  return m;
}

// Perfil del cuerpo: estaciones [z, semiancho, semialto, y] de morro a cola, interpoladas con suavidad.
function profile(st) {
  const n = st.length - 1;
  const at = (i, k) => st[Math.max(0, Math.min(n, i))][k];
  return (t) => {
    const x = Math.min(0.99999, Math.max(0, t)) * n, i = Math.floor(x), f = x - i;
    const c = (k) => {
      const a = at(i - 1, k), b = at(i, k), d = at(i + 1, k), e = at(i + 2, k);
      return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a)));
    };
    return { z: c(0), w: Math.max(0, c(1)), h: Math.max(0, c(2)), y: c(3) };
  };
}

// Cuerpo de carne, con anillos de segmentación.
function body(g, mat, S, { nu = 24, nv = 14, rings = 0, amp = 0.06 } = {}) {
  return add(g, surface(nu, nv, (u, v, o) => {
    const s = S(u), a = v * TAU, k = 1 + (rings ? amp * Math.cos(u * rings * TAU) : 0);
    o.p.set(Math.sin(a) * s.w * k, s.y + Math.cos(a) * s.h * k, s.z);
  }), mat);
}

// Placa de quitina que abraza el cuerpo entre t0 y t1. `a` es la semiapertura desde `at` (0 = lomo).
// El borde trasero se levanta y deja ver la carne luminosa que hay debajo.
function plate(g, mat, S, t0, t1, { a = 1.5, at = 0, lift = 0.05, tuck = -0.01, thick = 0.02, point = 0.3, keel = 0, nu = 6, nv = 10 } = {}) {
  const m = nv, dt = t1 - t0;
  return add(g, surface(nu + 1, m * 2, (_, __, o, i, j) => {
    const last = i > nu, u = Math.min(1, i / nu);
    const outer = j < m && !last;
    const q = (j < m ? j : 2 * m - 1 - j) / (m - 1) * 2 - 1; // -1..1 a lo ancho
    const s = S(t0 + dt * u * (1 + point * (1 - q * q) * u));
    const edge = 1 - Math.abs(q) ** 4;
    let r = tuck + (lift - tuck) * u ** 1.5 * (0.45 + 0.55 * edge) + keel * Math.max(0, 1 - Math.abs(q) * 4) * Math.sin(u * 2.4);
    if (!outer) r -= thick;
    const w = at + q * a * (1 - 0.12 * u);
    o.p.set(Math.sin(w) * (s.w + r), s.y + Math.cos(w) * (s.h + r), s.z);
    o.c.copy(SHELL[0]).lerp(SHELL[1], u ** 4 * 0.9);
  }), mat);
}

// Fila de placas solapadas de morro a cola.
function armor(g, mat, S, n, t0, t1, o = {}) {
  const d = (t1 - t0) / n;
  for (let i = n - 1; i >= 0; i--) plate(g, mat, S, t0 + d * i, t0 + d * (i + 1.12), o);
}

// Cuerno, guadaña o tentáculo a lo largo de una curva. `w` es el semiancho en el plano horizontal
// de la curva y `h` el grosor; `sway` anima la punta.
function horn(g, mat, pts, w, h = w, { n = 12, nv = 6, pow = 0.8, sway = 0, phase = 0, waves = 1, tones = CLAW, up = V(0, 1, 0), knobs = 0 } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
  const T = V(0, 0, 0), B = V(0, 0, 0), N = V(0, 0, 0);
  return add(g, surface(n, nv, (u, v, o) => {
    c.getPointAt(u, o.p);
    c.getTangentAt(u, T);
    B.crossVectors(T, up).normalize();
    N.crossVectors(B, T);
    const k = (1 - u) ** pow * (1 + knobs * Math.cos(u * n * Math.PI)), a = v * TAU;
    o.p.addScaledVector(B, Math.cos(a) * w * k).addScaledVector(N, Math.sin(a) * h * k);
    o.c.copy(tones[0]).lerp(tones[1], u ** 1.6);
    o.sway = sway * u * u;
    o.phase = phase - u * waves * TAU;
  }), mat);
}

// Púa que nace en el punto `u` de un brazo y se separa del eje en la dirección radial (c, k).
function thorn(g, mat, arm, u, c, k, len, back, w) {
  const p = new THREE.CatmullRomCurve3(arm.map((q) => V(...q))).getPointAt(u);
  const at = (d, z) => [p.x + c * d, p.y + k * d, p.z + z];
  horn(g, mat, [at(0, 0), at(len * 0.65, back * 0.3), at(len, back)], w, w, { n: 5, nv: 5, up: V(c, k, 0.01) });
}

// Membrana entre dos curvas (borde de ataque y borde de fuga), con nervios marcados.
function web(g, mat, lead, trail, { n = 10, m = 5, thick = 0.02, sway = 0, scallop = 0 } = {}) {
  const A = new THREE.CatmullRomCurve3(lead.map((p) => V(...p))), B = new THREE.CatmullRomCurve3(trail.map((p) => V(...p)));
  const a = V(0, 0, 0), b = V(0, 0, 0);
  return add(g, surface(n, m * 2, (u, _, o, i, j) => {
    const top = j <= m, k = (top ? j : 2 * m - j) / m;
    A.getPoint(u, a); B.getPoint(u, b);
    o.p.lerpVectors(a, b, k * (1 - scallop * Math.abs(Math.sin(u * Math.PI * 3)) * k));
    o.p.y += (top ? 1 : -1) * thick * Math.sin(k * Math.PI) * (1 - u * 0.7);
    o.c.copy(WEB[0]).lerp(WEB[1], Math.max(u, k) ** 2);
    o.sway = sway * u * u;
  }), mat);
}

// Saco u ojo: esfera deformable.
function blob(g, mat, x, y, z, sx, sy = sx, sz = sx, detail = 10, tone = WHITE) {
  return add(g, surface(Math.max(5, Math.round(detail * 0.7)), detail, (u, v, o) => {
    const p = u * Math.PI, a = v * TAU;
    o.p.set(x + Math.sin(p) * Math.sin(a) * sx, y + Math.sin(p) * Math.cos(a) * sy, z + Math.cos(p) * sz);
    o.c.copy(tone);
  }), mat);
}

// Propulsor: gota de bioluminiscencia. main.js la estira según el empuje.
function jet(g, m, x, y, z, r, len = r * 4) {
  const S = profile([[z + r * 0.2, 0, 0, 0], [z, r, r, 0], [z - len * 0.3, r * 0.72, r * 0.72, 0], [z - len * 0.65, r * 0.3, r * 0.3, 0], [z - len, 0, 0, 0]]);
  const e = add(g, surface(12, 10, (u, v, o) => {
    const s = S(u), a = v * TAU;
    o.p.set(x + Math.sin(a) * s.w, y + Math.cos(a) * s.h, s.z);
  }), m.glow);
  e.userData.z0 = z;
  g.userData.engines.push(e);
}

export const XYR = {
  // Zángano: avispa con dos guadañas que apuntan hacia delante.
  fighter(g, m) {
    const S = profile([[0.62, 0, 0, -0.02], [0.52, 0.12, 0.1, -0.01], [0.25, 0.19, 0.16, 0.02], [-0.05, 0.15, 0.13, 0.03], [-0.35, 0.17, 0.14, 0], [-0.66, 0.07, 0.07, 0]]);
    body(g, m.flesh, S, { nu: 14, nv: 8, rings: 3 });
    armor(g, m.shell, S, 3, 0.1, 0.8, { lift: 0.06, nu: 3, nv: 7, a: 1.35 });
    for (const s of SIDES) {
      horn(g, m.claw, [[s * 0.1, 0.02, 0.05], [s * 0.5, 0.17, -0.22], [s * 0.84, 0.08, 0.05], [s * 0.72, -0.06, 0.68]], 0.11, 0.045, { n: 11, nv: 6, sway: 0.03 });
      web(g, m.web, [[s * 0.1, 0.03, 0.0], [s * 0.42, 0.14, -0.22], [s * 0.84, 0.1, -0.34]], [[s * 0.08, 0.02, -0.5], [s * 0.34, 0.08, -0.52], [s * 0.86, 0.09, -0.42]], { n: 8, m: 3, sway: 0.03 });
      horn(g, m.claw, [[s * 0.08, -0.04, 0.48], [s * 0.15, -0.08, 0.66], [s * 0.03, -0.09, 0.84]], 0.035, 0.03, { n: 5, nv: 5 });
      blob(g, m.glow, s * 0.115, 0.045, 0.43, 0.04, 0.03, 0.08, 6);
    }
    jet(g, m, 0, 0, -0.62, 0.085, 0.36);
  },

  // Acechador: mantis de alas membranosas, garras plegadas y aguijón.
  corvette(g, m) {
    const S = profile([[0.6, 0, 0, 0.02], [0.52, 0.13, 0.1, 0.02], [0.36, 0.17, 0.13, 0.04], [0.2, 0.11, 0.1, 0.04], [0, 0.2, 0.17, 0.02], [-0.3, 0.19, 0.17, 0], [-0.62, 0.08, 0.08, 0]]);
    body(g, m.flesh, S, { nu: 24, nv: 10, rings: 5 });
    plate(g, m.shell, S, 0.06, 0.42, { a: 1.6, lift: 0.07, point: 0.25, keel: 0.03, nv: 9 });
    armor(g, m.shell, S, 4, 0.48, 0.95, { lift: 0.06, a: 1.45, nu: 4, nv: 9 });
    for (const s of SIDES) {
      // Garra: brazo hacia fuera y guadaña que cae hacia delante.
      horn(g, m.claw, [[s * 0.1, -0.02, 0.18], [s * 0.36, 0.1, 0.12], [s * 0.5, 0.12, 0.36]], 0.06, 0.06, { n: 7, pow: 0.3, tones: SHELL });
      horn(g, m.claw, [[s * 0.51, 0.15, 0.27], [s * 0.52, 0.12, 0.52], [s * 0.4, -0.02, 0.8], [s * 0.22, -0.16, 0.95]], 0.05, 0.08, { n: 10 });
      blob(g, m.shell, s * 0.505, 0.135, 0.31, 0.065, 0.075, 0.085, 9, SHELL[0]);
      // Dos pares de alas.
      const spar = [[s * 0.14, 0.06, -0.02], [s * 0.55, 0.22, -0.12], [s * 0.96, 0.12, -0.5]];
      horn(g, m.claw, spar, 0.045, 0.035, { n: 8, nv: 5, sway: 0.09, waves: 0, tones: SHELL });
      web(g, m.web, spar, [[s * 0.14, 0.03, -0.35], [s * 0.42, 0.1, -0.5], [s * 0.94, 0.11, -0.54]], { n: 12, scallop: 0.25, sway: 0.09 });
      web(g, m.web, [[s * 0.12, 0, -0.32], [s * 0.4, -0.06, -0.48], [s * 0.6, -0.12, -0.88]], [[s * 0.08, 0, -0.55], [s * 0.25, -0.04, -0.7], [s * 0.58, -0.12, -0.9]], { n: 8, sway: 0.06 });
      blob(g, m.glow, s * 0.13, 0.07, 0.47, 0.045, 0.04, 0.075, 8);
      jet(g, m, s * 0.09, -0.05, -0.55, 0.06, 0.34);
    }
    horn(g, m.claw, [[0, 0.02, -0.55], [0, 0.1, -0.78], [0, 0.26, -0.92], [0, 0.4, -0.84]], 0.055, 0.055, { n: 10, sway: 0.04, up: V(1, 0, 0) });
  },

  // Cosechador: garrapata hinchada de mineral, con fauces que trituran la roca.
  collector(g, m) {
    const S = profile([[0.56, 0.16, 0.16, -0.02], [0.44, 0.27, 0.25, -0.01], [0.2, 0.36, 0.31, 0.02], [-0.15, 0.42, 0.36, 0.05], [-0.5, 0.36, 0.32, 0.04], [-0.74, 0.12, 0.12, 0]]);
    body(g, m.flesh, S, { nu: 18, nv: 14, rings: 3, amp: 0.03 });
    plate(g, m.shell, S, 0.04, 0.4, { a: 1.9, lift: 0.08, point: 0.2, keel: 0.03, nv: 13 });
    armor(g, m.shell, S, 3, 0.45, 0.95, { a: 0.42, lift: 0.07, nu: 4, nv: 7 });
    // Sacos de mineral digerido, a los lados del lomo.
    for (const s of SIDES) {
      blob(g, m.sac, s * 0.3, 0.22, -0.08, 0.17, 0.17, 0.2, 12);
      blob(g, m.sac, s * 0.27, 0.22, -0.42, 0.15, 0.15, 0.17, 12);
      blob(g, m.sac, s * 0.42, 0.02, -0.26, 0.13, 0.14, 0.19, 12);
      for (let i = 0; i < 3; i++) {
        const z = 0.22 - i * 0.26;
        horn(g, m.claw, [[s * 0.28, -0.14, z], [s * 0.56, -0.12, z + 0.04], [s * 0.66, -0.36, z + 0.1], [s * 0.52, -0.56, z + 0.2]], 0.05, 0.05, { n: 9, nv: 5, sway: 0.03, phase: i * 2, waves: 0.2 });
      }
      jet(g, m, s * 0.17, -0.02, -0.66, 0.075, 0.32);
    }
    // Fauces: cinco mandíbulas alrededor de la garganta.
    blob(g, m.glow, 0, -0.02, 0.53, 0.12, 0.12, 0.06, 12);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU, c = Math.sin(a), k = Math.cos(a);
      horn(g, m.claw, [[c * 0.2, k * 0.2 - 0.02, 0.42], [c * 0.36, k * 0.36 - 0.02, 0.66], [c * 0.26, k * 0.26 - 0.02, 0.86], [c * 0.08, k * 0.08 - 0.02, 0.96]], 0.085, 0.05, { n: 9, sway: 0.025, phase: i, waves: 0, up: V(c, k, 0.01) });
    }
  },

  // Devastador: crustáceo con costillas abiertas sobre sacos de esporas y un cañón en la garganta.
  frigate(g, m) {
    const S = profile([[0.72, 0.09, 0.09, -0.02], [0.6, 0.15, 0.14, -0.01], [0.35, 0.21, 0.17, 0.01], [0, 0.23, 0.17, 0.02], [-0.35, 0.18, 0.15, 0.02], [-0.7, 0.1, 0.1, 0], [-0.84, 0.05, 0.05, 0]]);
    body(g, m.flesh, S, { nu: 40, nv: 14, rings: 9, amp: 0.05 });
    plate(g, m.shell, S, 0.03, 0.3, { a: 1.9, lift: 0.08, point: 0.3, keel: 0.035, nv: 13 });
    armor(g, m.shell, S, 7, 0.3, 0.97, { a: 0.62, lift: 0.06, keel: 0.03, nu: 5, nv: 9 });
    armor(g, m.shell, S, 5, 0.25, 0.95, { a: 0.8, at: Math.PI, lift: 0.05, nu: 4, nv: 8 });
    for (const s of SIDES) {
      for (let i = 0; i < 4; i++) {
        const z = 0.26 - i * 0.21, k = 1 - Math.abs(i - 1.2) * 0.13;
        blob(g, m.sac, s * 0.245, 0.03, z - 0.09, 0.105 * k, 0.12 * k, 0.1, 12);
        // Costilla que protege los sacos.
        horn(g, m.claw, [[s * 0.1, 0.17, z + 0.03], [s * 0.33 * k, 0.25 * k, z], [s * 0.5 * k, 0.03, z - 0.02], [s * 0.36 * k, -0.24 * k, z + 0.08]], 0.045, 0.045, { n: 12, sway: 0.012, phase: i, waves: 0 });
      }
      // Colmillos que canalizan el disparo.
      horn(g, m.claw, [[s * 0.15, 0.02, 0.5], [s * 0.31, 0.02, 0.66], [s * 0.27, 0, 0.84], [s * 0.11, -0.02, 1.0]], 0.065, 0.055, { n: 11 });
      // Aletas de cola.
      web(g, m.web, [[s * 0.1, 0.02, -0.52], [s * 0.34, 0.06, -0.66], [s * 0.5, 0.08, -0.98]], [[s * 0.05, 0.01, -0.78], [s * 0.2, 0.03, -0.84], [s * 0.46, 0.07, -0.99]], { n: 10, scallop: 0.2, sway: 0.05 });
      jet(g, m, s * 0.075, -0.02, -0.8, 0.055, 0.28);
    }
    horn(g, m.claw, [[0, -0.12, 0.5], [0, -0.26, 0.64], [0, -0.22, 0.82], [0, -0.09, 0.95]], 0.055, 0.055, { n: 10, up: V(1, 0, 0) });
    horn(g, m.claw, [[0, 0.12, -0.45], [0, 0.32, -0.6], [0, 0.4, -0.86]], 0.02, 0.09, { n: 9, up: V(0, 0, 1) });
    blob(g, m.glow, 0, -0.02, 0.71, 0.075, 0.075, 0.06, 12);
  },

  // Leviatán: calamar-ballena. La cabeza se abre en cuatro mandíbulas alrededor del ojo desintegrador.
  destroyer(g, m) {
    const S = profile([[0.5, 0.12, 0.12, 0], [0.42, 0.19, 0.18, 0], [0.24, 0.23, 0.21, 0.02], [0, 0.2, 0.19, 0.05], [-0.25, 0.16, 0.16, 0.06], [-0.48, 0.12, 0.12, 0.04], [-0.68, 0.06, 0.06, 0]]);
    body(g, m.flesh, S, { nu: 56, nv: 18, rings: 12, amp: 0.045 });
    armor(g, m.shell, S, 9, 0.1, 0.96, { a: 1.25, lift: 0.055, keel: 0.03, nu: 5, nv: 13 });
    armor(g, m.shell, S, 7, 0.14, 0.9, { a: 0.7, at: Math.PI, lift: 0.045, nu: 4, nv: 8 });
    // Mandíbulas en X, cada una con su placa y un filo interior.
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i / 4) * TAU, c = Math.sin(a), k = Math.cos(a), up = V(c, k, 0.01);
      const jaw = [[c * 0.15, k * 0.14, 0.32], [c * 0.34, k * 0.31, 0.52], [c * 0.33, k * 0.3, 0.76], [c * 0.13, k * 0.12, 0.99]];
      horn(g, m.claw, jaw, 0.115, 0.05, { n: 16, nv: 8, up });
      for (let j = 0; j < 4; j++) thorn(g, m.claw, jaw, 0.42 + j * 0.12, -c, -k, 0.15 - j * 0.02, 0.06, 0.024);
    }
    blob(g, m.sac, 0, 0, 0.48, 0.15, 0.15, 0.09, 16);
    blob(g, m.glow, 0, 0, 0.54, 0.085, 0.085, 0.07, 14);
    // Cresta dorsal.
    for (let i = 0; i < 6; i++) {
      const s = S(0.26 + i * 0.11), y = s.y + s.h, L = 0.19 - Math.abs(i - 2) * 0.028;
      horn(g, m.claw, [[0, y - 0.02, s.z + 0.03], [0, y + L * 0.65, s.z - 0.05], [0, y + L, s.z - 0.17]], 0.017, 0.05, { n: 6, nv: 5, up: V(0, 0, 1) });
    }
    for (const s of SIDES) {
      const lead = [[s * 0.16, 0.02, 0.2], [s * 0.45, 0.02, 0.1], [s * 0.78, -0.1, -0.32]];
      horn(g, m.claw, lead, 0.05, 0.035, { n: 12, sway: 0.08, waves: 0, tones: SHELL });
      web(g, m.web, lead, [[s * 0.15, 0.02, -0.18], [s * 0.36, 0, -0.26], [s * 0.75, -0.1, -0.36]], { n: 18, m: 6, scallop: 0.22, sway: 0.08 });
      web(g, m.web, [[s * 0.12, 0.05, -0.28], [s * 0.32, 0.12, -0.4], [s * 0.46, 0.16, -0.68]], [[s * 0.08, 0.04, -0.46], [s * 0.22, 0.09, -0.56], [s * 0.44, 0.16, -0.7]], { n: 10, sway: 0.05 });
      for (let i = 0; i < 6; i++) { const p = S(0.24 + i * 0.1); blob(g, m.glow, s * (p.w + 0.012), p.y - 0.045, p.z, 0.014, 0.014, 0.024, 6); }
      jet(g, m, s * 0.075, 0.01, -0.6, 0.05, 0.3);
    }
    // Tentáculos.
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * TAU, c = Math.sin(a), k = Math.cos(a), L = i % 2 ? 1 : 0.9;
      horn(g, m.claw, [[c * 0.07, k * 0.07, -0.48], [c * 0.17, k * 0.16, -0.66], [c * 0.13, k * 0.12, -0.84], [c * 0.2, k * 0.19, -L]], 0.032, 0.032, { n: 14, nv: 6, pow: 0.7, sway: 0.07, phase: i * 1.7, waves: 0.7, tones: WEB });
    }
  },

  // Colmena Madre: reina con el abdomen cargado de huevos y una corona de brazos alrededor de la boca de cría.
  mothership(g, m) {
    const S = profile([[0.4, 0.2, 0.19, 0], [0.33, 0.29, 0.27, 0], [0.18, 0.36, 0.33, 0.03], [0, 0.32, 0.29, 0.04], [-0.12, 0.25, 0.23, 0.03], [-0.32, 0.4, 0.37, 0], [-0.6, 0.38, 0.35, -0.01], [-0.8, 0.2, 0.18, 0], [-0.88, 0.08, 0.08, 0]]);
    body(g, m.flesh, S, { nu: 72, nv: 26, rings: 14, amp: 0.035 });
    armor(g, m.shell, S, 5, 0.05, 0.5, { a: 1.25, lift: 0.06, keel: 0.03, nu: 6, nv: 17 });
    armor(g, m.shell, S, 6, 0.52, 0.97, { a: 0.5, lift: 0.05, keel: 0.02, nu: 5, nv: 11 });
    armor(g, m.shell, S, 9, 0.08, 0.95, { a: 0.75, at: Math.PI, lift: 0.045, nu: 5, nv: 11 });
    // Boca de cría.
    blob(g, m.sac, 0, 0, 0.38, 0.19, 0.18, 0.08, 20);
    blob(g, m.glow, 0, 0, 0.44, 0.1, 0.1, 0.05, 16);
    // Corona de brazos: cuatro grandes y cuatro menores, intercalados.
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU, c = Math.sin(a), k = Math.cos(a), big = i % 2 === 0, R = big ? 0.64 : 0.44, F = big ? 0.98 : 0.76;
      const up = V(c, k, 0.01);
      const arm = [[c * 0.24, k * 0.22, 0.16], [c * R * 0.85, k * R * 0.8, 0.26], [c * R, k * R * 0.92, 0.52], [c * R * 0.62, k * R * 0.6, F * 0.86], [c * 0.13, k * 0.13, F]];
      horn(g, m.claw, arm, big ? 0.115 : 0.065, big ? 0.06 : 0.04, { n: 22, nv: 8, up });
      if (big) for (let j = 0; j < 4; j++) thorn(g, m.claw, arm, 0.36 + j * 0.1, c, k, 0.15 - j * 0.015, -0.09, 0.026);
    }
    // Puesta de huevos del abdomen.
    for (const s of SIDES) {
      for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - (r === 2 ? 1 : 0); i++) {
        const p = S(0.57 + i * 0.055 + (r % 2) * 0.027), a = 0.8 + r * 0.42, q = 0.072 - Math.abs(i - 2) * 0.008;
        blob(g, m.sac, s * Math.sin(a) * (p.w + 0.012), p.y + Math.cos(a) * (p.h + 0.012), p.z, q, q, q, 10);
      }
      // Velas laterales.
      const lead = [[s * 0.28, 0.06, 0.16], [s * 0.64, 0.16, 0.1], [s * 0.97, 0.06, -0.22]];
      horn(g, m.claw, lead, 0.045, 0.035, { n: 14, sway: 0.05, waves: 0, tones: SHELL });
      web(g, m.web, lead, [[s * 0.22, 0.06, -0.1], [s * 0.52, 0.12, -0.14], [s * 0.94, 0.06, -0.26]], { n: 24, m: 6, scallop: 0.2, sway: 0.05 });
      for (let i = 0; i < 7; i++) { const p = S(0.14 + i * 0.055); blob(g, m.glow, s * (p.w + 0.01), p.y - 0.07, p.z, 0.01, 0.012, 0.016, 6); }
      jet(g, m, s * 0.1, 0.04, -0.8, 0.06, 0.26);
    }
    jet(g, m, 0, -0.08, -0.8, 0.06, 0.26);
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU, c = Math.sin(a), k = Math.cos(a), L = i % 2 ? 0.98 : 0.9;
      horn(g, m.claw, [[c * 0.18, k * 0.17, -0.68], [c * 0.3, k * 0.29, -0.8], [c * 0.22, k * 0.21, -0.9], [c * 0.3, k * 0.29, -L]], 0.03, 0.03, { n: 14, nv: 6, sway: 0.05, phase: i * 1.7, waves: 0.7, tones: WEB });
    }
    // Vainas de cría que orbitan el abdomen, por detrás de las velas.
    const halo = new THREE.Group();
    halo.position.z = -0.46;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU, x = Math.cos(a) * 0.68, y = Math.sin(a) * 0.68, pod = new THREE.Group();
      pod.position.set(x, y, 0);
      pod.scale.setScalar(1.5);
      const P = profile([[0.1, 0, 0, 0], [0.07, 0.03, 0.03, 0], [0, 0.045, 0.045, 0], [-0.08, 0.025, 0.025, 0], [-0.12, 0, 0, 0]]);
      body(pod, m.sac, P, { nu: 8, nv: 8 });
      for (let j = 0; j < 3; j++) plate(pod, m.shell, P, 0.08, 0.72, { a: 0.75, at: (j / 3) * TAU, lift: 0.018, thick: 0.008, point: 0.2, nu: 4, nv: 6 });
      halo.add(pod);
    }
    g.add(halo);
    g.userData.spin.push(halo);
  },
};
