import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const server = spawn(process.execPath, ['viewer/serve.mjs', '5237'], { windowsHide: true });
let browser;
try {
  await once(server.stdout, 'data');
  browser = await chromium.launch({ channel: 'chrome', ignoreDefaultArgs: ['--headless=old'],
    args: ['--headless=new', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  console.log(new Date().toISOString(), 'Opening Chapter 1 on the market street');
  await page.goto('http://127.0.0.1:5237/?portrait=1');
  await page.waitForFunction(() => window.viewer?.shell?.screen === 'home');
  await page.evaluate(() => {
    const { shell } = window.viewer;
    return shell.startStory(shell.story.find(s => s.id === 1001), 3, { resume: true, points: [0,0,0,0] });
  });
  await page.waitForFunction(() => window.viewer.stage.bufferedLoops?.values().next().value?.source);
  console.log(new Date().toISOString(), 'Checking two complete crowd cycles');
  const result = await page.evaluate(async () => {
    const { stage } = window.viewer;
    const [{ source, gain }] = stage.bufferedLoops;
    const ctx = stage.audioCtx;
    const { length, duration } = source.buffer;
    // Collect on the audio thread so a busy rendering thread cannot drop blocks.
    const code = `
      class Probe extends AudioWorkletProcessor {
        constructor(options) {
          super();
          this.samples = new Float32Array(options.processorOptions.length * 2);
          this.offset = 0;
        }
        process([[channel]]) {
          if (!channel) return true;
          const remaining = this.samples.length - this.offset;
          this.samples.set(channel.subarray(0, remaining), this.offset);
          this.offset += channel.length;
          if (this.offset < this.samples.length) return true;
          this.port.postMessage(this.samples);
          return false;
        }
      }
      registerProcessor('probe', Probe);
    `;
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const probe = new AudioWorkletNode(ctx, 'probe', { processorOptions: { length } });
    source.connect(probe).connect(ctx.destination);
    const samples = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('No audio')), 15000);
      probe.port.onmessage = e => {
        clearTimeout(timer);
        probe.disconnect();
        resolve(e.data);
      };
    });
    let silence = 0, longest = 0, error = 0;
    for (let i = 0; i < length; ++i) {
      silence = samples[i] === 0 ? silence + 1 : 0;
      longest = Math.max(longest, silence);
      error = Math.max(error, Math.abs(samples[i] - samples[i + length]));
    }
    stage.setSeVolume(0);
    const muted = gain.gain.value === 0;
    stage.setSeVolume(0.5);
    const volume = gain.gain.value;
    const ended = new Promise(resolve => source.onended = () => resolve(true));
    stage.stopSe();
    stage.playSe('crowd01_loop');
    stage.stopSe();
    return { duration, longest, error, muted, volume, stopped: await ended, remaining: stage.bufferedLoops.size };
  });
  console.log(new Date().toISOString(), result);
  assert.ok(result.duration > 4 && result.duration < 4.01);
  assert.ok(result.longest < 5 && result.error < 1e-5);
  assert.ok(result.muted && Math.abs(result.volume - 0.3) < 1e-5);
  assert.ok(result.stopped && !result.remaining);
} finally {
  await browser?.close();
  server.kill();
}
