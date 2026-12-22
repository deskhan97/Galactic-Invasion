// Emite el estado de una partida IA contra IA de la versión web, en el mismo formato que `gi_tests trace`.
// Uso: node trace.mjs <semilla> <segundos>
import { Sim } from '../../src/sim.js';

const [seed, secs] = process.argv.slice(2).map(Number);
const sim = new Sim({ ai: { human: 'normal', alien: 'normal' }, seed });
const types = ['mothership', 'collector', 'fighter', 'corvette', 'frigate', 'destroyer'];
for (let i = 0; i <= secs * 30; i++) {
  if (i % 150 === 0) {
    const { human: h, alien: a } = sim.teams;
    console.log('T', i / 30, h.res, a.res, h.built, a.built, h.lost, a.lost, sim.ships.length);
    for (const s of sim.ships) console.log(s.id, s.faction === 'human' ? 0 : 1, types.indexOf(s.type), s.pos.x, s.pos.y, s.pos.z, s.hp, s.cargo);
  }
  sim.step(1 / 30);
  sim.events.length = 0;
}
