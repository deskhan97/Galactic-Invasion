// Interfaz: menú, barra superior, construcción, panel de selección, minimapa y panel de pruebas.
import { Vector3 } from 'three';
import { FACTIONS, SHIPS, MAP, BUILD_ORDER, BUILD_KEYS, POP_CAP } from './data.js';
import { LEVELS } from './ai.js';
import { audio, setMuted, startAudio, play } from './audio.js';

const $ = (id) => document.getElementById(id);

// Siluetas para los botones (vista cenital, proa a la derecha), en caja de 40x24.
const SIL = {
  human: {
    collector: 'M3 9h4V4h13v4h3l5-2v12l-5-2h-3v4H7v-5H3zM22 1h8l7 6-2 2-6-5h-7zM22 23h8l7-6-2-2-6 5h-7z',
    fighter: 'M5 7h9l3-5h-3V1h14v1h-5l-2 6 7 2 10 2-10 2-7 2 2 6h5v1H14v-1h3l-3-5H5v-3h2v-4H5z',
    corvette: 'M3 2h15l5 2-5 3h-4v2h13l2-4h5l4 4v6l-4 4h-5l-2-4H14v2h4l5 3-5 2H3v-5h5V7H3z',
    frigate: 'M2 8h4V4h16v2h16v2H22v2h5l5 2-5 2h-5v2h16v2H22v2H6v-4H2z',
    destroyer: 'M1 8h3V1h4l4 4h15l12 4v1H25v4h14v1l-12 4H12l-4 4H4v-7H1z',
    mothership: 'M2 8h2l1-3h3v3h5V1h5v8h5l1-2h9l6 4v2l-6 4h-9l-1-2h-5v8h-5v-7H8v3H5l-1-3H2z',
  },
  alien: {
    collector: 'M5 12C7 4 20 2 25 8l10-3-7 7 7 7-10-3C20 22 7 20 5 12z',
    fighter: 'M9 12c2-4 8-4 11-3L36 5 25 12l11 7-16-4c-3 1-9 1-11-3z',
    corvette: 'M5 12C8 5 18 5 23 8l14-3-11 5 12 2-12 2 11 5-14-3C18 19 8 19 5 12z',
    frigate: 'M3 5l7 3C16 4 26 6 30 9l9-2-7 5 7 5-9-2c-4 3-14 5-20 1l-7 3 4-7z',
    destroyer: 'M1 4l8 3C15 2 25 4 29 7l10-4-8 6 9 3-9 3 8 6-10-4c-4 3-14 5-20 0l-8 3 4-8z',
    mothership: 'M1 3l8 4C14 1 25 2 29 7l10-5-8 7 9 3-9 3 8 7-10-5c-4 5-15 6-20 0l-8 4 5-9z',
  },
};
const sil = (f, t) => `<svg viewBox="0 0 40 24" aria-hidden="true"><path d="${SIL[f][t]}"/></svg>`;

const KEYS = [
  ['Clic / arrastrar', 'Seleccionar una nave o un grupo. Doble clic: todas las de ese tipo'],
  ['Clic derecho', 'Orden: mover, atacar, extraer o escoltar según el objetivo'],
  ['Arrastrar derecho', 'Girar la cámara. Rueda: zoom. Botón central o WASD: desplazar'],
  ['M', 'Mover en 3D: con Mayús pulsada, el ratón cambia la altura'],
  ['Q', 'Avanzar atacando'],
  ['G / H / T', 'Escoltar / detener / cambiar formación'],
  ['Z X C V B', 'Construir naves'],
  ['R', 'Punto de reunión de las naves nuevas'],
  ['E / N', 'Seleccionar toda la flota de combate / la nodriza'],
  ['F', 'Centrar y seguir la selección'],
  ['Espacio', 'Vista táctica de todo el sector'],
  ['Mayús + 1-9', 'Asignar grupo. 1-9: seleccionarlo'],
  ['P / Esc', 'Pausa / menú y pruebas'],
  ['Pantalla táctil', 'Tocar: seleccionar u ordenar. Un dedo: girar. Dos dedos: zoom y desplazar'],
];

const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const REASON = { mineral: 'Falta mineral', cola: 'La cola de construcción está llena', flota: 'Has alcanzado el límite de flota' };

export class UI {
  constructor(api) {
    this.api = api;
    this.g = api.game;
    this.faction = 'human';
    this.level = 'normal';
    this.t = 0;
    this.dirty = true;
    this.sig = '';
    const dl = `<dl>${KEYS.map(([k, d]) => `<dt>${k}</dt><dd>${d}</dd>`).join('')}</dl>`;
    $('keys').innerHTML = $('keys2').innerHTML = dl;

    $('factions').innerHTML = Object.values(FACTIONS).map((f) => `<button role="radio" data-f="${f.id}" style="--c:${f.css}">${sil(f.id, 'mothership')}<b>${f.name}</b><span>${f.desc}</span></button>`).join('');
    $('factions').onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) { this.faction = b.dataset.f; this.menu(); this.api.startGame(this.faction, this.level, true); } };
    $('levels').innerHTML = Object.entries(LEVELS).map(([k, l]) => `<button role="radio" data-l="${k}">${l.name}</button>`).join('');
    $('levels').onclick = (e) => { const b = e.target.closest('[data-l]'); if (b) { this.level = b.dataset.l; this.menu(); } };
    $('start').onclick = () => {
      startAudio();
      $('menu').hidden = true;
      $('hud').hidden = false;
      this.api.startGame(this.faction, this.level);
      this.log('Destruye la nave nodriza enemiga');
    };
    this.menu();

    $('bTac').onclick = () => api.toggleTactical();
    $('bPause').onclick = () => this.togglePause();
    $('bMenu').onclick = () => this.togglePanel();
    $('bClose').onclick = () => this.togglePanel();
    $('bQuit').onclick = $('again').onclick = () => this.home();

    $('speeds').innerHTML = [0.5, 1, 2, 4].map((s) => `<button data-s="${s}">x${s}</button>`).join('');
    $('speeds').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) { this.g.speed = +b.dataset.s; this.panel(); } };
    $('tMute').onclick = () => { setMuted(!audio.muted); this.panel(); };
    $('tBloom').onclick = () => { this.g.bloom = !this.g.bloom; this.panel(); };
    $('tFog').onclick = () => { this.g.fog = !this.g.fog; this.panel(); };
    $('tAI').onclick = () => { for (const a of this.g.sim.ais) a.enabled = !a.enabled; this.panel(); };
    $('tRes').onclick = () => { this.g.sim.teams[this.g.player].res += 1000; };
    $('spawnF').innerHTML = Object.values(FACTIONS).map((f) => `<option value="${f.id}">${f.short}</option>`).join('');
    $('spawnT').innerHTML = BUILD_ORDER.map((t) => `<option value="${t}">${SHIPS.human[t].name} / ${SHIPS.alien[t].name}</option>`).join('');
    $('tSpawn').onclick = () => {
      const f = $('spawnF').value, t = $('spawnT').value, a = Math.random() * 6.28;
      const pos = api.cam.tFocus.clone().add(new Vector3(Math.cos(a) * 120, 0, Math.sin(a) * 120));
      this.g.sim.spawn(f, t, pos, new Vector3(-Math.cos(a), 0, -Math.sin(a)));
      this.log(`${SHIPS[f][t].name} creado junto al centro de la cámara`);
    };

    $('buildList').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) this.build(b.dataset.t); };
    $('queue').onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) { this.g.sim.cancel(this.g.player, +b.dataset.i); this.dirty = true; } };
    $('cmds').onclick = (e) => {
      const c = e.target.closest('[data-c]')?.dataset.c;
      if (!c) return;
      if (c === 'army') api.selectArmy();
      else if (c === 'focus') api.focusSelection();
      else if (c === 'none') api.select([]);
      else api.command(c);
    };
    $('selInfo').onclick = (e) => {
      const b = e.target.closest('[data-k]');
      if (b) api.select(api.selection().filter((s) => s.type === b.dataset.k));
    };
    // Los botones no retienen el foco: si no, Espacio los volvería a pulsar.
    $('hud').addEventListener('click', (e) => e.target.closest('button')?.blur());

    const mini = $('mini');
    const go = (e) => {
      const r = mini.getBoundingClientRect(), S = MAP.half * 2.1;
      api.focusOn(new Vector3(((e.clientX - r.left) / r.width - 0.5) * S, 0, ((e.clientY - r.top) / r.height - 0.5) * S));
      api.cam.follow = false;
    };
    mini.onpointerdown = (e) => { mini.setPointerCapture(e.pointerId); go(e); };
    mini.onpointermove = (e) => { if (e.buttons) go(e); };
  }

  menu() {
    for (const b of $('factions').children) b.setAttribute('aria-checked', b.dataset.f === this.faction);
    for (const b of $('levels').children) { b.setAttribute('aria-checked', b.dataset.l === this.level); b.classList.toggle('on', b.dataset.l === this.level); }
    document.documentElement.style.setProperty('--team', FACTIONS[this.faction].css);
  }

  home() {
    $('panel').hidden = $('end').hidden = $('hud').hidden = true;
    $('menu').hidden = false;
    this.api.startGame(this.faction, this.level, true);
  }

  reset() {
    const f = this.g.player;
    this.sig = this.qsig = '';
    this.dirty = true;
    this.lastMined = 0;
    this.rate = 0;
    this.lastAlert = -99;
    $('log').innerHTML = '';
    $('bPause').classList.remove('on');
    this.hint('');
    $('buildList').innerHTML = BUILD_ORDER.map((t, i) => {
      const d = SHIPS[f][t];
      return `<button data-t="${t}" title="${d.desc} ${d.time} s, ocupa ${d.pop}">${sil(f, t)}<span class="name"><b>${d.name}</b><small>${d.time} s · flota ${d.pop}</small></span><span class="cost">${d.cost}<kbd>${BUILD_KEYS[i].toUpperCase()}</kbd></span></button>`;
    }).join('');
  }

  build(type) {
    const why = this.g.sim.build(this.g.player, type);
    if (why) { if (REASON[why]) this.log(REASON[why], true); play('error'); } else play('select');
    this.dirty = true;
  }

  log(text, bad = false, pos = null) {
    const p = document.createElement('p');
    p.textContent = text;
    if (bad) p.className = 'bad';
    if (pos) { const at = pos.clone(); p.onclick = () => this.api.focusOn(at, 400); }
    p.onanimationend = () => p.remove();
    const L = $('log');
    L.append(p);
    while (L.children.length > 5) L.firstChild.remove();
  }

  alert(s) {
    if (this.g.sim.time - this.lastAlert < 8) return;
    this.lastAlert = this.g.sim.time;
    this.ping = { pos: s.pos.clone(), t: 4 };
    this.log(s.mother ? 'Atacan nuestra nave nodriza' : 'Atacan a nuestros recolectores', true, s.pos);
    play('alert');
  }

  hint(t) { $('hint').textContent = t; }

  togglePause() {
    this.g.paused = !this.g.paused;
    $('bPause').classList.toggle('on', this.g.paused);
    this.hint(this.g.paused ? 'En pausa. Puedes dar órdenes' : '');
  }

  panelOpen() { return !$('panel').hidden; }
  togglePanel() {
    if (this.g.ended) return;
    const open = $('panel').hidden;
    $('panel').hidden = !open;
    if (open) { this.wasPaused = this.g.paused; this.g.paused = true; this.panel(); } else this.g.paused = this.wasPaused;
  }

  panel() {
    const tog = (id, on) => { $(id).textContent = on ? 'Sí' : 'No'; $(id).classList.toggle('on', on); };
    tog('tMute', !audio.muted);
    tog('tBloom', this.g.bloom);
    tog('tFog', this.g.fog);
    tog('tAI', !!this.g.sim.ais[0]?.enabled);
    for (const b of $('speeds').children) b.classList.toggle('on', +b.dataset.s === this.g.speed);
  }

  end(winner) {
    const { player, sim } = this.g;
    const win = winner === player, me = sim.teams[player], en = sim.teams[player === 'human' ? 'alien' : 'human'];
    $('panel').hidden = true;
    $('endTitle').textContent = win ? 'Victoria' : 'Derrota';
    $('endText').textContent = win ? 'La nave nodriza enemiga ha sido destruida.' : 'Hemos perdido nuestra nave nodriza.';
    $('endStats').innerHTML = `<tr><th>${fmt(sim.time)}</th><th>Tú</th><th>Rival</th></tr>` +
      [['Naves construidas', 'built'], ['Naves destruidas', 'kills'], ['Naves perdidas', 'lost'], ['Mineral extraído', 'mined']].map(([l, k]) => `<tr><td>${l}</td><td>${Math.round(me[k])}</td><td>${Math.round(en[k])}</td></tr>`).join('');
    $('end').hidden = false;
  }

  update(dt) {
    if (!this.g.running) return;
    if (this.ping) { this.ping.t -= dt; if (this.ping.t <= 0) this.ping = null; }
    this.t -= dt;
    if (this.t > 0 && !this.dirty) return;
    this.t = 0.12;
    this.dirty = false;
    const { sim, player } = this.g, team = sim.teams[player];
    const pop = sim.pop(player);
    $('res').textContent = Math.floor(team.res);
    $('pop').textContent = `${pop}/${POP_CAP}`;
    $('clock').textContent = fmt(sim.time);
    if (!this.hist || this.hist.sim !== sim) this.hist = { sim, list: [] };
    const L = this.hist.list;
    if (!L.length || sim.time - L[L.length - 1][0] > 1) L.push([sim.time, team.mined]);
    while (L.length > 1 && sim.time - L[0][0] > 40) L.shift();
    const span = sim.time - L[0][0];
    $('rate').textContent = span > 5 && team.mined > L[0][1] ? `+${Math.round(((team.mined - L[0][1]) / span) * 60)}/min` : '';
    $('bTac').classList.toggle('on', this.g.tactical);

    for (const b of $('buildList').children) {
      const d = SHIPS[player][b.dataset.t];
      b.classList.toggle('no', team.res < d.cost || pop + d.pop > POP_CAP);
    }
    const qs = team.queue.join();
    if (qs !== this.qsig) {
      this.qsig = qs;
      $('queue').innerHTML = team.queue.map((t, i) => `<button data-i="${i}" title="Cancelar ${SHIPS[player][t].name}"><i></i>${sil(player, t)}</button>`).join('');
    }
    const bar = $('queue').firstChild?.firstChild;
    if (bar) bar.style.height = `${team.progress * 100}%`;

    this.selection();
    this.minimap();
  }

  selection() {
    const s = this.api.selection(), g = this.g, f = g.player;
    const counts = {};
    for (const x of s) counts[x.type] = (counts[x.type] || 0) + 1;
    const armed = s.some((x) => x.def.weapons.length), col = !!counts.collector, mother = !!counts.mothership;
    const sig = JSON.stringify([counts, g.mode, g.formation, f]);
    if (sig !== this.sig) {
      this.sig = sig;
      let h = '';
      if (s.length === 1) h = `<h2>${s[0].def.name}</h2><p id="st"></p><div class="bar"><i id="hpb"></i></div>`;
      else if (s.length) h = `<h2>${s.length} naves</h2><p id="st"></p><div class="types">${Object.entries(counts).map(([t, n]) => `<button data-k="${t}" title="${SHIPS[f][t].name}">${sil(f, t)}${n}</button>`).join('')}</div>`;
      $('selInfo').innerHTML = h;
      const c = [];
      const add = (id, l, k) => c.push(`<button data-c="${id}" class="${g.mode === id ? 'on' : ''}">${l}<kbd>${k}</kbd></button>`);
      if (s.length) {
        add('move', 'Mover', 'M');
        if (armed) { add('attack', 'Atacar', 'Q'); if (!mother || s.length > 1) add('guard', 'Escoltar', 'G'); }
        if (col) { add('mine', 'Extraer', ''); add('dock', 'Descargar', ''); }
        add('stop', 'Detener', 'H');
        if (s.length > 1) add('formation', `Formación: ${g.formation}`, 'T');
        if (mother) add('rally', 'Punto de reunión', 'R');
        add('focus', 'Centrar', 'F');
        add('none', 'Soltar', '');
      } else add('army', 'Seleccionar flota', 'E');
      $('cmds').innerHTML = c.join('');
    }
    const st = $('st');
    if (st && s.length) {
      const hp = s.reduce((n, x) => n + x.hp, 0), mx = s.reduce((n, x) => n + x.maxHp, 0);
      const DO = { idle: 'En espera', move: 'En ruta', attackmove: 'Avanzando en combate', attack: 'Atacando', guard: 'Escoltando', mine: 'Extrayendo' };
      const x = s[0];
      const act = x.target ? 'En combate' : x.order.returning ? 'Volviendo a descargar' : DO[x.order.type];
      st.textContent = s.length === 1
        ? `${act} · casco ${Math.ceil(x.hp)}/${x.maxHp}${x.type === 'collector' ? ` · carga ${Math.floor(x.cargo)}/${x.def.cargo}` : ''}`
        : `Casco medio ${Math.round((hp / mx) * 100)} %`;
      if ($('hpb')) $('hpb').style.width = `${(hp / mx) * 100}%`;
    }
  }

  minimap() {
    const c = $('mini'), x = c.getContext('2d'), N = 180, S = MAP.half * 2.1;
    const dpr = 2;
    if (c.width !== N * dpr) c.width = c.height = N * dpr;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, N, N);
    const P = (p) => [(p.x / S + 0.5) * N, (p.z / S + 0.5) * N];
    x.strokeStyle = 'rgba(236,230,220,.2)';
    x.beginPath(); x.arc(N / 2, N / 2, (MAP.half / S) * N, 0, 7); x.stroke();
    x.fillStyle = 'rgba(255,178,92,.75)';
    for (const a of this.g.sim.asteroids) if (a.res > 0) { const [px, py] = P(a.pos); x.fillRect(px - 1, py - 1, 2, 2); }
    for (const s of this.g.sim.ships) {
      if (!this.api.visible(s)) continue;
      const [px, py] = P(s.pos), r = s.mother ? 4.5 : s.def.pop >= 4 ? 2.4 : 1.5;
      x.fillStyle = this.g.selected.has(s) ? '#fff' : FACTIONS[s.faction].css;
      x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
    }
    const [fx, fy] = P(this.api.cam.focus), a = this.api.cam.yaw, R = Math.min(50, Math.max(10, (this.api.cam.dist / S) * N));
    x.strokeStyle = '#ece6dc';
    x.beginPath(); x.moveTo(fx + Math.sin(a) * R, fy + Math.cos(a) * R);
    x.lineTo(fx - Math.sin(a - 0.5) * R * 0.6, fy - Math.cos(a - 0.5) * R * 0.6);
    x.lineTo(fx - Math.sin(a + 0.5) * R * 0.6, fy - Math.cos(a + 0.5) * R * 0.6);
    x.closePath(); x.stroke();
    if (this.ping) { const [px, py] = P(this.ping.pos); x.strokeStyle = '#ff6a4d'; x.lineWidth = 2; x.beginPath(); x.arc(px, py, 4 + (this.ping.t % 1) * 14, 0, 7); x.stroke(); x.lineWidth = 1; }
  }
}
