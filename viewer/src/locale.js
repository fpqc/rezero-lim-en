// Sparse, source-guarded display overrides. Game objects retain every original field.
let units = {};
const pending = new Map();
const catalog = Object.create(null);
function merge(tree, addition) {
  for (const [key, value] of Object.entries(addition)) {
    if (Array.isArray(value)) tree[key] = value;
    else merge(tree[key] ||= Object.create(null), value);
  }
}
// Optional packs are served by the same static server as the Japanese game.
async function optional(file) {
  try {
    const response = await fetch('/locale-en/' + file, { cache: 'no-store' });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export async function initLocale() {
  if (!english) return;
  units = await optional('index.json') || {};
  await Promise.all(Object.entries(units).map(async ([id, entry]) => {
    if (entry?.meta) merge(catalog, await optional('meta/' + id + '.json') || {});
  }));
}

export function loadStoryLocale(file) {
  const match = /^ch(\d+)_/.exec(file);
  const id = match && String(Number(match[1]));
  if (!english || !units[id]?.story) return;
  if (!pending.has(id)) {
    pending.set(id, optional('story/' + id + '.json').then(pack => {
      if (pack) merge(catalog, pack);
    }));
  }
  return pending.get(id);
}

const views = new WeakMap();
const params = new URLSearchParams(globalThis.location?.search);
const LANGUAGE_KEY = 'rezelos.language';
function initialLanguage() {
  if (params.has('lang')) return params.get('lang');
  if (['dev', 'compare', 'detect', 'framing'].some(k => params.has(k))) return 'ja';
  try { return localStorage.getItem(LANGUAGE_KEY) || 'en'; } catch { return 'en'; }
}
export const english = initialLanguage() === 'en';
export function switchLanguage() {
  const language = english ? 'ja' : 'en';
  const url = new URL(location.href);
  url.searchParams.delete('lang');
  try { localStorage.setItem(LANGUAGE_KEY, language); }
  catch { url.searchParams.set('lang', language); }
  // Rebuild translated views, font choices and the shell from the original records.
  // The Android WebView blocks link navigation. Reload the current document.
  if (url.href !== location.href) history.replaceState(history.state, '', url.href);
  if (window.RezelosMobile?.reloadGame) window.RezelosMobile.reloadGame();
  else location.reload();
}
export const display = obj => views.get(obj) || obj;

export function bind(file, raw) {
  const patches = english && catalog[file];
  if (!patches || !raw) return raw;
  // Only copy ancestors of translated fields. Numeric path elements index arrays.
  function copy(node, patch) {
    const result = Array.isArray(node) ? node.slice() : { ...node };
    for (const [key, value] of Object.entries(patch)) {
      if (!Object.hasOwn(node, key)) continue;
      if (Array.isArray(value)) {
        if (node[key] === value[0] && typeof value[1] === 'string' && value[1].trim()) result[key] = value[1];
      } else if (node[key] && typeof node[key] === 'object') {
        result[key] = copy(node[key], value);
      }
    }
    views.set(node, result);
    return result;
  }
  copy(raw, patches);
  return raw;
}

export function withFields(raw, fields) {
  const copy = { ...raw, ...fields };
  if (views.has(raw)) views.set(copy, { ...display(raw), ...fields });
  return copy;
}

export function ui(source, ...args) {
  const value = english && catalog.labels?.[source];
  return (value?.[1] || source).replace(/\{(\d+)\}/g, (_, i) => args[i] ?? '');
}
