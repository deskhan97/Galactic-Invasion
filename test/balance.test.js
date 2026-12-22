// Pruebas de la simulación sin navegador: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim.js';

const DT = 1 / 30;
const run = (sim, secs, until = () => false) => {
  for (let i = 0; i < secs / DT && !until(); i++) { sim.step(DT); sim.events.length = 0; }
};

test('IA contra IA: la partida termina y nada diverge', () => {
  const wins = { human: 0, alien: 0 };
  for (let seed = 1; seed <= 8; seed++) {
    const sim = new Sim({ ai: { human: 'normal', alien: 'normal' }, seed });
    run(sim, 2400, () => sim.winner);
    for (const s of sim.ships) assert.ok(Number.isFinite(s.pos.x + s.pos.y + s.pos.z + s.hp));
    assert.ok(sim.winner, `semilla ${seed} sin ganador`);
    wins[sim.winner]++;
    const h = sim.teams.human, a = sim.teams.alien;
    console.log(`semilla ${seed}: ${sim.winner} en ${(sim.time / 60).toFixed(1)} min | humanos ${h.built}/${h.lost} | alien ${a.built}/${a.lost}`);
  }
  assert.ok(wins.human && wins.alien, 'una facción gana siempre: revisar equilibrio');
});
