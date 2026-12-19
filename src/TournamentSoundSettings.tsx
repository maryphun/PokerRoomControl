import { useEffect, useState } from 'react';
import { effects, playSound, readSound, setPreviewVolume, stopSound } from './tournamentSound';
import type { SoundSettings } from './tournamentSound';

export function TournamentSoundSettings({ sound, onChange }: {
  sound: SoundSettings;
  onChange: (sound: SoundSettings) => void;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => () => stopSound('preview'), []);

  return (
    <section className="sound-settings" aria-labelledby="sound-title">
      <h3 id="sound-title">トナメ</h3>
      <div className="settings-options">
        <div className="sound-choice">
          <label className="form-field">
            ブラインドアップ音
            <select value={sound.id} onChange={event => {
              stopSound('preview');
              setFailed(false);
              onChange(readSound({ ...sound, id: event.currentTarget.value }));
            }}>
              {effects.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <button className="secondary-button" type="button" disabled={sound.volume === 0}
            onClick={() => {
              setFailed(false);
              void playSound(sound, 'preview').catch(() => setFailed(true));
            }}>試聴</button>
        </div>
        <label className="sound-volume">
          音量
          <input type="range" min="0" max="100" value={sound.volume} aria-label="音量"
            aria-valuetext={`${sound.volume}%`} onChange={event => {
              const volume = event.currentTarget.valueAsNumber;
              setPreviewVolume(volume);
              onChange({ ...sound, volume });
            }} />
          <span aria-hidden="true">{sound.volume}%</span>
        </label>
      </div>
      {failed && <p className="form-note form-error" role="alert">音声を再生できませんでした</p>}
    </section>
  );
}
