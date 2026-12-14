// Only the packaged Android viewer follows the Activity lifecycle. Browser
// comparison runs intentionally keep playing when their tab is hidden.
const active = new Map();
let pausedAt = null;
let elapsed = 0;
export const suspended = () => pausedAt !== null;
export const gameTime = () => (pausedAt ?? performance.now()) - elapsed;

function start(element, entry) {
  const id = ++entry.attempt;
  element.play().then(entry.resolve, error => {
    // pause() can reject a play promise before the first frame. A lifecycle
    // interruption must not finish a voice or trigger the movie fallback.
    if (id !== entry.attempt || active.get(element) !== entry) return;
    active.delete(element);
    if (entry.started) element.dispatchEvent(new Event('error'));
    else entry.reject(error);
  });
}

export function playMedia(element, { music = false } = {}) {
  if (!window.RezelosMobile) return element.play();
  forgetMedia(element);
  return new Promise((resolve, reject) => {
    const entry = { music, attempt: 0, started: false, reject, resolve() { entry.started = true; resolve(); } };
    active.set(element, entry);
    if (!suspended()) start(element, entry);
  });
}

// Include tracks still fading after stopBgm. Only the stage's current track
// should return after the movie, even if the Activity resumes mid-clip.
export function pauseMovieMusic() {
  for (const [element, entry] of active) {
    if (!entry.music) continue;
    forgetMedia(element);
    element.pause();
  }
}

export function fadeMedia(element) {
  const entry = active.get(element);
  if (entry) entry.fading = true;
}

export function forgetMedia(element) {
  const entry = active.get(element);
  if (!entry) return;
  active.delete(element);
  entry.resolve();
}

export function initMedia(stage) {
  if (!window.RezelosMobile) return;
  function sync() {
    const hidden = document.hidden || window.RezelosMobile.isResumed?.() === false;
    if (hidden === suspended()) return;
    if (hidden) {
      pausedAt = performance.now();
      stage.audioCtx?.suspend().catch(() => {});
      for (const [element, entry] of active) {
        entry.attempt++;
        element.pause();
      }
    } else {
      elapsed += performance.now() - pausedAt;
      pausedAt = null;
      stage.audioCtx?.resume().catch(() => {});
      for (const [element, entry] of active) {
        if (!entry.fading && element.paused && !element.ended && element.src) start(element, entry);
      }
      stage.resumeBgm();
    }
  }
  window.addEventListener('activitystatechange', sync);
  document.addEventListener('visibilitychange', sync);
  sync();
}
