import { useEffect, useRef } from 'react';
import { useShowError } from './Dialog';
import { effects, playSound, readSound, setPreviewVolume, stopSound } from './tournamentSound';
import type { SoundSettings } from './tournamentSound';

export function TournamentSoundSettings({ sound, onChange }: {
  sound: SoundSettings;
  onChange: (sound: SoundSettings) => void;
}) {
  const showError = useShowError();
  const preview = useRef(0);
  useEffect(() => () => { preview.current++; stopSound('preview'); }, []);

  return (
    <section className="sound-settings" aria-labelledby="sound-title">
      <h3 id="sound-title">トナメ</h3>
      <div className="settings-options">
        <div className="sound-choice">
          <label className="form-field">
            ブラインドアップ音
            <select value={sound.id} onChange={event => {
              stopSound('preview');
              preview.current++;
              onChange(readSound({ ...sound, id: event.currentTarget.value }));
            }}>
              {effects.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <button className="secondary-button" type="button" disabled={sound.volume === 0}
            onClick={() => {
              const id = ++preview.current;
              void playSound(sound, 'preview').catch(() => {
                if (id === preview.current) showError('音声を再生できませんでした');
              });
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
    </section>
  );
}
