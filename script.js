// script.js - Score Karaté (kumite, règles WKF)
// Aucune dépendance externe. Tout fonctionne hors ligne, y compris en file://
//
// La même page sert à deux écrans :
//  - index.html            : table de marque (commandes)
//  - index.html#affichage  : écran public, qui ne fait que recopier l'état reçu
'use strict';

const IS_DISPLAY = location.hash === '#affichage';
const STORAGE_KEY = 'scoreKarate.v1';
const POINTS = { y: 1, w: 2, i: 3 };
const PENALTIES = ['', 'C1', 'C2', 'C3', 'HC', 'H'];
const SIDES = ['aka', 'ao'];
const LEAD = 8; // écart de points qui met fin au combat

const $ = id => document.getElementById(id);
const other = side => (side === 'aka' ? 'ao' : 'aka');

// =========================
// État
// =========================
function newFighter(name = '', club = '') {
  return { name, club, y: 0, w: 0, i: 0, pen: 0 };
}

function newMatch(base = {}) {
  const duration = base.duration || 180;
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    number: base.number || '1',
    category: base.category || '',
    round: base.round || '',
    duration,
    remaining: duration * 1000, // millisecondes
    started: false,
    running: false,
    atoshiDone: false,
    aka: newFighter(),
    ao: newFighter(),
    senshu: null,        // 'aka' | 'ao' | null
    senshuDecided: false, // déjà attribué une fois : plus de rappel
    fx: null,            // dernière technique marquée, à animer : { at, side, type }
    result: null         // { winner: 'aka' | 'ao' | 'draw', reason }
  };
}

const state = {
  settings: { event: 'Compétition de karaté', tatami: '1', atoshi: 15, sound: true, anim: true, swap: false },
  match: newMatch(),
  undo: [],
  history: []
};

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || !saved.match) return;
    Object.assign(state.settings, saved.settings);
    state.match = saved.match;
    state.undo = saved.undo || [];
    state.history = saved.history || [];
  } catch (e) {
    console.warn('Sauvegarde illisible', e);
  }
}

let saveFailed = false;
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    saveFailed = false;
  } catch (e) {
    if (!saveFailed) toast('Sauvegarde impossible : exportez vos résultats régulièrement.');
    saveFailed = true;
  }
}

// Affiche, sauvegarde et transmet à l'écran public
function publish() {
  render();
  save();
  sendToDisplay();
}

const score = f => f.y * POINTS.y + f.w * POINTS.w + f.i * POINTS.i;

function hasActivity(m) {
  return m.started || SIDES.some(s => score(m[s]) > 0 || m[s].pen > 0);
}

// Issue du combat selon le règlement. null : combat non terminé.
// winner null : la décision revient aux arbitres.
function outcome(m) {
  const { aka, ao } = m;
  if (aka.pen === 5 || ao.pen === 5) {
    if (aka.pen === ao.pen) return { winner: null, reason: 'Hansoku' };
    return { winner: aka.pen === 5 ? 'ao' : 'aka', reason: 'Hansoku' };
  }
  const diff = score(aka) - score(ao);
  const leader = d => (d > 0 ? 'aka' : 'ao');
  if (Math.abs(diff) >= LEAD) return { winner: leader(diff), reason: 'Écart de 8 points' };
  if (m.remaining > 0) return null;
  if (diff) return { winner: leader(diff), reason: 'Points' };
  if (m.senshu) return { winner: m.senshu, reason: 'Senshu' };
  if (aka.i !== ao.i) return { winner: leader(aka.i - ao.i), reason: "Nombre d'ippon" };
  if (aka.w !== ao.w) return { winner: leader(aka.w - ao.w), reason: 'Nombre de waza-ari' };
  return { winner: null, reason: 'Hantei' };
}

// =========================
// Actions sur le combat (annulables)
// =========================
function act(change) {
  const m = state.match;
  const { aka, ao, senshu, senshuDecided, result } = m;
  const before = JSON.stringify({ aka, ao, senshu, senshuDecided, result });
  change(m);
  state.undo.push(before);
  if (state.undo.length > 50) state.undo.shift();
  if (outcome(m)) pauseClock();
  syncHistory();
  publish();
}

function undo() {
  const m = state.match;
  if (!state.undo.length) return;
  const before = JSON.parse(state.undo.pop());
  // Les noms ne font pas partie de l'annulation
  SIDES.forEach(s => {
    before[s].name = m[s].name;
    before[s].club = m[s].club;
  });
  Object.assign(m, before, { fx: null });
  syncHistory();
  publish();
}

function locked() {
  if (!state.match.result) return false;
  toast('Résultat déjà validé. Utilisez « Annuler » pour le rouvrir.');
  return true;
}

// Points acceptés chrono arrêté : l'arbitre les annonce après YAME
function addPoint(side, type) {
  if (locked()) return;
  if (!state.match.started) return toast("Le combat n'a pas commencé.");
  act(m => {
    m[side][type]++;
    m.fx = { at: Date.now(), side, type };
  });
}

function removePoint(side, type) {
  if (locked() || state.match[side][type] === 0) return;
  act(m => {
    m[side][type]--;
    m.fx = null;
  });
}

function setPenalty(side, level) {
  if (locked()) return;
  act(m => { m[side].pen = m[side].pen === level ? level - 1 : level; });
}

function nextPenalty(side) {
  if (state.match[side].pen < 5) setPenalty(side, state.match[side].pen + 1);
}

function toggleSenshu(side) {
  if (locked()) return;
  if (!state.match.started) return toast("Le combat n'a pas commencé.");
  act(m => {
    m.senshu = m.senshu === side ? null : side;
    m.senshuDecided = true;
  });
}

// =========================
// Chronomètre
// Calculé sur l'horloge réelle : un setInterval seul prend du retard.
// =========================
let timer = null;
let anchor = null; // { at, remaining } au dernier départ

const shownSeconds = m => Math.ceil(m.remaining / 1000);

function startClock() {
  const m = state.match;
  if (m.running || locked()) return;
  if (m.remaining <= 0) return toast('Le temps est écoulé.');
  if (outcome(m)) return toast('Combat terminé : validez le résultat ou corrigez.');
  m.running = true;
  m.started = true;
  anchor = { at: performance.now(), remaining: m.remaining };
  timer = setInterval(tick, 50);
  keepAwake();
  publish();
}

function tick() {
  const m = state.match;
  const before = m.remaining;
  const shown = shownSeconds(m);
  m.remaining = Math.max(0, anchor.remaining - (performance.now() - anchor.at));

  if (m.remaining === 0) {
    stopTimer();
    playBuzzer();
    return publish();
  }
  const limit = state.settings.atoshi * 1000;
  if (!m.atoshiDone && before > limit && m.remaining <= limit) {
    m.atoshiDone = true;
    playBell();
  }
  if (shownSeconds(m) !== shown) publish();
}

function stopTimer() {
  clearInterval(timer);
  timer = null;
  state.match.running = false;
}

function pauseClock() {
  if (!state.match.running) return;
  tick(); // prend en compte les dernières millisecondes
  if (state.match.running) stopTimer();
}

function toggleClock() {
  if (state.match.running) {
    pauseClock();
    publish();
  } else {
    startClock();
  }
}

function adjustClock(seconds) {
  const m = state.match;
  if (m.running || locked()) return;
  // On corrige la valeur affichée, pour que le clic ait toujours un effet visible
  const target = shownSeconds(m) + seconds;
  m.remaining = Math.min(m.duration, Math.max(0, target)) * 1000;
  publish();
}

// "2:30" ou "150" -> secondes, null si invalide
function parseDuration(text) {
  const match = /^\s*(?:(\d{1,2}):([0-5]\d)|(\d{1,4}))\s*$/.exec(text);
  if (!match) return null;
  const seconds = match[3] ? Number(match[3]) : Number(match[1]) * 60 + Number(match[2]);
  return seconds >= 1 && seconds <= 5999 ? seconds : null;
}

function formatTime(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function setDuration(seconds) {
  const m = state.match;
  if (m.started) return;
  if (seconds === null) {
    toast('Durée invalide. Exemples : 2:30 ou 150.');
  } else {
    m.duration = seconds;
    m.remaining = seconds * 1000;
  }
  $('f-duration').value = formatTime(m.duration);
  publish();
}

let wakeLock = null;
async function keepAwake() {
  try {
    if (!wakeLock || wakeLock.released) wakeLock = await navigator.wakeLock.request('screen');
  } catch (e) { /* non disponible : sans conséquence */ }
}

// =========================
// Sons
// =========================
let bellTimers = [];

function play(audio) {
  if (!state.settings.sound) return;
  audio.currentTime = 0;
  audio.play().catch(() => toast('Le navigateur a bloqué le son.'));
}

function stopBell() {
  bellTimers.forEach(clearTimeout);
  bellTimers = [];
  $('bell-audio').pause();
}

// Un coup bref, puis le son complet
function playBell() {
  stopBell();
  play($('bell-audio'));
  bellTimers = [
    setTimeout(() => $('bell-audio').pause(), 500),
    setTimeout(() => play($('bell-audio')), 600)
  ];
}

function playBuzzer() {
  stopBell(); // la cloche ne doit pas couvrir la fin du temps
  play($('buzzer-audio'));
}

// =========================
// Résultats
// =========================
function syncHistory() {
  const m = state.match;
  const index = state.history.findIndex(h => h.id === m.id);
  if (!m.result) {
    if (index >= 0) state.history.splice(index, 1);
    return;
  }
  const side = f => ({ name: f.name, club: f.club, score: score(f), y: f.y, w: f.w, i: f.i, pen: f.pen });
  const entry = {
    id: m.id, tatami: state.settings.tatami,
    number: m.number, category: m.category, round: m.round,
    aka: side(m.aka), ao: side(m.ao), senshu: m.senshu,
    winner: m.result.winner, reason: m.result.reason,
    left: shownSeconds(m),
    at: index >= 0 ? state.history[index].at : new Date().toISOString()
  };
  if (index >= 0) state.history[index] = entry;
  else state.history.push(entry);
}

function winnerLabel(h) {
  if (h.winner === 'draw') return 'Hikiwake';
  return `${h.winner.toUpperCase()} ${h[h.winner].name}`.trim();
}

function renderHistory() {
  $('history-body').replaceChildren(...[...state.history].reverse().map(h => {
    const row = document.createElement('tr');
    const time = new Date(h.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    [h.number, h.category, h.round, h.aka.name, `${h.aka.score} - ${h.ao.score}`, h.ao.name,
      winnerLabel(h), h.reason, time].forEach(text => {
      row.insertCell().textContent = text;
    });
    return row;
  }));
  $('history-empty').hidden = state.history.length > 0;
  $('btn-csv').disabled = $('btn-clear').disabled = state.history.length === 0;
}

function toCsv(history) {
  const cell = value => {
    let text = String(value ?? '');
    if (/^[=+\-@]/.test(text)) text = `'${text}`; // évite l'exécution de formules dans Excel
    return `"${text.replace(/"/g, '""')}"`;
  };
  const sideColumns = s => ['nom', 'club', 'score', 'yuko', 'waza-ari', 'ippon', 'pénalité'].map(c => `${s} ${c}`);
  const sideCells = f => [f.name, f.club, f.score, f.y, f.w, f.i, PENALTIES[f.pen]];
  const rows = [
    ['Tatami', 'Combat', 'Catégorie', 'Tour', ...sideColumns('AKA'), ...sideColumns('AO'),
      'Senshu', 'Vainqueur', 'Motif', 'Temps restant', 'Date et heure'],
    ...history.map(h => [h.tatami, h.number, h.category, h.round, ...sideCells(h.aka), ...sideCells(h.ao),
      (h.senshu || '').toUpperCase(), winnerLabel(h), h.reason, formatTime(h.left),
      new Date(h.at).toLocaleString('fr-FR')])
  ];
  return '\uFEFF' + rows.map(r => r.map(cell).join(';')).join('\r\n');
}

function exportCsv() {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([toCsv(state.history)], { type: 'text/csv;charset=utf-8' }));
  link.download = `resultats-tatami-${state.settings.tatami.replace(/[^\w-]/g, '_')}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function openResult() {
  const m = state.match;
  if (m.running || locked()) return;
  const proposal = outcome(m);
  const form = $('dlg-result').querySelector('form');
  form.reset();
  SIDES.forEach(s => { $(`res-${s}`).textContent = `${m[s].name} (${score(m[s])})`; });
  if (!proposal) $('result-hint').textContent = "Le temps n'est pas écoulé. Choisissez le vainqueur (Kiken, Shikkaku...).";
  else if (!proposal.winner) $('result-hint').textContent = 'Égalité : indiquez la décision des arbitres.';
  else $('result-hint').textContent = 'Résultat calculé selon le règlement. Vérifiez avec l\'arbitre.';
  form.elements.winner.value = proposal && proposal.winner ? proposal.winner : '';
  $('res-reason').value = proposal ? proposal.reason : 'Kiken';
  $('dlg-result').showModal();
}

function startMatch(match) {
  state.match = match;
  state.undo = [];
  fillFields();
  publish();
}

function restartMatch() {
  if (state.match.running) return;
  const reset = () => {
    const old = state.match;
    const m = newMatch(old);
    m.id = old.id;
    SIDES.forEach(s => { m[s] = newFighter(old[s].name, old[s].club); });
    state.match = m;
    syncHistory(); // retire l'ancien résultat éventuel
    startMatch(m);
  };
  if (!hasActivity(state.match) && !state.match.result) return reset();
  ask('Recommencer ce combat ?', 'Scores, pénalités, chrono et résultat de ce combat seront remis à zéro. Les noms sont conservés.', reset);
}

function nextMatch() {
  const old = state.match;
  if (old.running) return;
  const next = () => {
    const number = /^\d+$/.test(old.number) ? String(Number(old.number) + 1) : old.number;
    startMatch(newMatch({ ...old, number }));
  };
  if (old.result || !hasActivity(old)) return next();
  ask('Passer sans valider ?', "Le résultat de ce combat n'est pas validé : il ne sera pas enregistré.", next);
}

// =========================
// Fenêtres de dialogue et messages
// =========================
let onConfirm = null;
function ask(title, text, action) {
  $('confirm-title').textContent = title;
  $('confirm-text').textContent = text;
  onConfirm = action;
  $('dlg-confirm').returnValue = '';
  $('dlg-confirm').showModal();
}

let toastTimer = null;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500);
}

function toggleFullscreen() {
  const change = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
  change.catch(() => toast('Plein écran indisponible : essayez la touche F11.'));
}

// =========================
// Écran public
// En file://, les fenêtres ne peuvent pas se lire entre elles : on passe par
// postMessage. L'écran public se signale régulièrement, ce qui rétablit le
// lien si la table de marque est rechargée.
// =========================
let displayWindow = null;

function sendToDisplay() {
  if (IS_DISPLAY || !displayWindow || displayWindow.closed) return;
  displayWindow.postMessage({ type: 'scoreKarate', settings: state.settings, match: state.match }, '*');
}

function openDisplay() {
  const url = `${location.href.split('#')[0]}#affichage`;
  displayWindow = window.open(url, 'scoreKarateAffichage', 'popup,width=1280,height=720');
  if (!displayWindow) return toast('Fenêtre bloquée : autorisez les fenêtres pop-up.');
  toast("Glissez la fenêtre sur le 2e écran, puis double-cliquez dedans pour le plein écran.");
}

function setupDisplay() {
  document.body.classList.add('display');
  document.title = 'Score Karaté - Écran public';
  const show = data => {
    state.settings = data.settings;
    state.match = data.match;
    render();
  };
  window.addEventListener('message', e => {
    if (e.source === window.opener && e.data && e.data.type === 'scoreKarate') show(e.data);
  });
  window.addEventListener('storage', e => {
    if (e.key === STORAGE_KEY && e.newValue) show(JSON.parse(e.newValue));
  });
  const hello = () => { if (window.opener) window.opener.postMessage('scoreKarate:pret', '*'); };
  hello();
  setInterval(hello, 2000);
  document.addEventListener('dblclick', toggleFullscreen);
  keepAwake();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });
}

// =========================
// Animations
// =========================
let lastFx = null;

function renderFx() {
  const { fx } = state.match;
  const at = fx ? fx.at : null;
  if (at === lastFx) return;
  lastFx = at;
  // Pas d'animation d'un ancien point à l'ouverture de la page
  if (!fx || !state.settings.anim || Date.now() - at > 3000) return TechniqueAnimation.stop($('fx'));
  const swapped = IS_DISPLAY && state.settings.swap;
  TechniqueAnimation.play($('fx'), { side: fx.side, type: fx.type, onRight: (fx.side === 'ao') !== swapped });
  $(fx.side).querySelector('.score').animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.25)', color: '#ffd23f' }, { transform: 'scale(1)' }],
    { duration: 600, easing: 'ease-out' }
  );
}

// =========================
// Affichage
// =========================
function statusText(m) {
  if (m.result) {
    if (m.result.winner === 'draw') return 'HIKIWAKE';
    return `${m.result.winner.toUpperCase()} NO KACHI — ${m.result.reason}`;
  }
  const end = outcome(m);
  if (end) {
    if (IS_DISPLAY) return m.remaining > 0 ? 'YAME' : 'FIN DU TEMPS';
    return end.winner
      ? `${end.reason} : ${end.winner.toUpperCase()} — à valider`
      : `${end.reason} : décision des arbitres`;
  }
  if (!m.started) return IS_DISPLAY ? '' : 'Prêt';
  if (m.remaining <= state.settings.atoshi * 1000) return 'ATOSHI BARAKU';
  return m.running ? '' : 'YAME';
}

function renderFighter(side) {
  const m = state.match;
  const f = m[side];
  const el = $(side);
  const q = selector => el.querySelector(selector);
  q('.score').textContent = score(f);
  q('.name-text').textContent = f.name;
  q('.club-text').textContent = f.club;
  el.classList.toggle('winner', !!m.result && m.result.winner === side);
  el.classList.toggle('loser', !!m.result && m.result.winner === other(side));

  const senshu = q('.senshu');
  senshu.classList.toggle('on', m.senshu === side);
  senshu.setAttribute('aria-pressed', m.senshu === side);
  // Rappel : ce compétiteur est le seul à avoir marqué
  senshu.classList.toggle('hint', !m.senshuDecided && !m.result && score(f) > 0 && score(m[other(side)]) === 0);

  el.querySelectorAll('.btn-less').forEach(b => {
    const count = f[b.dataset.type];
    b.textContent = `− (${count})`;
    b.disabled = count === 0;
  });
  el.querySelectorAll('.penalties button').forEach(b => {
    const level = Number(b.dataset.level);
    b.classList.toggle('on', level <= f.pen);
    b.setAttribute('aria-pressed', level <= f.pen);
  });
}

function render() {
  const m = state.match;
  const s = state.settings;
  $('event-name').textContent = s.event;
  $('tatami').textContent = s.tatami ? `Tatami ${s.tatami}` : '';
  $('match-info').textContent = [m.number && `Combat ${m.number}`, m.category, m.round].filter(Boolean).join('  •  ');
  document.body.classList.toggle('swap', IS_DISPLAY && s.swap);

  $('clock').textContent = formatTime(shownSeconds(m));
  $('time-bar').firstElementChild.style.transform = `scaleX(${shownSeconds(m) / m.duration})`;
  $('clock').classList.toggle('ending', m.started && m.remaining <= s.atoshi * 1000);
  $('clock').classList.toggle('running', m.running);
  $('status').textContent = statusText(m);
  SIDES.forEach(renderFighter);
  document.body.classList.toggle('started', m.started);
  renderFx();
  if (IS_DISPLAY) return;

  const end = outcome(m);
  $('btn-clock').textContent = m.running ? 'YAME (arrêter)' : 'HAJIME (démarrer)';
  $('btn-clock').classList.toggle('stop', m.running);
  $('btn-clock').disabled = !m.running && (!!m.result || !!end);
  $('btn-minus').disabled = m.running || !!m.result || m.remaining <= 0;
  $('btn-plus').disabled = m.running || !!m.result || shownSeconds(m) >= m.duration;
  $('btn-undo').disabled = state.undo.length === 0;
  $('btn-finish').disabled = m.running || !!m.result;
  $('btn-finish').classList.toggle('attention', !!end && !m.result);
  $('btn-restart').disabled = $('btn-next').disabled = m.running;
  $('btn-next').classList.toggle('attention', !!m.result);
  $('f-duration').disabled = m.started;
  document.querySelectorAll('[data-duration]').forEach(b => {
    b.disabled = m.started;
    b.classList.toggle('on', Number(b.dataset.duration) === m.duration);
  });
}

// Recopie l'état dans les champs de saisie
function fillFields() {
  const m = state.match;
  $('f-number').value = m.number;
  $('f-category').value = m.category;
  $('f-round').value = m.round;
  $('f-duration').value = formatTime(m.duration);
  SIDES.forEach(side => {
    $(side).querySelector('.name').value = m[side].name;
    $(side).querySelector('.club').value = m[side].club;
  });
}

// =========================
// Événements
// =========================
const KEYS = {
  a: () => addPoint('aka', 'y'), z: () => addPoint('aka', 'w'), e: () => addPoint('aka', 'i'),
  r: () => toggleSenshu('aka'), c: () => nextPenalty('aka'),
  u: () => addPoint('ao', 'y'), i: () => addPoint('ao', 'w'), o: () => addPoint('ao', 'i'),
  p: () => toggleSenshu('ao'), n: () => nextPenalty('ao'),
  ' ': toggleClock
};
const KEY_LABELS = { aka: { y: 'A', w: 'Z', i: 'E' }, ao: { y: 'U', w: 'I', i: 'O' } };

function buildFighters() {
  SIDES.forEach(side => {
    const el = $(side);
    el.append($('fighter-template').content.cloneNode(true));
    el.querySelector('.label').textContent = side.toUpperCase();
    el.querySelectorAll('.btn-point').forEach(b => {
      b.querySelector('kbd').textContent = KEY_LABELS[side][b.dataset.type];
    });
    el.querySelectorAll('.btn-less').forEach(b => {
      b.setAttribute('aria-label', `Retirer un ${{ y: 'yuko', w: 'waza-ari', i: 'ippon' }[b.dataset.type]}`);
    });
  });
}

function setupControls() {
  const bindText = (input, apply) => {
    input.addEventListener('input', () => {
      apply(input.value.trim());
      syncHistory();
      publish();
    });
  };
  SIDES.forEach(side => {
    const el = $(side);
    el.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.matches('.btn-point')) addPoint(side, b.dataset.type);
      else if (b.matches('.btn-less')) removePoint(side, b.dataset.type);
      else if (b.matches('.senshu')) toggleSenshu(side);
      else if (b.dataset.level) setPenalty(side, Number(b.dataset.level));
    });
    bindText(el.querySelector('.name'), v => { state.match[side].name = v; });
    bindText(el.querySelector('.club'), v => { state.match[side].club = v; });
  });
  bindText($('f-number'), v => { state.match.number = v; });
  bindText($('f-category'), v => { state.match.category = v; });
  bindText($('f-round'), v => { state.match.round = v; });

  $('btn-clock').addEventListener('click', toggleClock);
  $('btn-minus').addEventListener('click', () => adjustClock(-1));
  $('btn-plus').addEventListener('click', () => adjustClock(1));
  $('btn-bell').addEventListener('click', playBell);
  $('btn-undo').addEventListener('click', undo);
  $('btn-finish').addEventListener('click', openResult);
  $('btn-restart').addEventListener('click', restartMatch);
  $('btn-next').addEventListener('click', nextMatch);
  $('btn-fullscreen').addEventListener('click', toggleFullscreen);
  $('btn-display').addEventListener('click', openDisplay);
  $('btn-help').addEventListener('click', () => $('dlg-help').showModal());
  $('f-duration').addEventListener('change', e => setDuration(parseDuration(e.target.value)));
  document.querySelectorAll('[data-duration]').forEach(b => {
    b.addEventListener('click', () => setDuration(Number(b.dataset.duration)));
  });

  // Résultat
  const resultForm = $('dlg-result').querySelector('form');
  resultForm.addEventListener('change', e => {
    const draw = resultForm.elements.winner.value === 'draw';
    if (e.target.name === 'winner') {
      if (draw) $('res-reason').value = 'Hikiwake';
      else if ($('res-reason').value === 'Hikiwake') $('res-reason').value = 'Hantei';
    } else if ($('res-reason').value === 'Hikiwake') {
      resultForm.elements.winner.value = 'draw';
    } else if (draw) {
      resultForm.elements.winner.value = '';
    }
  });
  resultForm.addEventListener('submit', () => {
    const result = { winner: resultForm.elements.winner.value, reason: $('res-reason').value };
    act(m => { m.result = result; });
  });

  // Historique
  $('btn-history').addEventListener('click', () => { renderHistory(); $('dlg-history').showModal(); });
  $('btn-csv').addEventListener('click', exportCsv);
  $('btn-clear').addEventListener('click', () => {
    ask('Effacer tous les résultats ?', `${state.history.length} résultat(s) seront supprimés définitivement. Exportez-les d'abord.`, () => {
      state.history = [];
      publish();
      renderHistory();
    });
  });

  // Réglages
  $('btn-settings').addEventListener('click', () => {
    const s = state.settings;
    $('s-event').value = s.event;
    $('s-tatami').value = s.tatami;
    $('s-atoshi').value = s.atoshi;
    $('s-sound').checked = s.sound;
    $('s-anim').checked = s.anim;
    $('s-swap').checked = s.swap;
    $('dlg-settings').showModal();
  });
  $('dlg-settings').addEventListener('input', () => {
    const atoshi = parseInt($('s-atoshi').value, 10);
    state.settings = {
      event: $('s-event').value.trim(),
      tatami: $('s-tatami').value.trim(),
      atoshi: atoshi >= 0 && atoshi <= 60 ? atoshi : 15,
      sound: $('s-sound').checked,
      anim: $('s-anim').checked,
      swap: $('s-swap').checked
    };
    publish();
  });

  document.querySelectorAll('[data-close]').forEach(b => {
    b.addEventListener('click', () => b.closest('dialog').close());
  });
  $('dlg-confirm').addEventListener('close', () => {
    if ($('dlg-confirm').returnValue === 'ok' && onConfirm) onConfirm();
    onConfirm = null;
  });

  // Clavier
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    if (e.target.matches('input, select')) {
      if (e.key === 'Enter') e.target.blur();
      return;
    }
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (key === 'z' && !e.repeat) { e.preventDefault(); undo(); }
      return;
    }
    if (e.altKey || !KEYS[key]) return;
    e.preventDefault();
    if (!e.repeat) KEYS[key]();
  });
  // Espace ne doit jamais réactiver le bouton resté sélectionné
  document.addEventListener('keyup', e => {
    if (e.key === ' ' && e.target.matches('button') && !document.querySelector('dialog[open]')) e.preventDefault();
  });

  window.addEventListener('message', e => {
    if (e.data !== 'scoreKarate:pret' || !e.source) return;
    displayWindow = e.source;
    sendToDisplay();
  });
  window.addEventListener('beforeunload', e => {
    if (state.match.running) e.preventDefault();
  });
  window.addEventListener('pagehide', save);
}

// =========================
// Initialisation
// =========================
buildFighters();
load();
if (IS_DISPLAY) {
  setupDisplay();
  render();
} else {
  // Après une fermeture accidentelle, le combat reprend chrono arrêté
  const interrupted = state.match.running;
  state.match.running = false;
  setupControls();
  fillFields();
  publish();
  if (interrupted) toast('Combat restauré, chrono arrêté. Vérifiez le temps restant.');
}
