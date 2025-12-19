// script.js - Score Karaté
// Gestion des scores, du chronomètre, du shibaraku, du son, des boutons, de l'état
// Aucune dépendance externe. Tout fonctionne hors ligne.

// =========================
// Variables d'état globales
// =========================
let scores = { aka: 0, ao: 0 };
let chrono = {
  initial: 180, // secondes
  remaining: 180, // secondes
  running: false,
  intervalId: null,
  shibarakuPlayed: false
};

// =========================
// Sélecteurs DOM
// =========================
const akaScoreEl = document.getElementById('aka-score');
const aoScoreEl = document.getElementById('ao-score');
const akaNameEl = document.getElementById('aka-name');
const aoNameEl = document.getElementById('ao-name');
const chronoInputEl = document.getElementById('chrono-input');
const chronoDisplayEl = document.getElementById('chrono-display');
const btnStart = document.getElementById('btn-start');
const btnPause = document.getElementById('btn-pause');
const btnReset = document.getElementById('btn-reset');
const btnShibaraku = document.getElementById('btn-shibaraku');

const btnFullscreen = document.getElementById('btn-fullscreen');

// Fonction pour activer le mode plein écran
function toggleFullscreen() {
  const docElm = document.documentElement;
  if (!document.fullscreenElement) {
    if (docElm.requestFullscreen) {
      docElm.requestFullscreen();
    } else if (docElm.mozRequestFullScreen) { /* Firefox */
      docElm.mozRequestFullScreen();
    } else if (docElm.webkitRequestFullscreen) { /* Chrome, Safari & Opera */
      docElm.webkitRequestFullscreen();
    } else if (docElm.msRequestFullscreen) { /* IE/Edge */
      docElm.msRequestFullscreen();
    }
  } else {
    if (document.exitFullscreen) {
      document.exitFullscreen();
    } else if (document.mozCancelFullScreen) {
      document.mozCancelFullScreen();
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    } else if (document.msExitFullscreen) {
      document.msExitFullscreen();
    }
  }
}

btnFullscreen.addEventListener('click', toggleFullscreen);

// =========================
// Fonctions de gestion des scores
// =========================
function updateScoreDisplay() {
  akaScoreEl.textContent = scores.aka;
  aoScoreEl.textContent = scores.ao;
}

function addPoints(fighter, points) {
  scores[fighter] += points;
  updateScoreDisplay();
}

function resetScores() {
  scores.aka = 0;
  scores.ao = 0;
  updateScoreDisplay();
}

// =========================
// Fonctions de gestion du chronomètre
// =========================
function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function updateChronoDisplay() {
  chronoDisplayEl.textContent = formatTime(chrono.remaining);
}

function setChronoInputState(enabled) {
  chronoInputEl.disabled = !enabled;
  akaNameEl.disabled = !enabled;
  aoNameEl.disabled = !enabled;
}

function startChrono() {
  if (chrono.running) return;
  chrono.running = true;
  setChronoInputState(false);
  btnStart.disabled = true;
  btnPause.disabled = false;
  btnReset.disabled = false;
  chrono.intervalId = setInterval(() => {
    if (chrono.remaining > 0) {
      chrono.remaining--;
      updateChronoDisplay();
      // Déclenchement automatique Shibaraku à 10s restantes
      if (chrono.remaining === 10 && !chrono.shibarakuPlayed) {
        playShibaraku();
        chrono.shibarakuPlayed = true;
      }
    } else if (chrono.remaining === 0) {
      // Fin du temps : buzzer officiel
      if (!chrono.buzzerPlayed) {
        playEndTimeBuzzer();
        chrono.buzzerPlayed = true;
      }
      stopChrono(true); // Arrêt définitif
    }
  }, 1000);
}

function stopChrono(final = false) {
  if (!chrono.running) return;
  chrono.running = false;
  clearInterval(chrono.intervalId);
  btnStart.disabled = true; // Bloque toute reprise si fin du temps
  btnPause.disabled = true;
  if (!final) btnStart.disabled = false;
}

function resetChrono() {
  stopChrono();
  chrono.initial = parseInt(chronoInputEl.value, 10) || 180;
  chrono.remaining = chrono.initial;
  chrono.shibarakuPlayed = false;
  chrono.buzzerPlayed = false; // Reset buzzer
  updateChronoDisplay();
  setChronoInputState(true);
  btnStart.disabled = false;
  btnPause.disabled = true;
  btnReset.disabled = false;
  resetScores();
}

// =========================
// Fonctions Shibaraku (cloche)
// =========================
// Fonction dédiée : buzzer de fin de temps
// =========================
function playEndTimeBuzzer() {
  // Arrête tout autre son (ex : cloche)
  const bellAudio = document.getElementById('bell-audio');
  if (bellAudio && !bellAudio.paused) bellAudio.pause();
  // Sélectionne l'audio du buzzer
  const buzzerAudio = document.getElementById('buzzer-audio');
  if (buzzerAudio) {
    buzzerAudio.pause();
    buzzerAudio.currentTime = 0;
    buzzerAudio.play();
  }
}
// =========================
// Joue le son de la cloche (bellsound.mp3) :
// 1. Lecture de la première seconde
// 2. Puis lecture complète
function playShibaraku() {
  const bellAudio = document.getElementById('bell-audio');
  if (!bellAudio) return;
  bellAudio.currentTime = 0;
  bellAudio.play();
  let firstTimeout = setTimeout(function() {
    bellAudio.pause();
    bellAudio.currentTime = 0;
    setTimeout(function() {
      bellAudio.play();
    }, 100);
    clearTimeout(firstTimeout);
  }, 500);
}

// =========================
// Gestion des événements
// =========================
// Boutons de points
Array.from(document.getElementsByClassName('btn-point')).forEach(btn => {
  btn.addEventListener('click', function() {
    const fighter = this.getAttribute('data-fighter');
    const points = parseInt(this.getAttribute('data-points'), 10);
    if (!chrono.running) return; // Points seulement si chrono en cours
    addPoints(fighter, points);
  });
});

// Contrôles du chrono
btnStart.addEventListener('click', startChrono);
btnPause.addEventListener('click', stopChrono);
btnReset.addEventListener('click', resetChrono);
btnShibaraku.addEventListener('click', playShibaraku);

// Saisie du temps initial
chronoInputEl.addEventListener('change', function() {
  if (!chrono.running) {
    chrono.initial = parseInt(this.value, 10) || 180;
    chrono.remaining = chrono.initial;
    chrono.shibarakuPlayed = false;
    updateChronoDisplay();
  }
});

// Initialisation à l'ouverture
function init() {
  updateScoreDisplay();
  updateChronoDisplay();
  setChronoInputState(true);
  btnStart.disabled = false;
  btnPause.disabled = true;
  btnReset.disabled = false;
}

document.addEventListener('DOMContentLoaded', init);
