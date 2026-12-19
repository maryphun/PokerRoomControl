import { useEffect, useState } from 'react';
import { projectTournament, readTournament } from './tournaments';
import type { TournamentData } from './tournaments';
import { playSound, prepareSound, stopSound } from './tournamentSound';
import type { SoundSettings } from './tournamentSound';
import type { useCloudShop } from './useCloudShop';

function restored(raw: string | null) {
  const data = readTournament(raw);
  return { ...data, run: projectTournament(data.run, Date.now()) };
}

// Own the run above the tab switcher so a blind change also sounds on お客様 and 報告.
export function useTournament(storageKey: string, sound: SoundSettings, cloud?: ReturnType<typeof useCloudShop>) {
  const [local, setData] = useState(() => {
    try { return restored(localStorage.getItem(storageKey)); }
    catch { return readTournament(null); }
  });
  function withPresets(data: TournamentData) {
    const presets = cloud?.shop?.presets;
    if (!presets) return data;
    const selectedId = presets.find(p => p.id === data.selectedId)?.id ?? presets[0].id;
    return { ...data, presets, selectedId };
  }
  const data = withPresets(local);
  const { run } = data;

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.storageArea !== localStorage || (event.key !== storageKey && event.key !== null)) return;
      setData(restored(event.newValue));
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [storageKey]);

  useEffect(() => {
    if (run?.status !== 'running' || !sound.volume) {
      stopSound('blind');
      return;
    }
    // A restored page may need a fresh user interaction to enable audio.
    const unlock = () => prepareSound(sound);
    document.addEventListener('click', unlock, { once: true });
    return () => document.removeEventListener('click', unlock);
  }, [run?.status, sound]);

  useEffect(() => {
    if (run?.status !== 'running') return;
    let timer: number;
    const advance = () => {
      window.clearTimeout(timer);
      const now = Date.now();
      if (now < run.deadline) {
        timer = window.setTimeout(advance, run.deadline - now);
        return;
      }
      const next = projectTournament(run, now);
      document.removeEventListener('visibilitychange', advance);
      setData(current => current.run === run ? { ...current, run: next } : current);
      if (next?.status === 'running' && next.preset.levels[next.index].kind === 'blind') {
        void playSound(sound, 'blind').catch(() => console.warn('ブラインドアップ音を再生できませんでした'));
      }
    };
    timer = window.setTimeout(advance, Math.max(0, run.deadline - Date.now()));
    document.addEventListener('visibilitychange', advance);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', advance);
    };
  }, [run, sound]);

  function update(change: (current: TournamentData, timestamp: number) => TournamentData | string) {
    try {
      const current = withPresets(readTournament(localStorage.getItem(storageKey)));
      const timestamp = Date.now();
      const next = change(current, timestamp);
      if (typeof next === 'string') {
        setData({ ...current, run: projectTournament(current.run, timestamp) });
        return next;
      }
      if (next !== current) localStorage.setItem(storageKey, JSON.stringify(next));
      const projected = projectTournament(next.run, timestamp);
      if (projected?.status === 'running') prepareSound(sound);
      setData({ ...next, run: projected });
      return '';
    } catch {
      return 'トナメの情報を保存できませんでした';
    }
  }

  return { data, update, cloud };
}
