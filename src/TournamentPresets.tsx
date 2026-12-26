import { useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { formatBalance } from './customers';
import { Dialog, SuccessDialog } from './Dialog';
import { blindLevel, tournamentLimits, validTournamentPreset } from './tournaments';
import type { TournamentLevel, TournamentPreset } from './tournaments';

type LevelFields =
  | { key: number; kind: 'blind'; minutes: string; small: string; big: string; ante: string }
  | { key: number; kind: 'break'; minutes: string };

function fields(level: TournamentLevel, key: number): LevelFields {
  const minutes = String(level.minutes);
  return level.kind === 'break' ? { key, kind: 'break', minutes } : {
    key, kind: 'blind', minutes, small: String(level.small), big: String(level.big), ante: String(level.ante),
  };
}

function TournamentNumberField({ label, value, min = 1, max, onChange }: {
  label: string;
  value: string;
  min?: number;
  max: number;
  onChange: (value: string) => void;
}) {
  return (
    <label className="form-field">
      <span>{label}</span>
      <input type="number" inputMode="numeric" value={value} min={min} max={max} step={1}
        required onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function TournamentPresetEditor({ preset, chipName, onSave, onBack }: {
  preset: TournamentPreset | null;
  chipName: string;
  onSave: (draft: TournamentPreset) => Promise<string>;
  onBack: () => void;
}) {
  const [name, setName] = useState(preset?.name ?? '');
  const [stack, setStack] = useState(String(preset?.stack ?? 10_000));
  const [levels, setLevels] = useState(() => (preset?.levels ?? [blindLevel()]).map(fields));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const nextKey = useRef(levels.length);
  const listRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<number | 'add' | null>(null);

  useLayoutEffect(() => {
    const key = pendingFocus.current;
    if (key === null) return;
    const selector = key === 'add' ? '[data-add-level]' : `[data-step-heading="${key}"]`;
    listRef.current?.querySelector<HTMLElement>(selector)?.focus();
    pendingFocus.current = null;
  }, [levels]);

  function changeLevel(updated: LevelFields) {
    setLevels((current) => current.map((level) => level.key === updated.key ? updated : level));
    setError('');
  }

  function add(kind: TournamentLevel['kind']) {
    const level = fields(kind === 'blind' ? blindLevel() : { kind: 'break', minutes: 5 }, nextKey.current++);
    pendingFocus.current = level.key;
    setLevels([...levels, level]);
    setError('');
  }

  function move(index: number, direction: -1 | 1) {
    const next = [...levels];
    const target = index + direction;
    [next[index], next[target]] = [next[target], next[index]];
    pendingFocus.current = levels[index].key;
    setLevels(next);
  }

  function remove(index: number) {
    pendingFocus.current = levels[index + 1]?.key ?? levels[index - 1]?.key ?? 'add';
    setLevels(levels.filter((_, position) => position !== index));
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    const draft: TournamentPreset = {
      id: preset?.id ?? 0,
      name: name.trim(),
      stack: Number(stack),
      levels: levels.map((level) => level.kind === 'break' ? { kind: 'break', minutes: Number(level.minutes) } : {
        kind: 'blind', minutes: Number(level.minutes), small: Number(level.small), big: Number(level.big), ante: Number(level.ante),
      }),
    };
    const issue = !draft.name ? 'プリセット名を入力してください'
      : !draft.levels.some(({ kind }) => kind === 'blind') ? 'レベルを1つ以上追加してください'
      : !validTournamentPreset({ ...draft, id: draft.id || 1 }) ? 'レベルとブラインドを確認してください'
      : await onSave(draft);
    setSaving(false);
    setError(issue);
  }

  let blindIndex = 0;
  return (
    <Dialog title={preset ? 'プリセット編集' : 'プリセット追加'} variant="tournament-editor" onClose={() => !saving && onBack()} handoff focusTitle>
      <form className="tournament-editor-form" onSubmit={submit}>
        <div className="tournament-editor-scroll" ref={listRef}>
          <div className="tournament-editor-basics">
            <label className="form-field">
              プリセット名
              <input value={name} maxLength={tournamentLimits.name} required onChange={(event) => {
                setName(event.target.value);
                setError('');
              }} />
            </label>
            <TournamentNumberField label={`開始${chipName}`} value={stack} max={tournamentLimits.stack}
              onChange={(value) => { setStack(value); setError(''); }} />
          </div>
          <div className="tournament-editor-levels">
            {levels.map((level, index) => {
              const title = level.kind === 'blind' ? `レベル ${++blindIndex}` : '休憩';
              return (
                <fieldset className="tournament-editor-level" key={level.key} data-break={level.kind === 'break' || undefined}>
                  <legend tabIndex={-1} data-step-heading={level.key}>{title}</legend>
                  <div className="tournament-level-fields">
                    {level.kind === 'blind' && (
                      <>
                        <TournamentNumberField label="SB" value={level.small} max={tournamentLimits.blind}
                          onChange={(small) => changeLevel({ ...level, small })} />
                        <TournamentNumberField label="BB" value={level.big} max={tournamentLimits.blind}
                          onChange={(big) => changeLevel({ ...level, big })} />
                        <TournamentNumberField label="アンティ" value={level.ante} min={0} max={tournamentLimits.blind}
                          onChange={(ante) => changeLevel({ ...level, ante })} />
                      </>
                    )}
                    <TournamentNumberField label="分" value={level.minutes} max={tournamentLimits.minutes}
                      onChange={(minutes) => changeLevel({ ...level, minutes })} />
                  </div>
                  <div className="tournament-level-actions">
                    <button className="secondary-button" type="button" aria-label={`${title}を上へ移動`}
                      disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
                    <button className="secondary-button" type="button" aria-label={`${title}を下へ移動`}
                      disabled={index === levels.length - 1} onClick={() => move(index, 1)}>↓</button>
                    <button className="secondary-button tournament-remove-level" type="button" aria-label={`${title}を削除`}
                      onClick={() => remove(index)}>×</button>
                  </div>
                </fieldset>
              );
            })}
          </div>
          <div className="tournament-add-levels">
            <button className="secondary-button" type="button" data-add-level onClick={() => add('blind')}>＋レベル</button>
            <button className="secondary-button" type="button" onClick={() => add('break')}>＋休憩</button>
          </div>
        </div>
        <div className="tournament-editor-footer">
          {error && <p className="form-note form-error" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button className="secondary-button" type="button" disabled={saving} onClick={onBack}>戻る</button>
            <button className="primary-button" type="submit" disabled={saving}>保存</button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}

export function TournamentPresets({ presets, chipName, onSave, onClose }: {
  presets: TournamentPreset[];
  chipName: string;
  onSave: (draft: TournamentPreset, original: TournamentPreset | null) => Promise<string>;
  onClose: () => void;
}) {
  const [editor, setEditor] = useState<TournamentPreset | 'new' | null>(null);
  const [saved, setSaved] = useState(false);
  const [returnTo, setReturnTo] = useState<number | 'new' | null>(null);

  function open(preset: TournamentPreset | 'new') {
    setReturnTo(preset === 'new' ? preset : preset.id);
    setEditor(preset);
  }

  if (saved) {
    return <SuccessDialog title="トナメ" onClose={onClose}>プリセットを保存しました</SuccessDialog>;
  }

  if (editor !== null) {
    return (
      <TournamentPresetEditor preset={editor === 'new' ? null : editor} chipName={chipName}
        onBack={() => setEditor(null)} onSave={async (draft) => {
          const error = await onSave(draft, editor === 'new' ? null : editor);
          if (!error) setSaved(true);
          return error;
        }} />
    );
  }

  return (
    <Dialog title="プリセット" onClose={onClose} variant="tournament-presets-dialog" handoff={returnTo !== null}>
      <ul className="tournament-preset-items">
        {presets.map((preset) => (
          <li key={preset.id}>
            <div><strong>{preset.name}</strong><small>{formatBalance.format(preset.stack)} {chipName}</small></div>
            <button className="secondary-button" type="button" aria-label={`${preset.name}を編集`}
              data-dialog-focus={returnTo === preset.id || undefined} onClick={() => open(preset)}>編集</button>
          </li>
        ))}
      </ul>
      <div className="dialog-actions">
        <button className="secondary-button" type="button" data-dialog-focus={returnTo === null || undefined}
          onClick={onClose}>閉じる</button>
        <button className="primary-button" type="button" data-dialog-focus={returnTo === 'new' || undefined}
          onClick={() => open('new')}>追加</button>
      </div>
    </Dialog>
  );
}
