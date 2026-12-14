import { playMedia } from './media.js';
import { english } from './locale.js';

async function optional(path) {
  try {
    const r = await fetch(path, { cache: 'no-store' });
    if (r.ok) return await r.json();
  } catch { /* The HD pack is optional. */ }
  return {};
}

export async function loadMovies() {
  const [index, gameCaptions] = await Promise.all([
    optional('/movie-hd/index.json'), english ? optional('/game-captions-en.json') : {},
  ]);
  return { index, gameCaptions };
}

export function captionAt(ms, preference, episode, game, supplemental) {
  if (preference === 'off') return '';
  const cues = preference === 'episode' && episode ? episode.cues : !game.length && supplemental;
  if (cues) {
    return cues.filter(([a, b]) => a <= ms && ms < b).map(c => c[2]).join('\n');
  }
  const c = game.findLast(c => c.timeline_ms <= ms);
  return c ? (c.speaker ? '（' + c.speaker + '）\n' : '') + c.serif : '';
}

// Some game edits keep only effects. An explicit empty track means silence.
// Select on playback, since a failed MP4 can switch to WebM mid-scene.
export function movieTracks(episode, gameCues, hd) {
  const original = !hd && episode?.webmCues;
  const track = original ? { cues: original } : episode;
  const supplemental = hd ? (episode?.cues ?? gameCues) : (original || gameCues || episode?.cues);
  return { track, supplemental };
}

export function showVideo(stage, name, game, { settings, index, gameCaptions, setMovieLandscape }) {
  const { movieQuality, movieDisplay, movieSubtitles } = settings;
  const episode = index[name];
  // A reused clip can have game commands in one section and none in another.
  const hdTracks = movieTracks(episode, gameCaptions[name], true);
  const originalTracks = movieTracks(episode, gameCaptions[name], false);
  const box = document.createElement('div');
  box.className = 'movie-screen';
  const video = document.createElement('video');
  const text = document.createElement('div');
  const hint = document.createElement('span');
  hint.className = 'movie-skip-hint';
  hint.setAttribute('role', 'status');
  hint.hidden = true;
  hint.textContent = english ? 'Click or tap again to skip' : 'もう一度クリックまたはタップでスキップ';
  video.playsInline = true;
  box.append(video, text, hint);
  document.body.append(box);
  stage.movie = video;
  setMovieLandscape?.(movieDisplay === 'auto');
  let hd = movieQuality === 'hd' && !!episode && !!video.canPlayType('video/mp4; codecs="avc1.640028"');
  let attempt = 0;
  let request, movieURL;
  function releaseSource() {
    request?.abort();
    if (movieURL) URL.revokeObjectURL(movieURL);
    request = movieURL = null;
  }
  let raf;
  const stop = () => { if (stage.movie === video) stage.stopMovie(); };
  const tick = () => {
    const { track, supplemental } = hd ? hdTracks : originalTracks;
    const value = captionAt(video.currentTime * 1000, movieSubtitles, track, game, english && supplemental);
    if (text.textContent !== value) text.textContent = value;
    raf = requestAnimationFrame(tick);
  };
  function keys(e) {
    if (e.ctrlKey || e.altKey || e.key === 'F11') return;
    e.stopImmediatePropagation();
    if (['Escape', ' ', 'Enter'].includes(e.key) && !e.repeat) {
      e.preventDefault();
      stop();
    }
  }
  async function play() {
    const id = ++attempt;
    releaseSource();
    const fail = () => {
      if (stage.movie !== video || id !== attempt) return;
      if (!hd) return stop();
      hd = false;
      play();
    };
    video.onerror = fail;
    video.onended = stop;
    box.classList.toggle('crop', movieDisplay === 'crop');
    const path = hd ? '/movie-hd/' + name + '.mp4' : '/movie/' + name + '.webm';
    if (window.RezelosMobile) {
      // WebView can stall on a later range request through shouldInterceptRequest.
      // Give the decoder one seekable local clip, released on skip, fallback or end.
      request = new AbortController();
      try {
        const response = await fetch(path, { signal: request.signal });
        if (!response.ok) return fail();
        const blob = await response.blob();
        if (id !== attempt || stage.movie !== video) return;
        movieURL = URL.createObjectURL(blob);
        video.src = movieURL;
      } catch { return fail(); }
    } else video.src = path;
    playMedia(video).catch(err => {
      if (id !== attempt || stage.movie !== video) return;
      if (err.name !== 'NotAllowedError') return fail();
      const resume = document.createElement('button');
      resume.textContent = '▶';
      resume.onclick = e => { e.stopPropagation(); resume.remove(); playMedia(video).catch(fail); };
      box.append(resume);
    });
  }
  // Both mouse clicks and taps produce a click. Count each gesture just once.
  let hintTimer;
  box.onclick = () => {
    if (!hint.hidden) return stop();
    hint.hidden = false;
    hintTimer = setTimeout(() => { hint.hidden = true; }, 2000);
  };
  window.addEventListener('keydown', keys, true);
  video.__release = () => {
    attempt++;
    releaseSource();
    clearTimeout(hintTimer);
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', keys, true);
    box.remove();
    setMovieLandscape?.(false);
  };
  tick();
  play();
  return video;
}
