export const effects = [
  { id: 'manuke-1', label: '間抜け1' },
  { id: 'manuke-5', label: '間抜け5' },
  { id: 'koto', label: '琴の滑奏' },
  { id: 'cuckoo', label: '鳩時計1' },
  { id: 'ramen', label: 'ラーメン屋台登場' },
  { id: 'yahoo', label: '男衆「イヤッホー！」' },
  { id: 'buzzer', label: '開演ブザー' },
  { id: 'gong', label: '試合終了のゴング' },
  { id: 'dog-1', label: '犬の鳴き声1' },
  { id: 'dog-2', label: '犬の鳴き声2' },
  { id: 'cat-1', label: '猫の鳴き声1' },
  { id: 'cat-2', label: '猫の鳴き声2' },
  { id: 'cat-hiss', label: '猫の威嚇' },
  { id: 'rooster-1', label: 'ニワトリの鳴き声1' },
] as const;

type SoundId = typeof effects[number]['id'];
export type SoundSettings = { id: SoundId; volume: number };
export const defaultSound: SoundSettings = { id: 'koto', volume: 60 };

export function readSound(value: { id?: unknown; volume?: unknown } | null | undefined): SoundSettings {
  const id = effects.find((effect) => effect.id === value?.id)?.id ?? defaultSound.id;
  const volume = value?.volume;
  return { id, volume: typeof volume === 'number' && Number.isInteger(volume) && volume >= 0 && volume <= 100
    ? volume : defaultSound.volume };
}

// Web Audio gives the app its own volume control on iPhone.
let context: AudioContext | undefined;
const buffers = new Map<SoundId, Promise<AudioBuffer>>();
const soundUrl = (id: SoundId) => `./sounds/${id}.mp3`;

function load(audio: AudioContext, id: SoundId) {
  let buffer = buffers.get(id);
  if (!buffer) {
    buffer = fetch(soundUrl(id))
      .then(response => {
        if (!response.ok) throw new Error('音声を読み込めませんでした');
        return response.arrayBuffer();
      })
      .then(bytes => audio.decodeAudioData(bytes))
      .catch(error => { buffers.delete(id); throw error; });
    buffers.set(id, buffer);
  }
  return buffer;
}

// Call from a tap before waiting for the download or the first level change.
export function prepareSound(sound: SoundSettings) {
  if (!sound.volume || !window.AudioContext) return;
  try {
    context ??= new AudioContext();
    if (context.state !== 'running') void context.resume().catch(() => {});
    void load(context, sound.id).catch(() => {});
  } catch {
    // Audio may be unavailable. The tournament clock must still work.
  }
}

type Playback = 'preview' | 'blind';
let playing: { kind: Playback; stop: () => void; setVolume: (level: number) => void } | undefined;

export function stopSound(kind: Playback) {
  if (playing?.kind !== kind) return;
  playing.stop();
  playing = undefined;
}

export function setPreviewVolume(volume: number) {
  if (playing?.kind === 'preview') playing.setVolume(volume / 100);
}

export async function playSound(sound: SoundSettings, kind: Playback) {
  if (sound.volume === 0) return;
  prepareSound(sound);
  if (playing) stopSound(playing.kind);
  if (!context) {
    const audio = new Audio(soundUrl(sound.id));
    audio.volume = sound.volume / 100;
    playing = { kind, stop: () => audio.pause(), setVolume: level => { audio.volume = level; } };
    return audio.play();
  }
  const source = context.createBufferSource();
  const gain = context.createGain();
  gain.gain.value = sound.volume / 100;
  const playback = {
    kind,
    stop: () => { if (source.buffer) source.stop(); },
    setVolume: (level: number) => { gain.gain.value = level; },
  };
  playing = playback;
  source.onended = () => { if (playing === playback) playing = undefined; };
  const buffer = await load(context, sound.id);
  if (playing !== playback) return;
  source.buffer = buffer;
  source.connect(gain).connect(context.destination);
  source.start();
}
