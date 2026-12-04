// Model weights and the audio lifetime are independent. A new recording can
// await an already-running model download without inheriting an earlier take.
let service = null, nextId = 0;
const workerUrl = new URL('./mandarin-asr-worker.js?v=bilingual-1', import.meta.url);
function startService(language = 'zh') {
  if (!['zh','en'].includes(language)) throw new Error('Unsupported practice language');
  if (service?.language === language) return service;
  service?.dispose(new Error('Practice language changed'));
  const worker = new Worker(workerUrl);
  const job = { worker, language, ready:false, progress:0, listeners:new Set(), pending:new Map() };
  let loaded, failed;
  job.loading = new Promise((ok, fail) => { loaded = ok; failed = fail; });
  function dispose(error) {
    worker.terminate();
    clearTimeout(job.timer);
    if (service === job) service = null;
    failed(error);
    for (const task of job.pending.values()) task.reject(error);
    job.pending.clear();
  }
  job.dispose = dispose;
  function renewDeadline() {
    clearTimeout(job.timer);
    job.timer = setTimeout(() => dispose(new Error('Model download stalled')), 90000);
  }
  worker.onerror = () => dispose(new Error('Recognition worker unavailable'));
  worker.onmessage = ({data}) => {
    if (data.type === 'progress') {
      job.progress = data.progress;
      renewDeadline();
      for (const fn of job.listeners) fn(job.progress);
    } else if (data.type === 'ready') {
      clearTimeout(job.timer); job.ready = true; loaded();
    } else if (data.type === 'error' && data.id == null) {
      dispose(new Error('Could not load speech model'));
    } else {
      const task = job.pending.get(data.id);
      if (!task) return;
      job.pending.delete(data.id);
      if (data.type === 'transcript') task.resolve(data);
      else task.reject(new Error('Could not recognise recording'));
    }
  };
  service = job;
  renewDeadline();
  worker.postMessage({type:'load',language});
  return job;
}

export async function warmBrowserSpeech(language = 'zh') {
  try { await startService(language).loading; } catch { /* next attempt starts fresh */ }
}

async function decodeMono(blob, environment) {
  const Context = environment.AudioContext || environment.webkitAudioContext;
  const Offline = environment.OfflineAudioContext || environment.webkitOfflineAudioContext;
  if (!Context || !Offline) throw new Error('Missing audio decoder');
  const context = new Context();
  let buf;
  try {
    const bytes = await blob.arrayBuffer();
    buf = await new Promise((ok, fail) => context.decodeAudioData(bytes, ok, fail));
  } finally { await context.close?.(); }
  if (buf.duration < .25) return new Float32Array();
  if (buf.duration > 30) throw new Error('Unexpected recording duration');
  // Tight clips (including a quick tap on Stop) may begin/end at a syllable.
  // Leave a quiet margin around the actual recording for acoustic endpointing.
  const output = new Offline(1, Math.ceil((buf.duration + .55) * 16000), 16000);
  const source = output.createBufferSource();
  source.buffer = buf; source.connect(output.destination); source.start(.25);
  const mono = await output.startRendering();
  return mono.getChannelData(0).slice();
}

function voiced(samples) {
  let activeFrames = 0;
  for (let i=0; i+320<=samples.length; i+=320) {
    let energy = 0;
    for (let j=0;j<320;j++) energy += samples[i+j] ** 2;
    if (energy / 320 > .003 ** 2) activeFrames++;
  }
  return activeFrames >= 8;
}

const numerals = {0:'零',1:'一',2:'二',3:'三',4:'四',5:'五',6:'六',7:'七',8:'八',9:'九',10:'十',11:'十一',12:'十二',20:'二十'};
function normalise(text) {
  return text.normalize('NFKC').replace(/\d+/g, n => numerals[n] || n).replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
}

export function assessMandarin(text, expected, openEnded, unclear = false) {
  const transcript = text.trim();
  if (unclear || !/\p{Script=Han}/u.test(transcript)) return { status:'retry', reason:'unclear', transcript:'' };
  if (openEnded) return { status:'transcribed', transcript };
  const heard = normalise(transcript), target = normalise(expected);
  if (heard === target) return { status:'match', matched:true, transcript };
  if (target.includes('洪崖洞')) {
    // The bundled recognizer spells the place 和呀洞 on Alan's 0.8× reference.
    // Require the entire rest of the learner’s sentence to match the target.
    for (const spelling of ['红牙洞','红崖洞','洪牙洞','洪涯洞','和牙洞','和呀洞']) {
      if (heard.includes(spelling) && heard.replace(spelling,'洪崖洞') === target)
        return { status:'match', matched:true, transcript:transcript.replace(spelling,'洪崖洞') };
    }
  }
  return { status:'retry', matched:false, transcript };
}

const englishNumbers = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
const contractions = {"i'd":'i would',"i'll":'i will',"i'm":'i am',"we're":'we are',"let's":'let us',"it's":'it is',"that's":'that is',"don't":'do not',"isn't":'is not',"can't":'cannot',"you're":'you are',"where's":'where is'};
export function normaliseEnglish(text) {
  return String(text).normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'")
    .replace(/[a-z]+'[a-z]+/g, word => contractions[word] || word)
    .replace(/\b\d+\b/g, n => englishNumbers[Number(n)] || n)
    .replace(/\bhotpot\b/g, 'hot pot')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
    .replace(/\bhong(?: ya|ya) dong\b/g, 'hongyadong');
}
function uncertainEnglishPlace(heard, target) {
  const parts = target.split('hongyadong');
  if (parts.length !== 2 || !heard.startsWith(parts[0]) || !heard.endsWith(parts[1])) return false;
  const place = heard.slice(parts[0].length, heard.length - parts[1].length);
  // The bundled vocabulary can render this unfamiliar place as "hung it on".
  // Preserve the raw transcript and remain neutral; this is never a match.
  // Every word outside the place name must still agree exactly.
  return /^(?:hong|hung)(?: [a-z]+){0,3}$/.test(place);
}
export function assessEnglish(text, expected, openEnded, unclear = false) {
  const transcript = String(text).trim(), heard = normaliseEnglish(transcript);
  if (unclear || !/[a-z]/.test(heard) || /\[unk\]/i.test(transcript))
    return { status:'retry', reason:'unclear', transcript:'' };
  if (openEnded) return { status:'transcribed', transcript };
  const target = normaliseEnglish(expected), matched = heard === target;
  if (!matched && uncertainEnglishPlace(heard, target))
    return { status:'unavailable', reason:'place_name_uncertain', transcript };
  return { status:matched ? 'match' : 'retry', matched, transcript };
}

export async function checkBrowserSpeech(blob, { targetText='', openEnded=false, language='zh', signal, onProgress, environment=globalThis }={}) {
  if (!['zh','en'].includes(language)) return {status:'unavailable',reason:'unsupported_language'};
  if (!environment.Worker || !environment.WebAssembly) return {status:'unavailable',reason:'unsupported'};
  const samples = await decodeMono(blob,environment);
  if (!voiced(samples)) return {status:'retry',reason:'unclear',transcript:''};
  if (signal?.aborted) throw new Error('Cancelled');
  const job = startService(language);
  const report = progress => { if (!signal?.aborted) onProgress?.({phase:'preparing',progress}); };
  if (!job.ready) { report(job.progress); job.listeners.add(report); }
  let cancel;
  try {
    if (!signal) await job.loading;
    else await Promise.race([job.loading, new Promise((_,reject)=>{
      cancel=()=>reject(new Error('Cancelled'));
      signal.addEventListener('abort',cancel,{once:true});
      if (signal.aborted) cancel();
    })]);
  } finally {
    if (cancel) signal.removeEventListener('abort',cancel);
    job.listeners.delete(report);
  }
  if (signal?.aborted) throw new Error('Cancelled');
  onProgress?.({phase:'listening'});
  const id = ++nextId;
  const result = await new Promise((resolve, reject) => {
    const abort = () => { job.pending.delete(id); reject(new Error('Cancelled')); };
    const cleanup = () => signal?.removeEventListener('abort',abort);
    signal?.addEventListener('abort',abort,{once:true});
    job.pending.set(id,{resolve:value=>{ cleanup(); resolve(value); },reject:err=>{cleanup();reject(err);}});
    job.worker.postMessage({type:'recognise',id,samples},[samples.buffer]);
  });
  return language === 'en'
    ? assessEnglish(result.text,targetText,openEnded,result.unclear)
    : assessMandarin(result.text,targetText,openEnded,result.unclear);
}
