// script.js - Score Karaté (correctif)
// Gestion des scores, du chronomètre, du shibaraku, du son, des boutons, de l'état
// Aucune dépendance externe. Tout fonctionne hors ligne.

let scores = { aka: 0, ao: 0 };
let chrono = {
  initial: 180,
  remaining: 180,
  running: false,
  intervalId: null,
  shibarakuPlayed: false
};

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

function toggleFullscreen() {
  const docElm = document.documentElement;
  if (!document.fullscreenElement) {
    if (docElm.requestFullscreen) {
      docElm.requestFullscreen();
    } else if (docElm.mozRequestFullScreen) {
      docElm.mozRequestFullScreen();
    } else if (docElm.webkitRequestFullscreen) {
      docElm.webkitRequestFullscreen();
    } else if (docElm.msRequestFullscreen) {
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
      if (chrono.remaining === 10 && !chrono.shibarakuPlayed) {
        playShibaraku();
        chrono.shibarakuPlayed = true;
      }
    } else {
      stopChrono();
    }
  }, 1000);
}
function stopChrono() {
  if (!chrono.running) return;
  chrono.running = false;
  clearInterval(chrono.intervalId);
  btnStart.disabled = false;
  btnPause.disabled = true;
}
function resetChrono() {
  stopChrono();
  chrono.initial = parseInt(chronoInputEl.value, 10) || 180;
  chrono.remaining = chrono.initial;
  chrono.shibarakuPlayed = false;
  updateChronoDisplay();
  setChronoInputState(true);
  btnStart.disabled = false;
  btnPause.disabled = true;
  btnReset.disabled = false;
  resetScores();
}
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
document.querySelectorAll('.btn-point').forEach(btn => {
  btn.addEventListener('click', function(e) {
    e.preventDefault();
    const fighter = this.getAttribute('data-fighter');
    const points = parseInt(this.getAttribute('data-points'), 10);
    if (!chrono.running) return;
    addPoints(fighter, points);
  });
});
btnStart.addEventListener('click', startChrono);
btnPause.addEventListener('click', stopChrono);
btnReset.addEventListener('click', resetChrono);
btnShibaraku.addEventListener('click', playShibaraku);
chronoInputEl.addEventListener('change', function() {
  if (!chrono.running) {
    chrono.initial = parseInt(this.value, 10) || 180;
    chrono.remaining = chrono.initial;
    chrono.shibarakuPlayed = false;
    updateChronoDisplay();
  }
});
function init() {
  updateScoreDisplay();
  updateChronoDisplay();
  setChronoInputState(true);
  btnStart.disabled = false;
  btnPause.disabled = true;
  btnReset.disabled = false;
}
document.addEventListener('DOMContentLoaded', init);
