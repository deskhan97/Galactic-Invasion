// IA estratégica: economía, composición de flota, defensa y oleadas de ataque.
// Solo conoce la posición de lo que ven sus sensores (y dónde está la base enemiga).

export const LEVELS = {
  easy: { name: 'Fácil', income: 0.7, collectors: 4, wave: 9, grow: 3, think: 2.5, tech: 12 },
  normal: { name: 'Normal', income: 1, collectors: 6, wave: 12, grow: 5, think: 1.2, tech: 7 },
  hard: { name: 'Difícil', income: 1.3, collectors: 8, wave: 15, grow: 8, think: 0.6, tech: 5 },
};

// Orden de investigación. `tech` en LEVELS: flota mínima antes de invertir (sube con cada mejora).
const PLAN = ['shipyard', 'mining', 'weapons', 'armor', 'shipyard', 'special', 'weapons', 'armor', 'mining', 'engines', 'weapons', 'armor', 'engines'];

export class AI {
  constructor(sim, faction, level = 'normal') {
    this.sim = sim;
    this.f = faction;
    this.enemy = faction === 'human' ? 'alien' : 'human';
    this.L = LEVELS[level];
    this.team = sim.teams[faction];
    this.team.income = this.L.income;
    this.timer = 2;
    this.waveSize = this.L.wave;
    this.wave = new Set();
    this.waveStart = 0;
    this.defending = false;
    this.enabled = true;
  }

  update(dt) {
    if (!this.enabled) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = this.L.think;
    const mine = this.sim.ships.filter((s) => s.faction === this.f && !s.dead);
    const army = mine.filter((s) => s.def.weapons.length && !s.mother);
    const collectors = mine.filter((s) => s.type === 'collector');
    this.economy(collectors);
    this.production(army, collectors);
    this.war(army, mine);
  }

  economy(collectors) {
    for (const c of collectors) if (c.order.type === 'idle') this.sim.autoMine(c);
  }

  production(army, collectors) {
    const { sim, team, f } = this;
    if (this.research(army)) return; // ahorrando para una mejora
    if (team.queue.length >= 2) return;
    const queued = team.queue.filter((t) => t === 'collector').length;
    if (collectors.length + queued < this.L.collectors && (army.length >= 4 || collectors.length < 3)) {
      sim.build(f, 'collector');
      return;
    }
    const count = (t) => army.filter((s) => s.type === t).length + team.queue.filter((q) => q === t).length;
    const seen = { S: 0, M: 0, L: 0, XL: 0 };
    for (const e of sim.ships) if (e.faction === this.enemy && e.seen[f] && !e.mother) seen[e.def.size]++;
    // Peso deseado de cada tipo; crece hacia naves grandes con el tiempo y responde a lo que ve.
    const want = {
      fighter: 6 + seen.L * 0.5,
      corvette: 3 + seen.S * 0.5,
      frigate: sim.unlocked(f, 'frigate') ? 3 + seen.L + seen.XL * 1.5 : 0,
      destroyer: sim.unlocked(f, 'destroyer') ? 1.6 + seen.XL : 0,
    };
    let best = null, bs = Infinity;
    for (const k in want) {
      if (!want[k]) continue;
      const r = (count(k) + 0.5) / want[k];
      if (r < bs) { bs = r; best = k; }
    }
    // Ahorra para la nave elegida; si sobra mineral, construye lo que se pueda.
    if (best && sim.build(f, best) === 'flota') {
      for (const k of ['frigate', 'corvette', 'fighter']) if (!sim.build(f, k)) break;
    }
  }

  research(army) {
    const { sim, team, f } = this;
    if (team.research || this.defending) return false;
    const id = PLAN[team.techs];
    if (!id) return false;
    const pop = army.reduce((n, s) => n + s.def.pop, 0);
    if (pop < Math.min(30, this.L.tech + team.techs * 3)) return false;
    return sim.startResearch(f, id) === 'mineral';
  }

  war(army, mine) {
    const { sim, team } = this;
    const home = team.mother.pos;
    for (const s of this.wave) if (s.dead) this.wave.delete(s);

    // Defensa: enemigos visibles cerca de la base o de los recolectores.
    let threat = null, td = Infinity;
    for (const e of sim.ships) {
      if (e.faction !== this.enemy || !e.seen[this.f]) continue;
      const near = mine.some((s) => (s.mother || s.type === 'collector') && s.pos.distanceTo(e.pos) < (s.mother ? 620 : 260));
      const d = e.pos.distanceTo(home);
      if (near && d < td) { td = d; threat = e; }
    }
    const free = army.filter((s) => !this.wave.has(s));
    if (threat) {
      this.defending = true;
      for (const s of free) {
        const o = s.order;
        if (!s.target && !(o.type === 'attackmove' && o.dest.distanceTo(threat.pos) < 250)) {
          sim.setOrder(s, { type: 'attackmove', dest: threat.pos.clone() });
        }
      }
      // La oleada vuelve solo si la nodriza corre peligro serio.
      if (this.wave.size && team.mother.hp < team.mother.maxHp * 0.4 && sim.time - team.mother.hitT < 5) this.retreat();
      return;
    }
    if (this.defending) {
      this.defending = false;
      this.gather(free);
    }

    if (this.wave.size) {
      const pop = [...this.wave].reduce((n, s) => n + s.def.pop, 0);
      if (pop < this.wavePop * 0.3 && sim.teams[this.enemy].mother.hp > 2500) { this.retreat(); return; }
      const idle = [...this.wave].filter((s) => s.order.type === 'idle' && !s.target);
      if (idle.length) sim.orderMove(idle, sim.teams[this.enemy].mother.pos, { attack: true, formation: 'muro' });
      return;
    }
    const strength = free.reduce((n, s) => n + s.def.pop, 0);
    const capped = sim.pop(this.f) >= 56;
    if (strength >= this.waveSize || (capped && strength > 10)) {
      this.wave = new Set(free);
      this.wavePop = strength;
      this.waveSize = Math.min(42, this.waveSize + this.L.grow);
      sim.orderMove(free, sim.teams[this.enemy].mother.pos, { attack: true, formation: 'muro' });
    }
  }

  retreat() {
    this.gather([...this.wave]);
    this.wave.clear();
  }

  gather(list) {
    if (!list.length) return;
    const m = this.team.mother;
    this.sim.orderMove(list, m.pos.clone().addScaledVector(m.fwd, 260), { formation: 'muro' });
  }
}

