// The master recordings remain the editable sources. Alan's shipped performances
// are time-stretched offline so both HTML audio and Web Audio preserve his pitch.
export const ALAN_TEMPO = 0.8;

export function playbackRecordingPath(role, master) {
  if (role !== 'alan' || !master?.startsWith('./audio/voice/')) return master;
  return master.replace('./audio/voice/', './audio/voice/alan-080/');
}
