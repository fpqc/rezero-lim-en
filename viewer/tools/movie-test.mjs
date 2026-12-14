import test from 'node:test';
import assert from 'node:assert/strict';
import { captionAt, movieTracks } from '../src/movie.js';

test('episode dialogue can be absent from the WebM mix after fallback', () => {
  const episode = { cues: [[0, 1200, 'Dialogue']], webmCues: [] };
  for (const hd of [true, false]) {
    const { track, supplemental } = movieTracks(episode, undefined, hd);
    for (const mode of ['game', 'episode']) {
      assert.equal(captionAt(500, mode, track, [], supplemental), hd ? 'Dialogue' : '');
      assert.equal(captionAt(1200, mode, track, [], supplemental), '');
    }
    const commands = [{ timeline_ms: 300, serif: 'Game' }];
    assert.equal(captionAt(500, 'game', track, commands, supplemental), 'Game');
    assert.equal(captionAt(100, 'game', track, commands, supplemental), '');
    assert.equal(captionAt(500, 'off', track, commands, supplemental), '');
  }
});

test('legacy packs and WebM-only installations still supply captions', () => {
  const cues = [[0, 500, 'Legacy']];
  for (const episode of [undefined, { cues }]) {
    const { track, supplemental } = movieTracks(episode, cues, false);
    assert.equal(captionAt(200, 'episode', track, [], supplemental), 'Legacy');
  }
});
