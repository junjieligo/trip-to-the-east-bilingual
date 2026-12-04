// Local speech feedback is a transcript comparison, never a pronunciation score.
// The browser must never send a learner's recording to an external host.
export function localSpeechURL(location = globalThis.location) {
  try {
    const url = new URL(location?.href || String(location));
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || !/^https?:$/.test(url.protocol)) return null;
    return new URL('/api/speech/evaluate', url.origin).href;
  } catch { return null; }
}

// On hosted Sites and their static mirrors, use the same-origin model worker.
export async function warmSpeechFeedback(language = 'zh', environment = globalThis) {
  // Retain the earlier environment-only call used by integrations.
  if (typeof language === 'object') { environment = language; language = 'zh'; }
  if (!['zh','en'].includes(language)) return;
  if (localSpeechURL(environment.location) || !environment.Worker || !environment.WebAssembly) return;
  try {
    const { warmBrowserSpeech } = await import('./browser-speech.js?v=bilingual-1');
    await warmBrowserSpeech(language === 'en' ? 'en' : 'zh');
  } catch { /* The on-demand check can retry on a later tap. */ }
}

export function pcmWav(audioBuffer) {
  const channels = audioBuffer.numberOfChannels, length = audioBuffer.length;
  if (!channels || !length || length / audioBuffer.sampleRate > 30) throw new Error('Invalid recording duration');
  const data = Array.from({ length: channels }, (_, index) => audioBuffer.getChannelData(index));
  const buffer = new ArrayBuffer(44 + length * 2), view = new DataView(buffer);
  const text = (offset, value) => [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + length * 2, true); text(8, 'WAVE'); text(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, audioBuffer.sampleRate, true); view.setUint32(28, audioBuffer.sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, length * 2, true);
  for (let frame = 0; frame < length; frame++) {
    const sample = data.reduce((sum, channel) => sum + (Number.isFinite(channel[frame]) ? channel[frame] : 0), 0) / channels;
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + frame * 2, Math.round(clamped * (clamped < 0 ? 32768 : 32767)), true);
  }
  return buffer;
}

async function recordingWav(blob, environment, signal) {
  if (signal?.aborted) throw new Error('Cancelled');
  // Preserve a WAV capture directly; the server independently validates it.
  if (blob.type.includes('wav')) return blob;
  const AudioContext = environment.AudioContext || environment.webkitAudioContext;
  if (!AudioContext || !environment.Blob) throw new Error('Audio decoding unavailable');
  const context = new AudioContext();
  try {
    const bytes = await blob.arrayBuffer();
    if (signal?.aborted) throw new Error('Cancelled');
    // Callback form also supports Safari versions whose decoder lacks a Promise.
    const decoded = await new Promise((resolve, reject) => context.decodeAudioData(bytes, resolve, reject));
    if (signal?.aborted) throw new Error('Cancelled');
    return new environment.Blob([pcmWav(decoded)], { type: 'audio/wav' });
  } finally { await context.close?.(); }
}

export async function evaluateLocalSpeech(blob, { targetText = '', openEnded = false, language = 'zh', signal, onProgress, environment = globalThis } = {}) {
  if (!['zh','en'].includes(language)) return {status:'unavailable',reason:'unsupported_language'};
  const url = localSpeechURL(environment.location);
  if (!blob?.size) return { status: 'unavailable', reason: 'empty_recording' };
  if (!url) {
    const { checkBrowserSpeech } = await import('./browser-speech.js?v=bilingual-1');
    return checkBrowserSpeech(blob, { targetText, openEnded, language, signal, onProgress, environment });
  }
  if (!environment.fetch || !environment.FormData) return { status:'unavailable', reason:'unsupported' };
  let wav;
  try { wav = await recordingWav(blob, environment, signal); }
  catch (error) { if (signal?.aborted) throw error; return { status: 'unavailable', reason: 'unsupported' }; }
  if (signal?.aborted) throw new Error('Cancelled');
  const form = new environment.FormData();
  form.append('audio', wav, 'practice.wav');
  form.append('target_text', targetText);
  form.append('mode', openEnded ? 'open' : 'repeat');
  form.append('language', language === 'en' ? 'en' : 'zh');
  const response = await environment.fetch(url, { method: 'POST', body: form, signal, credentials: 'same-origin', redirect: 'error', cache: 'no-store' });
  if (!response.ok) return { status: 'unavailable', reason: response.status === 503 ? 'not_ready' : 'server_error' };
  const result = await response.json();
  if (!['match', 'retry', 'transcribed', 'unavailable'].includes(result?.status)) return { status: 'unavailable', reason: 'invalid_response' };
  // Open responses are personal choices. Even an accidental server "match"
  // cannot turn the example sentence into their mandatory answer.
  if (result.status === 'match' && result.matched !== true) return { status: 'unavailable', reason: 'invalid_response' };
  return { ...result, transcript: String(result.transcript || '').slice(0, 500), status: openEnded && result.status === 'match' ? 'transcribed' : result.status };
}

export function feedbackCopy(result) {
  if (result.status === 'checking') {
    const loading = result.phase === 'preparing';
    const percent = Math.floor(Math.min(1, Math.max(0, result.progress || 0)) * 10) * 10;
    return { title: loading ? 'Preparing Yu’s voice check…' : 'Yu is listening…', detail: loading && percent ? percent + '%' : '', mood: 'listening' };
  }
  if (result.status === 'skipped') return { title: 'Check skipped.', detail: '', mood: 'neutral' };
  if (result.status === 'unavailable' && result.reason === 'place_name_uncertain')
    return { title: 'Compare with the example.', detail: 'The place name was unclear. Listen again and compare your recording.', mood: 'neutral' };
  if (result.status === 'match' && result.transcript) return { title: "That's correct!", detail: '', mood: 'celebrate' };
  if (result.status === 'transcribed' && result.transcript) return { title: 'Brilliant idea!', detail: '', mood: 'celebrate' };
  if (result.status === 'retry') return { title: result.transcript ? 'Try saying it again.' : 'I couldn’t hear that.', detail: '', mood: 'encourage' };
  return { title: 'Yu couldn’t check this take.', detail: '', mood: 'neutral' };
}

// A token and AbortController protect against late results after a rerecord,
// another round, a closed modal, a hidden tab or an explicitly skipped check.
export function createSpeechFeedback({ evaluate = evaluateLocalSpeech, onChange = () => {}, timeoutMs = 180000, environment = globalThis } = {}) {
  let alive = true, generation = 0, abort = null, timeout = null;
  let current = { status: 'idle', transcript: '' };
  const clear = () => {
    generation++;
    abort?.abort(); abort = null;
    environment.clearTimeout(timeout); timeout = null;
  };
  const emit = (result) => { current = result; if (alive) onChange({ ...result }); };
  async function check(blob, options = {}) {
    clear();
    if (!alive || !blob?.size) return;
    const token = generation;
    abort = new environment.AbortController();
    const signal = abort.signal;
    emit({ status: 'checking', transcript: '' });
    timeout = environment.setTimeout(() => {
      if (!alive || token !== generation) return;
      clear();
      emit({ status: 'unavailable', reason: 'timeout', transcript: '' });
    }, timeoutMs);
    try {
      const result = await evaluate(blob, { ...options, signal, onProgress: fields => {
        if (alive && token === generation && !signal.aborted) emit({ status:'checking', transcript:'', ...fields });
      } });
      if (!alive || token !== generation || signal.aborted) return;
      environment.clearTimeout(timeout); timeout = null; abort = null;
      emit(result);
    } catch (error) {
      if (!alive || token !== generation || signal.aborted) return;
      environment.clearTimeout(timeout); timeout = null; abort = null;
      emit({ status: 'unavailable', reason: 'connection', transcript: '' });
    }
  }
  return {
    check,
    reset() { clear(); emit({ status: 'idle', transcript: '' }); },
    skip() { clear(); emit({ status: 'skipped', transcript: '' }); },
    destroy() { alive = false; clear(); },
    getState: () => ({ ...current }),
  };
}
