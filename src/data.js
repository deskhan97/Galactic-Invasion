// Definiciones de facciones, naves y mapa. Todo el equilibrio del juego vive aquí.

export const FACTIONS = {
  human: {
    id: 'human',
    name: 'Coalición Terrana',
    short: 'Humanos',
    css: '#4db8ff',
    color: 0x4db8ff,
    shot: 0x8fd0ff,
    desc: 'Naves blindadas y de largo alcance. Más caras, más resistentes.',
  },
  alien: {
    id: 'alien',
    name: 'Enjambre Xyr',
    short: 'Alienígenas',
    css: '#9dff4d',
    color: 0x9dff4d,
    shot: 0xb6ff5a,
    desc: 'Naves orgánicas, rápidas y baratas que se regeneran con el tiempo.',
  },
};

export const BUILD_ORDER = ['collector', 'fighter', 'corvette', 'frigate', 'destroyer'];
export const BUILD_KEYS = ['z', 'x', 'c', 'v', 'b'];

export const POP_CAP = 60;
export const START_RES = 1000;
export const MAX_QUEUE = 8;

// Multiplicador de daño según el tamaño del objetivo (S, M, L, XL).
const mult = (S, M, L, XL) => ({ S, M, L, XL });

export const SHIPS = {
  human: {
    mothership: {
      name: 'Nave Nodriza', size: 'XL', hp: 9000, speed: 9, turn: 0.25, radius: 70, pop: 0,
      weapons: [
        { kind: 'bolt', range: 300, dmg: 11, cd: 0.35, speed: 420, mult: mult(1, 1, 0.8, 0.6) },
        { kind: 'bolt', range: 300, dmg: 11, cd: 0.35, speed: 420, mult: mult(1, 1, 0.8, 0.6) },
      ],
    },
    collector: {
      name: 'Recolector', size: 'M', hp: 485, speed: 42, turn: 1.6, radius: 9, pop: 1,
      cost: 250, time: 8, cargo: 120, mineRate: 20, weapons: [],
      desc: 'Extrae mineral de los asteroides.',
    },
    fighter: {
      name: 'Interceptor', size: 'S', hp: 127, speed: 100, turn: 2.8, radius: 4, pop: 1,
      cost: 90, time: 4,
      weapons: [{ kind: 'bolt', range: 120, dmg: 7, cd: 0.3, speed: 380, mult: mult(1, 1, 0.7, 0.5) }],
      desc: 'Caza ligero. Rápido y barato.',
    },
    corvette: {
      name: 'Corbeta', size: 'M', hp: 508, speed: 60, turn: 1.8, radius: 8, pop: 2,
      cost: 220, time: 8,
      weapons: [{ kind: 'bolt', range: 190, dmg: 16, cd: 0.5, speed: 420, mult: mult(1.5, 1, 0.6, 0.5) }],
      desc: 'Anticazas. Eficaz contra naves pequeñas.',
    },
    frigate: {
      name: 'Fragata de Asalto', size: 'L', hp: 1850, speed: 30, turn: 0.7, radius: 18, pop: 4,
      cost: 600, time: 16,
      weapons: [{ kind: 'heavy', range: 310, dmg: 75, cd: 1.5, speed: 300, mult: mult(0.25, 0.7, 1, 1.2) }],
      desc: 'Nave de línea. Cañones pesados contra naves grandes.',
    },
    destroyer: {
      name: 'Destructor', size: 'XL', hp: 4850, speed: 20, turn: 0.4, radius: 32, pop: 8,
      cost: 1400, time: 30,
      weapons: [
        { kind: 'beam', range: 390, dmg: 210, cd: 2.6, mult: mult(0.1, 0.5, 1, 1.3) },
        { kind: 'bolt', range: 220, dmg: 10, cd: 0.4, speed: 420, mult: mult(1, 1, 0.6, 0.4) },
      ],
      desc: 'Nave capital con cañón de iones.',
    },
  },
  alien: {
    mothership: {
      name: 'Colmena Madre', size: 'XL', hp: 9500, speed: 10, turn: 0.28, radius: 75, pop: 0, regen: 0.002,
      weapons: [
        { kind: 'plasma', range: 280, dmg: 12, cd: 0.38, speed: 380, mult: mult(1, 1, 0.8, 0.6) },
        { kind: 'plasma', range: 280, dmg: 12, cd: 0.38, speed: 380, mult: mult(1, 1, 0.8, 0.6) },
      ],
    },
    collector: {
      name: 'Cosechador', size: 'M', hp: 330, speed: 48, turn: 1.8, radius: 9, pop: 1, regen: 0.003,
      cost: 220, time: 7, cargo: 110, mineRate: 20, weapons: [],
      desc: 'Devora mineral de los asteroides.',
    },
    fighter: {
      name: 'Zángano', size: 'S', hp: 75, speed: 115, turn: 3.1, radius: 4, pop: 1, regen: 0.003,
      cost: 65, time: 3,
      weapons: [{ kind: 'plasma', range: 105, dmg: 5.5, cd: 0.28, speed: 360, mult: mult(1, 1, 0.7, 0.5) }],
      desc: 'Enjambre ligero. Muy rápido y muy barato.',
    },
    corvette: {
      name: 'Acechador', size: 'M', hp: 350, speed: 70, turn: 2.0, radius: 8, pop: 2, regen: 0.003,
      cost: 190, time: 7,
      weapons: [{ kind: 'plasma', range: 170, dmg: 14, cd: 0.45, speed: 400, mult: mult(1.5, 1, 0.6, 0.5) }],
      desc: 'Cazador de cazas.',
    },
    frigate: {
      name: 'Devastador', size: 'L', hp: 1300, speed: 34, turn: 0.8, radius: 18, pop: 4, regen: 0.003,
      cost: 520, time: 14,
      weapons: [{ kind: 'heavy', range: 280, dmg: 66, cd: 1.4, speed: 280, mult: mult(0.25, 0.7, 1, 1.2) }],
      desc: 'Lanza esporas de plasma contra naves grandes.',
    },
    destroyer: {
      name: 'Leviatán', size: 'XL', hp: 3700, speed: 22, turn: 0.45, radius: 32, pop: 8, regen: 0.003,
      cost: 1250, time: 27,
      weapons: [
        { kind: 'beam', range: 360, dmg: 190, cd: 2.5, mult: mult(0.1, 0.5, 1, 1.3) },
        { kind: 'plasma', range: 200, dmg: 9, cd: 0.4, speed: 380, mult: mult(1, 1, 0.6, 0.4) },
      ],
      desc: 'Criatura capital con rayo desintegrador.',
    },
  },
};

// Mapa de pruebas "Sector Cero".
export const MAP = {
  name: 'Sector Cero',
  half: 2600,
  seed: 1337,
  bases: {
    human: [-1500, 0, 0],
    alien: [1500, 0, 0],
  },
  // [x, y, z, radio del campo, nº de asteroides, riqueza]
  fields: [
    [-1380, -30, 400, 150, 7, 1],
    [-1750, 50, -430, 150, 6, 1],
    [1380, 30, -400, 150, 7, 1],
    [1750, -50, 430, 150, 6, 1],
    [0, 0, 0, 230, 11, 1.6],
    [-520, 160, -820, 170, 7, 1.2],
    [520, -160, 820, 170, 7, 1.2],
    [-350, -120, 1150, 140, 5, 1],
    [350, 120, -1150, 140, 5, 1],
  ],
  start: ['collector', 'collector', 'collector', 'fighter', 'fighter', 'fighter', 'fighter', 'corvette'],
};

// ---------- Investigación ----------
// Cada línea avanza nivel a nivel. `req`: nivel de astillero necesario. `unlock`: nave que desbloquea.
// `mods` se acumula por nivel y afecta a toda la flota salvo a la nave nodriza.
const lvl = (name, cost, time, req = 0, unlock = null) => ({ name, cost, time, req, unlock });
const techs = (n, special) => ({
  shipyard: {
    name: n.shipyard,
    levels: [lvl(n.yard[0], 350, 22, 0, 'frigate'), lvl(n.yard[1], 900, 45, 0, 'destroyer')],
  },
  weapons: {
    name: n.weapons, effect: 'Daño +10 %', mods: { dmg: 0.1 },
    levels: [lvl('', 400, 30), lvl('', 700, 40, 1), lvl('', 1100, 50, 2)],
  },
  armor: {
    name: n.armor, effect: 'Casco +10 %', mods: { hp: 0.1 },
    levels: [lvl('', 400, 30), lvl('', 700, 40, 1), lvl('', 1100, 50, 2)],
  },
  engines: { name: n.engines, effect: 'Velocidad +12 %', mods: { speed: 0.12 }, levels: [lvl('', 300, 25), lvl('', 550, 35, 1)] },
  mining: { name: n.mining, effect: 'Extracción y carga +20 %', mods: { mine: 0.2 }, levels: [lvl('', 350, 25), lvl('', 650, 35, 1)] },
  special,
});

export const TECH_ORDER = ['shipyard', 'weapons', 'armor', 'engines', 'mining', 'special'];
export const TECHS = {
  human: techs(
    { shipyard: 'Astillero', yard: ['Astillero pesado', 'Astillero capital'], weapons: 'Munición de tungsteno', armor: 'Blindaje compuesto', engines: 'Motores de fusión', mining: 'Taladros láser' },
    { name: 'Telemetría de largo alcance', effect: 'Alcance de armas +12 %', mods: { range: 0.12 }, levels: [lvl('', 800, 40, 1)] },
  ),
  alien: techs(
    { shipyard: 'Cámara de gestación', yard: ['Gestación mayor', 'Gestación colosal'], weapons: 'Plasma volátil', armor: 'Quitina densa', engines: 'Propulsión bioeléctrica', mining: 'Enzimas voraces' },
    { name: 'Metabolismo acelerado', effect: 'Regeneración x2', mods: { regen: 1 }, levels: [lvl('', 800, 40, 1)] },
  ),
};
