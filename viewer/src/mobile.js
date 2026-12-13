// Install before loading the game so a tap on the loading screen also counts.
export function initMobileDisplay() {
  // The packaged WebView is already immersive. Android owns orientation there.
  if (window.RezelosMobile) return active => window.RezelosMobile.movie(active);
  const mobile = navigator.userAgentData?.mobile ||
    (navigator.maxTouchPoints && matchMedia('(pointer: coarse) and (hover: none)').matches);
  if (!mobile) return;

  const root = document.documentElement;
  const enter = root.requestFullscreen || root.webkitRequestFullscreen;
  const fullscreen = () => document.fullscreenElement || document.webkitFullscreenElement;
  const orientation = screen.orientation;
  let landscape = false;

  function sync() {
    if (!orientation?.lock) return;
    try {
      if (!fullscreen()) return orientation.unlock();
      // A new lock supersedes a pending one, e.g. if a movie is skipped immediately.
      orientation.lock(landscape ? 'landscape' : 'portrait').catch(() => {});
    } catch { /* Embedded browsers may not support locking. */ }
  }
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  if (fullscreen()) sync();

  // Touch activation arrives on release. Leave the event available to the game,
  // and respect a later manual exit until the user chooses fullscreen again.
  if (enter) window.addEventListener('pointerup', () => {
    if (!fullscreen()) {
      try { enter.call(root)?.catch(() => {}); } catch { /* Fullscreen unavailable. */ }
    }
  }, { capture: true, once: true });

  return active => {
    if (active === landscape) return;
    landscape = active;
    if (fullscreen()) sync();
  };
}
