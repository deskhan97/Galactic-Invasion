// Interfaz: menú, barra superior, construcción, panel de selección, minimapa y panel de pruebas.
import { Vector3 } from 'three';
import { FACTIONS, SHIPS, MAP, BUILD_ORDER, BUILD_KEYS, POP_CAP } from './data.js';
import { LEVELS } from './ai.js';
import { audio, setMuted, startAudio, play } from './audio.js';

const $ = (id) => document.getElementById(id);

// Siluetas para los botones (vista cenital, proa a la derecha), en caja de 40x24.
const SIL = {
  human: {
    collector: 'M6 7h18v3h6v-3h4v10h-4v-3h-6v3H6zM10 3h10v3H10zM10 18h10v3H10z',
    fighter: 'M8 10h6l4-8h4l-1 8 13 2-13 2 1 8h-4l-4-8H8z',
    corvette: 'M5 10h6V5h12v5h7l6 2-6 2h-7v5H11v-5H5z',
    frigate: 'M3 7h6v2h22v2h6v2h-6v2H9v2H3zM12 5h14v3H12zM12 16h14v3H12z',
    destroyer: 'M2 6h6v2h20v-2h10v3H30v6h8v3H28v-2H8v2H2zM12 3h3v4h-3zM12 17h3v4h-3zM20 3h3v4h-3zM20 17h3v4h-3z',
    mothership: 'M2 8h5v1h7V2h4v7h16l4 3-4 3H18v7h-4v-7H7v1H2z',
  },
  alien: {
    collector: 'M30.5 12L29.5 15.1L23.8 17.5L20 18L18.1 19.3L15.2 17.7L12.8 18.8L10.1 16.9L7.5 16.7L4.8 12L7.5 7.3L10.1 7.1L12.8 5.2L15.2 6.3L18.1 4.7L20 6L23.8 6.5L29.5 8.9zM29.5 13.3L31.8 15.4L34.4 14.9L38.6 13L35.6 16.4L31.4 17.5L27.6 14.6zM27.6 9.4L31.4 6.5L35.6 7.6L38.6 11L34.4 9.1L31.8 8.6L29.5 10.7zM24 15.9L24.2 19L26.8 21.4L23 20.1L22.3 15.9zM22.3 8.1L23 3.9L26.8 2.6L24.2 5L24 8.1zM19.1 15.9L19.2 19L21.9 21.4L18.1 20.1L17.3 15.9zM17.3 8.1L18.1 3.9L21.9 2.6L19.2 5L19.1 8.1zM14.1 15.9L14.3 19L17 21.4L13.2 20.1L12.4 15.9zM12.4 8.1L13.2 3.9L17 2.6L14.3 5L14.1 8.1z',
    fighter: 'M31.8 12L29.5 13.7L21.9 14.6L12.4 14.2L3.9 12L12.4 9.8L21.9 9.4L29.5 10.3zM21.9 13.9L19.1 18.2L20.9 20.8L25.7 21.9L33.7 21.4L25.7 24L18.5 23.2L15.2 18.5L20 13.6zM20 10.4L15.2 5.5L18.5 0.8L25.7 0L33.7 2.6L25.7 2.1L20.9 3.2L19.1 5.8L21.9 10.1zM18.1 13.3L14.3 18.5L12.4 22.9L9.5 17.2L10.5 13.3zM10.5 10.7L9.5 6.8L12.4 1.1L14.3 5.5L18.1 10.7z',
    corvette: 'M31.4 12L29.5 13.9L25.7 14.3L23.4 13.4L20 14.9L12.4 14.5L1.9 12L12.4 9.5L20 9.1L23.4 10.6L25.7 9.7L29.5 10.1zM24.6 13.3L24.2 16.7L26.8 18L31.4 16.9L38.4 14.9L32.4 18.5L26.6 19.8L22.3 17.5L22.3 13.3zM22.3 10.7L22.3 6.5L26.6 4.2L32.4 5.5L38.4 9.1L31.4 7.1L26.8 6L24.2 7.3L24.6 10.7zM20 13.9L17.7 19.1L10.5 24L12 19.8L10.5 17.2L13.9 13.9zM13.9 10.1L10.5 6.8L12 4.2L10.5 0L17.7 4.8L20 10.1zM12.8 13.6L10.5 17.2L2.9 19.8L6.3 15.2L8.6 13zM8.6 11L6.3 8.8L2.9 4.2L10.5 6.8L12.8 10.4z',
    frigate: 'M34.2 12L32.9 13.7L27.6 15.2L22.9 14.6L14.3 14.1L4.8 13.2L3.9 12L4.8 10.8L14.3 9.9L22.9 9.4L27.6 8.8L32.9 10.3zM30.6 13.3L32.2 14.9L35.2 14.6L39.4 13.3L36.1 15.9L32.2 16.7L28.6 13.9zM28.6 10.1L32.2 7.3L36.1 8.1L39.4 10.7L35.2 9.4L32.2 9.1L30.6 10.7zM24.9 13.3L24.8 17.5L26.5 17.2L24.6 19.8L23 17.7L23.2 13.3zM23.2 10.7L23 6.3L24.6 4.2L26.5 6.8L24.8 6.5L24.9 10.7zM21.1 13.3L20.9 17.5L22.7 17.2L20.8 19.8L19.2 17.7L19.4 13.3zM19.4 10.7L19.2 6.3L20.8 4.2L22.7 6.8L20.9 6.5L21.1 10.7zM17.3 13.3L17.1 17.5L18.9 17.2L17 19.8L15.4 17.7L15.6 13.3zM15.6 10.7L15.4 6.3L17 4.2L18.9 6.8L17.1 6.5L17.3 10.7zM13.5 13.3L13.4 17.5L15.1 17.2L13.2 19.8L11.6 17.7L11.8 13.3zM11.8 10.7L11.6 6.3L13.2 4.2L15.1 6.8L13.4 6.5L13.5 10.7zM9.5 13L7.1 16.4L1.4 18.8L3.7 14.6L5.2 12.7zM5.2 11.3L3.7 9.4L1.4 5.2L7.1 7.6L9.5 11z',
    destroyer: 'M30.5 12L29.1 14.2L24.6 15.4L16.2 14.3L6.7 12.8L1.4 12L6.7 11.2L16.2 9.7L24.6 8.6L29.1 9.8zM28.7 13.3L30.5 15.1L34.4 15.1L39.4 13.6L34.4 16.9L29.5 17.5L25.7 13.6zM25.7 10.4L29.5 6.5L34.4 7.1L39.4 10.4L34.4 8.9L30.5 8.9L28.7 10.7zM23.8 13.9L21.9 18L13.5 22.9L15.8 18.5L14.7 16.7L17 13.8zM17 10.2L14.7 7.3L15.8 5.5L13.5 1.1L21.9 6L23.8 10.1zM15.1 13.3L12.4 16.4L6.7 18.5L9.4 14.9L10.9 12.8zM10.9 11.2L9.4 9.1L6.7 5.5L12.4 7.6L15.1 10.7zM10.5 12.7L6.7 14.6L1 14.9L6.3 13.3zM6.3 10.7L1 9.1L6.7 9.4L10.5 11.3z',
    mothership: 'M28.6 12L27.2 15.6L23.4 17.2L19.6 16.4L17.7 15.5L14.3 17.7L8.6 17.7L4.8 15.1L1.9 12L4.8 8.9L8.6 6.3L14.3 6.3L17.7 8.5L19.6 7.6L23.4 6.8L27.2 8.4zM26.5 14.6L26.8 17.5L29.9 18.5L34.8 15.9L39 13.6L36 18L29.9 21.4L24.9 19.8L23.4 15.2zM23.4 8.8L24.9 4.2L29.9 2.6L36 6L39 10.4L34.8 8.1L29.9 5.5L26.8 6.5L26.5 9.4zM23 15.9L21.9 20.6L15.4 24L17 20.1L18.1 15.2zM18.1 8.8L17 3.9L15.4 0L21.9 3.4L23 8.1zM12.8 21.1L10.5 21.9L8.2 21.1L10.5 20.1zM10.5 3.9L8.2 2.9L10.5 2.1L12.8 2.9z',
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
