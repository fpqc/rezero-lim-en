import test from 'node:test';
import assert from 'node:assert/strict';
import { initMedia, playMedia, forgetMedia, fadeMedia, pauseMovieMusic, gameTime } from '../src/media.js';

test('Android lifecycle holds media and timers until both notifications allow playback', async () => {
  globalThis.window = new EventTarget();
  globalThis.document = new EventTarget();
  let active = true;
  window.RezelosMobile = { isResumed: () => active };
  const activity = value => {
    active = value;
    window.dispatchEvent(new Event('activitystatechange'));
  };
  const visibility = hidden => {
    document.hidden = hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  };
  visibility(false);
  const audioCtx = {
    paused: false,
    async suspend() { this.paused = true; },
    async resume() { this.paused = false; },
  };
  initMedia({ audioCtx, resumeBgm() {} });
  const track = () => ({
    src: 'blob:local', paused: true, starts: 0,
    play() { this.paused = false; this.starts++; return Promise.resolve(); },
    pause() { this.paused = true; },
  });
  const voice = track(), movie = track(), fading = track(), effect = track();
  await Promise.all([voice, movie, fading].map(playMedia));
  fadeMedia(fading);
  activity(false);
  assert.ok(audioCtx.paused);
  const stopped = gameTime();
  assert.ok(voice.paused && movie.paused && fading.paused);
  visibility(true);
  const pending = playMedia(effect);
  forgetMedia(voice);
  activity(true);
  assert.ok(audioCtx.paused);
  assert.equal(gameTime(), stopped);
  assert.equal(effect.starts, 0);
  assert.ok(movie.paused);
  visibility(false);
  assert.ok(!audioCtx.paused);
  await pending;
  assert.equal(movie.starts, 2);
  assert.equal(effect.starts, 1);
  assert.ok(voice.paused && fading.paused);
  const late = track();
  late.play = function() {
    this.paused = false;
    delete this.play;
    this.play = track().play;
    return Promise.reject(new DOMException('interrupted', 'AbortError'));
  };
  const ready = playMedia(late);
  visibility(true);
  activity(false);
  visibility(false);
  assert.ok(late.paused);
  activity(true);
  await ready;
  assert.equal(late.paused, false);
  assert.equal(movie.starts, 3);
  [late, effect, movie, fading].forEach(forgetMedia);

  // A clip interrupts both current and fading BGM. Home/return must only
  // restart the clip, leaving the stage to restore music once it ends.
  const music = track(), previous = track();
  await playMedia(previous, { music: true });
  fadeMedia(previous);
  const pendingMusic = playMedia(music, { music: true });
  pauseMovieMusic();
  await pendingMusic;
  assert.ok(music.paused && previous.paused);
  const clip = track();
  await playMedia(clip);
  activity(false);
  activity(true);
  assert.equal(clip.starts, 2);
  assert.equal(music.starts, 1);
  assert.equal(previous.starts, 1);
  forgetMedia(clip);
});
