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
    hull: std(0xa9adb0, { metalness: 0.4, roughness: 0.62, userData: { windows: true } }),
    plate: std(0x6c7278, { metalness: 0.45, roughness: 0.6, userData: { windows: true } }),
    dark: std(0x34373c, { metalness: 0.6, roughness: 0.55 }),
    accent: std(0x1f62b8, { metalness: 0.25, roughness: 0.6 }),
    glass: std(0x0c1c2c, { metalness: 0.9, roughness: 0.12 }),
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

// ---------- Piezas de astillero (humanos) ----------
// Une anillos de puntos en una superficie cerrada. Cada anillo va en sentido antihorario visto desde +Z.
function skin(rings) {
  const out = [];
  const tri = (a, b, c) => out.push(...a, ...b, ...c);
  const n = rings[0].length;
  for (let k = 0; k < rings.length - 1; k++) {
    const a = rings[k], b = rings[k + 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri(a[i], a[j], b[j]);
      tri(a[i], b[j], b[i]);
    }
  }
  const a = rings[0], b = rings[rings.length - 1];
  for (let i = 1; i < n - 1; i++) {
    tri(a[0], a[i + 1], a[i]);
    tri(b[0], b[i], b[i + 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((out.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

// Casco: secciones [z, ancho, alto, y = 0, x = 0] de popa a proa.
// top y bot son los chaflanes: 0 = esquina recta, 1 = sección en punta.
function loft(g, mat, sections, top = 0.35, bot = top) {
  const rings = sections.map(([z, w, h, y = 0, x = 0]) => {
    const a = w / 2, b = h / 2;
    // Chaflán a 45° salvo que no quepa en la sección.
    const t = Math.min(a, b) * top, u = Math.min(a, b) * bot;
    return [
      [a, -b + u], [a, b - t], [a - t, b], [-a + t, b], [-a, b - t], [-a, -b + u], [-a + u, -b], [a - u, -b],
    ].map(([px, py]) => [x + px, y + py, z]);
  });
  return P(g, skin(rings), mat, 0, 0, 0, 1, 1, 1);
}

// Plancha (ala, aleta, blindaje): contorno [x, z, y, grosor] visto desde arriba. side = -1 la refleja.
function plate(g, mat, pts, side = 1) {
  let list = pts.map(([x, z, y = 0, t = 0.04]) => [x * side, z, y, t]);
  let area = 0;
  list.forEach(([x, z], i) => { const [x2, z2] = list[(i + 1) % list.length]; area += x * z2 - x2 * z; });
  if (area > 0) list = list.reverse();
  // skin apila en Z: aquí la pila va en Y, de abajo a arriba.
  const ring = (k) => list.map(([x, z, y, t]) => [x, y + (k * t) / 2, z]);
  return P(g, skin([ring(-1), ring(1)]), mat, 0, 0, 0, 1, 1, 1);
}
const both = (f) => { f(1); f(-1); };

const BELL = skin([[0.26, 0.2], [0.42, -0.5], [0.5, -0.5], [0.46, -0.1], [0.34, 0.5]].map(([r, z]) =>
  Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * Math.PI * 2) * r, Math.sin((i / 16) * Math.PI * 2) * r, z])));

// Tobera hueca con el fondo encendido; z es el borde de salida.
function thruster(g, m, x, y, z, d) {
  P(g, BELL, m.dark, x, y, z + d * 0.45, d, d, d * 0.9);
  P(g, G.cyl, m.glow, x, y, z + d * 0.55, d * 0.6, d * 0.6, d * 0.08);
  engine(g, m, x, y, z + d * 0.15, d * 0.52);
}

// Torreta de n cañones. s = ancho; up = -1 la cuelga bajo el casco; aim gira en horizontal.
function turret(g, m, x, y, z, s, { up = 1, aim = 0, n = 2, len = 1.5 } = {}) {
  const t = new THREE.Group();
  t.position.set(x, y, z);
  t.rotation.set(0, aim, up < 0 ? Math.PI : 0);
  P(t, G.cyl, m.dark, 0, s * 0.08, 0, s * 0.9, s * 0.9, s * 0.3, Math.PI / 2);
  loft(t, m.hull, [[-s * 0.55, s * 0.7, s * 0.34, s * 0.36], [s * 0.1, s, s * 0.44, s * 0.4], [s * 0.55, s * 0.66, s * 0.22, s * 0.32]], 0.6, 0);
  for (let i = 0; i < n; i++) {
    const bx = n === 1 ? 0 : (i / (n - 1) - 0.5) * s * 0.5;
    P(t, G.cyl, m.dark, bx, s * 0.36, s * (0.4 + len / 2), s * 0.13, s * 0.13, s * len);
    P(t, G.cyl, m.dark, bx, s * 0.36, s * (0.35 + len), s * 0.2, s * 0.2, s * 0.22);
  }
  g.add(t);
}

const mast = (g, m, x, y, z, h, w = 0.012) => P(g, G.box, m.dark, x, y + h / 2, z, w, h, w);

// Coalición Terrana: proas en cuña, blindaje gris a tiras, franjas azules y popa mecánica a la vista.
// Cada clase se reconoce por su silueta: flecha, martillo, pinza, doble cañón, horquilla y anillo.
const H = {
  // Flecha: ala en delta invertida, dos góndolas y cañones en las puntas.
  fighter(g, m) {
    loft(g, m.hull, [[-0.62, 0.2, 0.16], [-0.3, 0.3, 0.26, 0.01], [0.15, 0.26, 0.24], [0.6, 0.15, 0.13, -0.03], [0.96, 0.03, 0.03, -0.05]], 0.6, 0.45);
    loft(g, m.glass, [[-0.12, 0.08, 0.06, 0.13], [0.08, 0.15, 0.14, 0.13], [0.3, 0.11, 0.1, 0.09], [0.48, 0.03, 0.03, 0.05]], 0.8, 0);
    loft(g, m.accent, [[-0.6, 0.07, 0.08, 0.1], [-0.12, 0.1, 0.09, 0.135]], 0.6, 0);
    both((k) => {
      loft(g, m.plate, [[-0.66, 0.17, 0.17, 0, k * 0.21], [-0.2, 0.2, 0.2, 0, k * 0.21], [0.12, 0.15, 0.17, 0, k * 0.2]], 0.5);
      P(g, G.box, m.dark, k * 0.2, 0, 0.122, 0.1, 0.11, 0.01);
      plate(g, m.hull, [[0.28, 0.02, 0, 0.07], [0.86, -0.12, -0.08, 0.03], [0.86, -0.36, -0.08, 0.03], [0.28, -0.52, 0, 0.07]], k);
      plate(g, m.accent, [[0.56, -0.05, -0.036, 0.062], [0.72, -0.087, -0.058, 0.052], [0.72, -0.4, -0.058, 0.052], [0.56, -0.442, -0.036, 0.062]], k);
      plate(g, m.plate, [[0.1, 0.56, -0.02, 0.025], [0.3, 0.38, -0.02, 0.015], [0.3, 0.3, -0.02, 0.015], [0.11, 0.34, -0.02, 0.025]], k);
      loft(g, m.dark, [[-0.42, 0.06, 0.07, -0.08, k * 0.88], [0.05, 0.08, 0.09, -0.08, k * 0.88], [0.16, 0.05, 0.05, -0.08, k * 0.88]], 0.5);
      P(g, G.cyl, m.dark, k * 0.88, -0.08, 0.3, 0.028, 0.028, 0.36);
      // Derivas inclinadas hacia fuera
      const fin = plate(g, m.accent, [[0, -0.22, 0, 0.035], [0.3, -0.5, 0, 0.015], [0.3, -0.68, 0, 0.015], [0, -0.6, 0, 0.035]]);
      fin.position.set(k * 0.24, 0.07, 0);
      fin.rotation.z = Math.PI / 2 - k * 0.4;
      thruster(g, m, k * 0.21, 0, -0.78, 0.17);
    });
  },
  // Martillo: proa ancha con sensores y torretas arriba y abajo para cubrir todos los ángulos.
  corvette(g, m) {
    loft(g, m.hull, [[-0.68, 0.3, 0.24], [-0.4, 0.4, 0.34], [0.2, 0.34, 0.3], [0.5, 0.24, 0.22]], 0.5);
    loft(g, m.hull, [[0.4, 0.44, 0.2], [0.55, 0.74, 0.22], [0.74, 0.66, 0.16], [0.88, 0.4, 0.07]], 0.5);
    P(g, G.box, m.light, 0, 0, 0.881, 0.3, 0.022, 0.006);
    loft(g, m.plate, [[-0.6, 0.18, 0.12, 0.2], [-0.32, 0.22, 0.2, 0.22], [-0.2, 0.16, 0.12, 0.19]], 0.6, 0);
    loft(g, m.glass, [[-0.31, 0.16, 0.06, 0.295], [-0.19, 0.13, 0.05, 0.235]], 0.3, 0);
    mast(g, m, 0.06, 0.3, -0.45, 0.2, 0.014);
    turret(g, m, 0, 0.14, 0.12, 0.23);
    turret(g, m, 0, -0.14, 0.02, 0.23, { up: -1 });
    both((k) => {
      P(g, G.cyl, m.dark, k * 0.3, 0.02, 0.86, 0.035, 0.035, 0.24);
      P(g, G.cyl, m.dark, k * 0.24, -0.03, 0.86, 0.035, 0.035, 0.2);
      plate(g, m.dark, [[0.15, -0.02, 0, 0.1], [0.44, -0.12, -0.04, 0.08], [0.44, -0.46, -0.04, 0.08], [0.15, -0.5, 0, 0.1]], k);
      loft(g, m.plate, [[-0.7, 0.2, 0.22, -0.04, k * 0.5], [-0.35, 0.26, 0.3, -0.04, k * 0.5], [0.02, 0.22, 0.26, -0.04, k * 0.5], [0.24, 0.08, 0.1, -0.04, k * 0.5]], 0.5);
      loft(g, m.accent, [[-0.6, 0.05, 0.12, -0.04, k * 0.61], [-0.32, 0.05, 0.14, -0.04, k * 0.625], [0, 0.05, 0.12, -0.04, k * 0.605]], 0.3);
      plate(g, m.accent, [[0.23, 0.56, 0, 0.236], [0.29, 0.56, 0, 0.236], [0.27, 0.72, 0, 0.18], [0.21, 0.72, 0, 0.18]], k);
      thruster(g, m, k * 0.5, -0.04, -0.84, 0.23);
    });
  },
  // Pinza: brazos de extracción delante, tolva abierta y depósitos de mineral a los lados.
  collector(g, m) {
    loft(g, m.plate, [[-0.66, 0.34, 0.3], [-0.5, 0.44, 0.4], [0.2, 0.44, 0.4], [0.36, 0.5, 0.44]], 0.4);
    // Tolva: marco hueco con el horno encendido al fondo
    P(g, G.box, m.light, 0, 0, 0.37, 0.34, 0.26, 0.02);
    for (const x of [-0.085, 0, 0.085]) P(g, G.box, m.dark, x, 0, 0.4, 0.025, 0.36, 0.03);
    for (const y of [0.19, -0.19]) loft(g, m.dark, [[0.34, 0.5, 0.08, y], [0.56, 0.6, 0.07, y * 1.35]], 0.2);
    both((k) => {
      loft(g, m.dark, [[0.34, 0.09, 0.42, 0, k * 0.22], [0.56, 0.08, 0.5, 0, k * 0.29]], 0.2);
      for (const z of [-0.34, 0.02]) {
        P(g, G.cyl, m.hull, k * 0.42, 0.02, z, 0.38, 0.42, 0.31);
        P(g, G.cyl, m.accent, k * 0.42, 0.02, z, 0.39, 0.43, 0.07);
      }
      P(g, G.box, m.dark, k * 0.42, 0.02, -0.16, 0.2, 0.24, 0.7);
      loft(g, m.plate, [[-0.55, 0.12, 0.08, -0.24, k * 0.34], [0.3, 0.12, 0.08, -0.24, k * 0.34]], 0.4);
      // Brazo articulado: hombro, antebrazo y garra
      P(g, G.cyl, m.dark, k * 0.52, -0.02, 0.32, 0.16, 0.16, 0.18, Math.PI / 2);
      loft(g, m.hull, [[0.26, 0.09, 0.13, -0.02, k * 0.5], [0.62, 0.08, 0.1, -0.02, k * 0.58]], 0.4);
      P(g, G.cyl, m.dark, k * 0.58, -0.02, 0.63, 0.12, 0.12, 0.13, Math.PI / 2);
      loft(g, m.accent, [[0.6, 0.08, 0.11, -0.02, k * 0.58], [0.8, 0.06, 0.08, -0.02, k * 0.46], [0.94, 0.02, 0.03, -0.02, k * 0.3]], 0.4);
      thruster(g, m, k * 0.14, 0, -0.82, 0.22);
    });
    // Cabina elevada
    loft(g, m.hull, [[-0.4, 0.2, 0.16, 0.26], [-0.12, 0.28, 0.22, 0.28], [0.12, 0.22, 0.12, 0.24]], 0.5, 0);
    loft(g, m.glass, [[0.0, 0.2, 0.09, 0.32], [0.13, 0.17, 0.05, 0.285]], 0.4, 0);
    P(g, G.box, m.light, 0.05, 0.385, -0.16, 0.03, 0.03, 0.03);
    mast(g, m, -0.08, 0.36, -0.28, 0.2, 0.012);
  },
  // Doble cañón: dos piezas pesadas a lo largo del casco y una cuña blindada entre ellas.
  frigate(g, m) {
    loft(g, m.hull, [[-0.78, 0.24, 0.24], [-0.5, 0.3, 0.3], [0.1, 0.26, 0.28], [0.55, 0.18, 0.2, -0.01], [0.86, 0.06, 0.07, -0.03]], 0.5);
    loft(g, m.dark, [[-0.6, 0.12, 0.12, -0.16], [0.35, 0.1, 0.1, -0.13]], 0.5);
    // Puente escalonado
    loft(g, m.plate, [[-0.66, 0.18, 0.12, 0.18], [-0.2, 0.2, 0.12, 0.18], [0, 0.12, 0.04, 0.15]], 0.5, 0);
    loft(g, m.hull, [[-0.56, 0.12, 0.14, 0.29], [-0.36, 0.16, 0.16, 0.3], [-0.28, 0.12, 0.08, 0.27]], 0.5, 0);
    P(g, G.box, m.light, 0, 0.28, -0.279, 0.09, 0.02, 0.006);
    mast(g, m, 0.04, 0.36, -0.5, 0.16, 0.009);
    mast(g, m, -0.04, 0.36, -0.46, 0.1, 0.009);
    turret(g, m, 0, 0.135, 0.18, 0.11);
    turret(g, m, 0, -0.21, -0.2, 0.11, { up: -1 });
    both((k) => {
      // Cañón pesado: recámara, camisa y boca
      loft(g, m.plate, [[-0.52, 0.12, 0.18, 0, k * 0.24], [-0.36, 0.19, 0.25, 0, k * 0.25], [0.2, 0.17, 0.23, 0, k * 0.25], [0.32, 0.11, 0.14, 0, k * 0.24]], 0.5);
      P(g, G.cyl, m.dark, k * 0.24, 0, 0.55, 0.075, 0.075, 0.56);
      P(g, G.cyl, m.dark, k * 0.24, 0, 0.42, 0.11, 0.11, 0.14);
      P(g, G.cyl, m.dark, k * 0.24, 0, 0.82, 0.115, 0.115, 0.11);
      P(g, G.cyl, m.glow, k * 0.24, 0, 0.872, 0.05, 0.05, 0.012);
      loft(g, m.accent, [[-0.32, 0.03, 0.12, 0, k * 0.342], [0.16, 0.03, 0.11, 0, k * 0.332]], 0.3);
      for (const z of [-0.24, -0.08, 0.08]) P(g, G.box, m.dark, k * 0.25, 0.115, z, 0.1, 0.03, 0.07);
      loft(g, m.accent, [[0.2, 0.012, 0.05, 0.03, k * 0.119], [0.55, 0.012, 0.04, 0.02, k * 0.088]], 0);
      plate(g, m.plate, [[0.1, -0.5, 0, 0.05], [0.42, -0.66, -0.1, 0.03], [0.42, -0.82, -0.1, 0.03], [0.1, -0.78, 0, 0.05]], k);
      for (const y of [0.085, -0.085]) thruster(g, m, k * 0.105, y, -0.94, 0.165);
    });
    loft(g, m.dark, [[-0.84, 0.38, 0.36], [-0.68, 0.4, 0.38], [-0.6, 0.28, 0.28]], 0.5);
  },
  // Horquilla: el cañón de iones ocupa el eje entre dos proas; baterías en cubierta.
  destroyer(g, m) {
    loft(g, m.hull, [[-0.8, 0.34, 0.2], [-0.45, 0.46, 0.26], [0.05, 0.4, 0.24], [0.4, 0.3, 0.2]], 0.55);
    loft(g, m.plate, [[-0.7, 0.24, 0.1, -0.15], [0, 0.26, 0.12, -0.16], [0.3, 0.12, 0.05, -0.12]], 0, 0.6);
    // Cañón de iones
    P(g, G.cyl, m.dark, 0, 0, 0.44, 0.13, 0.13, 0.3);
    P(g, G.cyl, m.glow, 0, 0, 0.68, 0.035, 0.035, 0.42);
    for (const z of [0.52, 0.64, 0.76]) P(g, G.torus, m.dark, 0, 0, z, 0.12, 0.12, 0.45);
    // Cubierta superior y torre
    loft(g, m.plate, [[-0.76, 0.24, 0.08, 0.15], [-0.05, 0.26, 0.08, 0.15], [0.12, 0.18, 0.02, 0.125]], 0.5, 0);
    loft(g, m.hull, [[-0.62, 0.15, 0.1, 0.23], [-0.3, 0.18, 0.12, 0.24], [-0.2, 0.12, 0.05, 0.21]], 0.5, 0);
    loft(g, m.hull, [[-0.54, 0.09, 0.1, 0.34], [-0.4, 0.13, 0.11, 0.345], [-0.35, 0.1, 0.06, 0.33]], 0.5, 0);
    P(g, G.box, m.light, 0, 0.335, -0.349, 0.075, 0.014, 0.004);
    P(g, G.box, m.light, 0, 0.215, -0.199, 0.09, 0.012, 0.004);
    P(g, G.box, m.dark, 0, 0.42, -0.48, 0.14, 0.02, 0.03);
    mast(g, m, 0.03, 0.39, -0.5, 0.14, 0.006);
    mast(g, m, -0.03, 0.39, -0.46, 0.09, 0.006);
    turret(g, m, 0, 0.18, -0.06, 0.1, { n: 3 });
    turret(g, m, 0, 0.12, 0.22, 0.09, { n: 3 });
    turret(g, m, 0, 0.18, -0.7, 0.08, { aim: Math.PI });
    turret(g, m, 0, -0.21, -0.05, 0.09, { up: -1 });
    turret(g, m, 0, -0.19, -0.5, 0.09, { up: -1, aim: Math.PI });
    both((k) => {
      // Proa bífida
      loft(g, m.hull, [[0.2, 0.17, 0.22, 0, k * 0.17], [0.5, 0.15, 0.2, 0, k * 0.155], [0.8, 0.1, 0.14, 0, k * 0.135], [0.97, 0.03, 0.05, -0.02, k * 0.115]], 0.5);
      loft(g, m.accent, [[0.3, 0.02, 0.07, 0, k * 0.247], [0.74, 0.02, 0.05, 0, k * 0.192]], 0.2);
      // Cinturón blindado a tramos
      [[-0.62, -0.38], [-0.35, -0.11], [-0.08, 0.16]].forEach(([a, b], i) =>
        loft(g, i === 1 ? m.accent : m.plate, [[a, 0.07, 0.17, -0.01, k * (0.235 - i * 0.008)], [b, 0.07, 0.17, -0.01, k * (0.231 - i * 0.008)]], 0.5));
      turret(g, m, k * 0.19, 0.105, 0.02, 0.055, { aim: k * 0.5 });
      turret(g, m, k * 0.2, 0.115, -0.3, 0.055, { aim: k * 0.9 });
      plate(g, m.plate, [[0.18, -0.55, 0, 0.05], [0.44, -0.72, -0.03, 0.025], [0.44, -0.88, -0.03, 0.025], [0.18, -0.84, 0, 0.05]], k);
      plate(g, m.accent, [[0.38, -0.67, -0.024, 0.034], [0.445, -0.715, -0.031, 0.03], [0.445, -0.885, -0.031, 0.03], [0.38, -0.875, -0.024, 0.034]], k);
      thruster(g, m, k * 0.15, 0, -0.96, 0.17);
    });
    loft(g, m.dark, [[-0.86, 0.46, 0.27], [-0.72, 0.5, 0.31], [-0.62, 0.38, 0.25]], 0.5);
    thruster(g, m, 0, 0.055, -0.96, 0.12);
    thruster(g, m, 0, -0.07, -0.96, 0.12);
  },
  // Anillo: ciudad astillero con hábitat giratorio, hangares en los costados y proa acorazada.
  mothership(g, m) {
    loft(g, m.dark, [[-0.8, 0.2, 0.2], [0.6, 0.2, 0.2]], 0.4);
    // Proa: bloque acorazado y hangar frontal
    loft(g, m.hull, [[0.14, 0.28, 0.22], [0.26, 0.4, 0.3], [0.62, 0.38, 0.28], [0.84, 0.26, 0.17, -0.01], [0.97, 0.12, 0.05, -0.03]], 0.5);
    loft(g, m.plate, [[0.2, 0.2, 0.08, 0.17], [0.55, 0.22, 0.08, 0.165], [0.74, 0.1, 0.02, 0.12]], 0.5, 0);
    loft(g, m.plate, [[0.2, 0.22, 0.1, -0.17], [0.56, 0.22, 0.1, -0.165], [0.72, 0.1, 0.03, -0.12]], 0, 0.5);
    // Torre de mando, por delante del anillo
    loft(g, m.hull, [[0.2, 0.1, 0.1, 0.25], [0.36, 0.13, 0.11, 0.255], [0.43, 0.08, 0.05, 0.23]], 0.5, 0);
    loft(g, m.plate, [[0.22, 0.07, 0.07, 0.335], [0.32, 0.09, 0.07, 0.335], [0.35, 0.07, 0.04, 0.325]], 0.5, 0);
    P(g, G.box, m.light, 0, 0.328, 0.351, 0.052, 0.01, 0.003);
    P(g, G.box, m.light, 0, 0.235, 0.431, 0.06, 0.01, 0.003);
    mast(g, m, 0.02, 0.37, 0.24, 0.12, 0.005);
    mast(g, m, -0.02, 0.37, 0.27, 0.07, 0.005);
    turret(g, m, 0, 0.19, 0.56, 0.06, { n: 3 });
    turret(g, m, 0, -0.2, 0.52, 0.06, { up: -1, n: 3 });
    // Bloque central: módulos de carga bajo el anillo
    loft(g, m.plate, [[-0.42, 0.26, 0.24], [-0.3, 0.32, 0.3], [0.08, 0.32, 0.3], [0.16, 0.26, 0.22]], 0.5);
    both((k) => {
      // Hangar lateral con la boca iluminada
      loft(g, m.plate, [[0.24, 0.08, 0.16, -0.02, k * 0.215], [0.62, 0.07, 0.15, -0.02, k * 0.205]], 0.3);
      P(g, G.box, m.dark, k * 0.249, -0.02, 0.42, 0.012, 0.1, 0.27, 0, k * -0.02);
      P(g, G.box, m.light, k * 0.254, -0.05, 0.42, 0.008, 0.016, 0.24, 0, k * -0.02);
      loft(g, m.accent, [[0.26, 0.012, 0.024, 0.075, k * 0.203], [0.6, 0.012, 0.024, 0.075, k * 0.194]], 0);
      loft(g, m.accent, [[0.66, 0.05, 0.15, 0, k * 0.166], [0.78, 0.05, 0.11, 0, k * 0.135]], 0.4);
      // Depósitos entre el anillo y los motores
      for (const y of [0.1, -0.1]) {
        P(g, G.cyl, m.hull, k * 0.15, y, -0.52, 0.17, 0.17, 0.24);
        P(g, G.cyl, m.accent, k * 0.15, y, -0.52, 0.175, 0.175, 0.03);
      }
      turret(g, m, k * 0.09, 0.1, 0.72, 0.04, { aim: k * 0.6 });
      turret(g, m, k * 0.18, 0.13, -0.74, 0.045, { aim: Math.PI - k * 0.5 });
      // Radiadores
      plate(g, m.dark, [[0.2, -0.56, 0, 0.03], [0.5, -0.66, 0, 0.012], [0.5, -0.82, 0, 0.012], [0.2, -0.84, 0, 0.03]], k);
      plate(g, m.accent, [[0.46, -0.645, 0, 0.018], [0.505, -0.66, 0, 0.018], [0.505, -0.822, 0, 0.018], [0.46, -0.825, 0, 0.018]], k);
      for (const y of [0.09, -0.09]) thruster(g, m, k * 0.13, y, -0.96, 0.16);
    });
    loft(g, m.hull, [[-0.84, 0.44, 0.36], [-0.7, 0.46, 0.38], [-0.62, 0.34, 0.3]], 0.5);
    loft(g, m.dark, [[-0.88, 0.4, 0.33], [-0.8, 0.4, 0.33]], 0.5);
    thruster(g, m, 0, 0, -0.96, 0.12);

    // Anillo hábitat: 24 módulos, cuatro de ellos esclusas donde llegan los radios
    const ring = new THREE.Group();
    ring.position.z = -0.12;
    const N = 24, R = 0.62;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, dock = i % 6 === 3;
      const w = 2 * R * Math.tan(Math.PI / N);
      const s = new THREE.Group();
      s.rotation.z = a;
      ring.add(s);
      // Sección en X (radio) × Y (tangente), extruida en Z
      const d = dock ? 0.12 : i % 2 ? 0.075 : 0.085, L = dock ? 0.25 : i % 2 ? 0.15 : 0.19;
      loft(s, dock ? m.accent : i % 2 ? m.plate : m.hull, [[-L / 2, d * 0.6, w, 0, R], [-L / 2 + 0.03, d, w * 1.06, 0, R], [L / 2 - 0.03, d, w * 1.06, 0, R], [L / 2, d * 0.6, w, 0, R]], 0);
      if (!dock) both((k) => P(s, G.box, m.light, R - d / 2 - 0.001, 0, k * 0.03, 0.004, w * 0.7, 0.01));
      else {
        P(s, G.box, m.dark, R * 0.57, 0, 0, R * 0.78, 0.045, 0.06);
        both((k) => P(s, G.box, m.plate, R * 0.57, k * 0.032, 0, R * 0.7, 0.012, 0.03));
        P(s, G.box, m.light, R + d / 2, 0, 0, 0.006, 0.03, 0.1);
      }
    }
    P(ring, G.cyl, m.dark, 0, 0, 0, 0.44, 0.44, 0.14);
    P(ring, G.cyl, m.accent, 0, 0, 0, 0.45, 0.45, 0.03);
    g.add(ring);
    g.userData.spin.push(ring);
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
    // Planchas grandes; algunas se subdividen en otras menores. El tamaño crece con la nave.
    color: `
      vec2 g = q / (vec2(1.6, 1.0) * 0.5 * pow(uS, 0.6));
      vec2 big = floor(g);
      float cut = 1.0 + step(0.55, h21(big + 11.0));
      vec2 w = fwidth(g) * cut * 1.1 + 0.018; // antes de subdividir: la derivada salta en los bordes
      g *= cut;
      vec2 id = floor(g), f = fract(g);
      float line = max(1.0 - smoothstep(0.0, w.x, min(f.x, 1.0 - f.x)), 1.0 - smoothstep(0.0, w.y, min(f.y, 1.0 - f.y)));
      float fade = 1.0 - smoothstep(0.2, 0.7, max(w.x, w.y));
      diffuseColor.rgb *= mix(1.0, (0.86 + 0.2 * h21(id + big)) * (1.0 - 0.5 * line), fade);`,
    // Hileras de ventanas en los costados, solo en naves con tripulación numerosa.
    glow: `
      vec2 gw = vO.zy / vec2(0.8, 0.9);
      vec2 fw = fract(gw), iw = floor(gw);
      float deck = step(0.6, h21(vec2(iw.y, 3.0))) * step(0.45, h21(vec2(floor(iw.x / 9.0), iw.y)));
      float on = deck * step(0.3, h21(iw + 7.0)) * step(0.7, an.x) * uW;
      float win = on * step(0.25, fw.x) * step(fw.x, 0.75) * step(0.35, fw.y) * step(fw.y, 0.65);
      totalEmissiveRadiance += vec3(1.0, 0.82, 0.5) * win * 1.3;`,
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
    sh.uniforms.uW = { value: mat.userData.windows && scale > 9.5 ? 1 : 0 };
    sh.uniforms.uT = shipTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uS; varying vec3 vO; varying vec3 vON;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position * uS; vON = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uS; uniform float uT; uniform float uW; varying vec3 vO; varying vec3 vON;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float vn(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an = abs(vON);
        vec2 q = an.x > 0.6 ? vO.zy : (an.y > 0.6 ? vO.zx : vO.xy);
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
