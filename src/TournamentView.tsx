import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Ref } from 'react';
import { formatBalance } from './customers';
import { Dialog } from './Dialog';
import { TournamentPresets } from './TournamentPresets';
import {
  endTournament, formatClock, projectTournament, readTournament, remainingTime,
  toggleTournament, tournamentActive, tournamentPreset,
} from './tournaments';
import type { TournamentData, TournamentLevel, TournamentPreset } from './tournaments';
import './tournament.css';

type ClockStatus = 'ready' | 'running' | 'paused' | 'ended';
const statusLabels: Record<ClockStatus, string> = {
  ready: '開始前', running: '進行中', paused: '一時停止', ended: '終了',
};
const actionLabels: Record<ClockStatus, string> = {
  ready: '開始', running: '一時停止', paused: '再開', ended: '開始',
};

const blindText = (level: Extract<TournamentLevel, { kind: 'blind' }>) =>
  `${formatBalance.format(level.small)} / ${formatBalance.format(level.big)}`;

function TournamentClock({ status, preset, index, time, expanded, toggle, expand, cardRef, buttonRef, fallback, error }: {
  status: ClockStatus;
  preset: TournamentPreset;
  index: number;
  time: string;
  expanded: boolean;
  toggle: () => void;
  expand: () => void;
  cardRef?: Ref<HTMLElement>;
  buttonRef?: Ref<HTMLButtonElement>;
  fallback?: boolean;
  error: string;
}) {
  const level = preset.levels[index];
  const next = status === 'ended' ? undefined : preset.levels[index + 1];
  const blindCount = preset.levels.filter(({ kind }) => kind === 'blind').length;
  const blindIndex = preset.levels.slice(0, index + 1).filter(({ kind }) => kind === 'blind').length;

  return (
    <section className="tournament-clock" ref={cardRef} aria-label="トーナメント時計"
      data-state={status} data-expanded={expanded || undefined}>
      <header className="tournament-clock-header">
        <span role="status">{statusLabels[status]}</span>
        <span>{level.kind === 'break' ? '休憩' : `レベル ${blindIndex} / ${blindCount}`}</span>
      </header>
      <div className="tournament-clock-face">
        <div className="tournament-time" role="timer" aria-label="残り時間">{time}</div>
        <div className="tournament-blinds">
          {level.kind === 'blind' && <span>ブラインド</span>}
          <strong>{level.kind === 'blind' ? blindText(level) : '休憩'}</strong>
        </div>
        {level.kind === 'blind' && (
          <p className="tournament-ante">アンティ <strong>{formatBalance.format(level.ante)}</strong></p>
        )}
        {expanded && error && <p className="tournament-clock-error" role="alert">{error}</p>}
      </div>
      <footer className="tournament-clock-footer">
        {expanded && (
          <button className="tournament-playback" type="button" aria-label={actionLabels[status]}
            data-playing={status === 'running' || undefined} onClick={toggle}>
            <span aria-hidden="true" />
          </button>
        )}
        {next && (
          <p className="tournament-next">
            <span>次</span><strong>{next.kind === 'blind' ? blindText(next) : '休憩'}</strong><span>{next.minutes}分</span>
          </p>
        )}
        <button className="tournament-fullscreen" type="button" ref={buttonRef}
          aria-label={expanded ? '全画面解除' : '全画面'} data-dialog-focus={fallback || undefined} onClick={expand}>
          <span className="tournament-corners" aria-hidden="true"><i /><i /><i /><i /></span>
        </button>
      </footer>
    </section>
  );
}

function TournamentStructure({ preset, current }: { preset: TournamentPreset; current: number }) {
  let blindIndex = 0;
  return (
    <details className="tournament-structure">
      <summary>ストラクチャー</summary>
      <ol>
        {preset.levels.map((level, index) => (
          <li key={index} aria-current={index === current ? 'step' : undefined} data-break={level.kind === 'break' || undefined}>
            <span>{level.kind === 'blind' ? `レベル ${++blindIndex}` : '休憩'}</span>
            {level.kind === 'blind' && (
              <span className="tournament-structure-blinds"><strong>{blindText(level)}</strong> <small>アンティ {formatBalance.format(level.ante)}</small></span>
            )}
            <span>{level.minutes}分</span>
          </li>
        ))}
      </ol>
    </details>
  );
}

export function TournamentView({ chipName, storageKey }: { chipName: string; storageKey: string }) {
  const [data, setData] = useState(() => {
    try { return readTournament(localStorage.getItem(storageKey)); }
    catch { return readTournament(null); }
  });
  const [now, setNow] = useState(Date.now);
  const [sheet, setSheet] = useState<'presets' | 'end' | null>(null);
  const [error, setError] = useState('');
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const clockRef = useRef<HTMLElement>(null);
  const fullscreenButton = useRef<HTMLButtonElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<'clock' | 'start' | null>(null);
  const run = projectTournament(data.run, now);
  const status: ClockStatus = run?.status ?? 'ready';
  const active = tournamentActive(run);
  const preset = run?.preset ?? tournamentPreset(data);
  const index = run?.index ?? 0;

  useEffect(() => {
    if (status !== 'running') return;
    const interval = window.setInterval(() => setNow(Date.now()), 200);
    const updateTime = () => setNow(Date.now());
    document.addEventListener('visibilitychange', updateTime);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', updateTime);
    };
  }, [status]);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.storageArea !== localStorage || (event.key !== storageKey && event.key !== null)) return;
      setData(readTournament(event.newValue));
      setNow(Date.now());
    }
    function syncFullscreen() {
      setNativeFullscreen(document.fullscreenElement === clockRef.current);
    }
    window.addEventListener('storage', sync);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => {
      window.removeEventListener('storage', sync);
      document.removeEventListener('fullscreenchange', syncFullscreen);
    };
  }, [storageKey]);

  useLayoutEffect(() => {
    if (returnFocus.current === 'clock' && !expanded) {
      fullscreenButton.current?.focus();
      returnFocus.current = null;
    }
    if (returnFocus.current === 'start' && !sheet) {
      startButton.current?.focus();
      returnFocus.current = null;
    }
  }, [expanded, sheet]);

  function update(change: (current: TournamentData, timestamp: number) => TournamentData | string) {
    try {
      const current = readTournament(localStorage.getItem(storageKey));
      const timestamp = Date.now();
      const next = change(current, timestamp);
      if (typeof next === 'string') {
        setData(current);
        setNow(timestamp);
        return next;
      }
      if (next !== current) localStorage.setItem(storageKey, JSON.stringify(next));
      setData(next);
      setNow(timestamp);
      return '';
    } catch {
      return 'トナメの情報を保存できませんでした';
    }
  }

  function selectPreset(id: number) {
    setError(update((current, timestamp) => {
      if (tournamentActive(projectTournament(current.run, timestamp)) || !current.presets.some((item) => item.id === id)) return current;
      return { ...current, selectedId: id, run: null };
    }));
  }

  function savePreset(draft: TournamentPreset) {
    return update((current, timestamp) => {
      if (tournamentActive(projectTournament(current.run, timestamp))) return '進行中はプリセットを変更できません';
      const existing = current.presets.find(({ id }) => id === draft.id);
      const name = draft.name.normalize('NFKC');
      if (current.presets.some((item) => item.id !== draft.id && item.name.normalize('NFKC') === name)) {
        return '同じプリセット名があります';
      }
      const saved = existing ? draft : { ...draft, id: Math.max(...current.presets.map(({ id }) => id)) + 1 };
      const presets = existing
        ? current.presets.map((item) => item.id === saved.id ? saved : item)
        : [...current.presets, saved];
      return { presets, selectedId: saved.id, run: null };
    });
  }

  function toggle() {
    setError(update((current, timestamp) => {
      const latestStatus = projectTournament(current.run, timestamp)?.status ?? 'ready';
      return latestStatus === status ? toggleTournament(current, timestamp) : current;
    }));
  }

  async function changeFullscreen() {
    if (expanded) {
      returnFocus.current = 'clock';
      setExpanded(false);
      return;
    }
    if (document.fullscreenElement === clockRef.current) {
      try { await document.exitFullscreen(); }
      catch { setError('全画面を解除できませんでした'); }
      return;
    }
    if (document.fullscreenEnabled && clockRef.current?.requestFullscreen) {
      try {
        await clockRef.current.requestFullscreen();
        return;
      } catch {
        // Some browsers restrict fullscreen for inline elements.
      }
    }
    setExpanded(true);
  }

  function confirmEnd() {
    const failure = update(endTournament);
    setError(failure);
    if (failure) return;
    returnFocus.current = 'start';
    setSheet(null);
  }

  const clock = {
    status, preset, index, time: formatClock(remainingTime(run, preset, now)),
    toggle, expand: changeFullscreen, error,
  };

  return (
    <div className="tournament-view">
      <div className="page-heading">
        <h1 id="page-title">トナメ</h1>
        <button className="secondary-button" type="button" disabled={active} onClick={() => {
          setError('');
          setSheet('presets');
        }}>プリセット</button>
      </div>
      <div className="tournament-preset-bar">
        <select aria-label="使用するプリセット" disabled={active} value={data.selectedId}
          onChange={(event) => selectPreset(Number(event.target.value))}>
          {data.presets.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
        <p>開始{chipName} <strong>{formatBalance.format(preset.stack)}</strong></p>
      </div>
      <TournamentClock {...clock} expanded={nativeFullscreen} cardRef={clockRef} buttonRef={fullscreenButton} />
      {!nativeFullscreen && !expanded && !sheet && error && <p className="form-note form-error" role="alert">{error}</p>}
      <div className="tournament-run-controls">
        <button className="primary-button" type="button" ref={startButton} onClick={toggle}>{actionLabels[status]}</button>
        {active && (
          <button className="primary-button tournament-stop" type="button" onClick={() => {
            setError('');
            setSheet('end');
          }}>終了</button>
        )}
      </div>
      <TournamentStructure preset={preset} current={index} />
      {sheet === 'presets' && (
        <TournamentPresets presets={data.presets} chipName={chipName} onSave={savePreset} onClose={() => setSheet(null)} />
      )}
      {sheet === 'end' && (
        <Dialog title="トナメを終了しますか？" onClose={() => { setError(''); setSheet(null); }}>
          {error && <p className="form-note form-error" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button className="secondary-button" type="button" data-dialog-focus onClick={() => { setError(''); setSheet(null); }}>戻る</button>
            <button className="primary-button tournament-stop" type="button" onClick={confirmEnd}>終了</button>
          </div>
        </Dialog>
      )}
      {expanded && (
        <Dialog title="トーナメント時計の拡大表示" variant="tournament-expanded" onClose={changeFullscreen} handoff>
          <TournamentClock {...clock} expanded fallback />
        </Dialog>
      )}
    </div>
  );
}
