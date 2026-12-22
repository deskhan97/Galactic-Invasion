// Pruebas de la simulación sin navegador: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Sim } from '../src/sim.js';

const DT = 1 / 30;
const run = (sim, secs, until = () => false) => {
  for (let i = 0; i < secs / DT && !until(); i++) { sim.step(DT); sim.events.length = 0; }
};
const of = (sim, f, type) => sim.ships.filter((s) => s.faction === f && s.type === type);

test('los recolectores extraen y entregan mineral', () => {
  for (const f of ['human', 'alien']) {
    const sim = new Sim();
    run(sim, 90);
    assert.ok(sim.teams[f].mined > 600, `${f} extrajo ${sim.teams[f].mined}`);
  }
});

test('las naves llegan a su destino en 3D y rodean obstáculos', () => {
  const sim = new Sim();
  const m = sim.teams.human.mother.pos;
  const ships = [...of(sim, 'human', 'fighter'), ...of(sim, 'human', 'corvette')];
  const dest = new Vector3(m.x - 400, 220, m.z); // al otro lado de la nodriza
  sim.orderMove(ships, dest, { formation: 'esfera' });
  run(sim, 40);
  for (const s of ships) assert.ok(s.pos.distanceTo(dest) < 60, `${s.type} a ${s.pos.distanceTo(dest)}`);
});

test('la construcción cobra, respeta la cola y permite cancelar', () => {
  const sim = new Sim();
  const t = sim.teams.human;
  const r0 = t.res;
  assert.equal(sim.build('human', 'fighter'), null);
  assert.equal(t.res, r0 - 90);
  sim.cancel('human', 0);
  assert.equal(t.res, r0);
  t.res = 100;
  assert.equal(sim.build('human', 'destroyer'), 'mineral');
  sim.build('human', 'fighter');
  run(sim, 6);
  assert.equal(of(sim, 'human', 'fighter').length, 5);
});

test('un ataque destruye la nodriza y decide la partida', () => {
  const sim = new Sim();
  const e = sim.teams.alien.mother;
  const fleet = Array.from({ length: 8 }, (_, i) => sim.spawn('human', 'destroyer', e.pos.clone().add(new Vector3(-600, 0, (i - 4) * 80)), new Vector3(1, 0, 0)));
  sim.orderAttack(fleet, e);
  run(sim, 120, () => sim.winner);
  assert.equal(sim.winner, 'human');
});
