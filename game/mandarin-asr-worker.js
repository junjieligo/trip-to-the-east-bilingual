// Complete recordings are decoded here on the learner's device. Only public
// model files are fetched. Each turn gets a fresh recogniser over a shared model.
'use strict';
const assets = new URL('./vendor/mandarin-asr/', self.location.href);
importScripts(new URL('vosk-0.0.8.js', assets).href);
let engine, model, language;
const configurations = {
  zh: { manifest:'model-cn-0.22.json', prefix:'cn-0.22-', cache:'ttte-mandarin-model-0.22' },
  en: { manifest:'model-en-us-0.15.json', prefix:'en-us-0.15-', cache:'ttte-english-model-0.15' },
};

async function readPart(part, cache) {
  const url = new URL(part.file, assets);
  if (url.origin !== assets.origin || !new RegExp('^' + configurations[language].prefix.replaceAll('.', '\\.') + '[0-9a-f]{12}\\.bin$').test(part.file))
    throw new Error('Invalid model part');
  const saved = await cache?.match(url).catch(() => null);
  const response = saved || await fetch(url, { credentials: 'same-origin' });
  if (!response.ok) throw new Error('Model download failed');
  const bytes = new Uint8Array(await response.arrayBuffer());
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const digest = Array.from(hash, byte => byte.toString(16).padStart(2,'0')).join('');
  if (bytes.length !== part.bytes || digest !== part.sha256) {
    await cache?.delete(url).catch(() => {});
    throw new Error('Incomplete model download');
  }
  // Cached entries contain model weights only. In private browsing the game
  // can still use the recogniser even if persistent storage is unavailable.
  if (!saved && cache) await cache.put(url, new Response(bytes)).catch(() => {});
  return bytes;
}

async function load(selectedLanguage = 'zh') {
  if (!Object.hasOwn(configurations,selectedLanguage)) throw new Error('Unsupported practice language');
  language = selectedLanguage;
  const response = await fetch(new URL(configurations[language].manifest, assets));
  if (!response.ok) throw new Error('Model manifest unavailable');
  const manifest = await response.json();
  engine = await LoadVosk({ print: () => {}, printErr: () => {} });
  engine.SetLogLevel(-2);
  const fs = engine.FS;
  for (const directory of ['am','conf','graph/phones','ivector']) fs.mkdirTree('/mandarin/'+directory);
  const path = '/packed-model.tar.gz', file = fs.open(path, 'w');
  let cache;
  try { cache = await self.caches?.open(configurations[language].cache); } catch { /* in-memory is sufficient */ }
  let loaded = 0;
  try {
    for (const part of manifest.parts) {
      const bytes = await readPart(part, cache);
      fs.write(file, bytes, 0, bytes.length);
      loaded += bytes.length;
      self.postMessage({ type:'progress', progress:loaded / manifest.bytes });
    }
  } finally { fs.close(file); }
  if (!loaded || loaded !== manifest.bytes) throw new Error('Incomplete model');
  let helper;
  try {
    await new Promise((resolve, reject) => {
      helper = engine.ArchiveHelper.implement({ onsuccess:resolve, onerror:reject });
      helper.Extract(path, '/mandarin', true);
    });
  } finally { fs.unlink(path); helper?.delete(); }
  model = new engine.Model('/mandarin');
}

function transcribe(samples) {
  // Never seed decoding with the expected sentence. A learner can say any
  // Mandarin phrase, including a different order, place, price or open answer.
  const recogniser = new engine.Recognizer(model, 16000);
  const chunk = 4000, ptr = engine._malloc(chunk * Float32Array.BYTES_PER_ELEMENT);
  const words = [];
  function collect(json) {
    const result = JSON.parse(json);
    if (result.result) words.push(...result.result);
  }
  try {
    recogniser.SetWords(true);
    for (let i = 0; i < samples.length; i += chunk) {
      const count = Math.min(chunk, samples.length - i);
      // Emscripten can grow its heap during recognition. Get the current view.
      const heap = engine.HEAPF32;
      for (let j = 0; j < count; j++) heap[ptr / 4 + j] = samples[i + j] * 32768;
      if (recogniser.AcceptWaveform(ptr, count)) collect(recogniser.Result());
    }
    collect(recogniser.FinalResult());
    const text = words.map(entry => entry.word).join(language === 'en' ? ' ' : '').slice(0,500);
    const confident = words.reduce((sum, entry) => sum + (entry.conf || 0), 0) / (words.length || 1);
    return { text, unclear: !text || confident < .48 };
  } finally { engine._free(ptr); recogniser.delete(); }
}

self.onmessage = async ({data}) => {
  try {
    if (data.type === 'load') { await load(data.language); self.postMessage({ type:'ready' }); }
    else if (data.type === 'recognise' && model) {
      self.postMessage({ type:'transcript', id:data.id, ...transcribe(data.samples) });
    }
  } catch {
    self.postMessage({ type:'error', id:data.id });
  }
};
