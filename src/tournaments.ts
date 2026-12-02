export type TournamentLevel =
  | { kind: 'blind'; minutes: number; small: number; big: number; ante: number }
  | { kind: 'break'; minutes: number };

export type TournamentPreset = {
  id: number;
  name: string;
  stack: number;
  levels: TournamentLevel[];
};

type TournamentRun = {
  preset: TournamentPreset;
  index: number;
} & (
  | { status: 'running'; deadline: number }
  | { status: 'paused' | 'ended'; remainingMs: number }
);

export type TournamentData = {
  presets: TournamentPreset[];
  selectedId: number;
  run: TournamentRun | null;
};

export const tournamentLimits = { name: 24, minutes: 180, blind: 99_999_999, stack: 999_999_999 };

export function blindLevel(minutes = 15, small = 100, big = 200, ante = 0): TournamentLevel {
  return { kind: 'blind', minutes, small, big, ante };
}

const defaultData: TournamentData = {
  selectedId: 1,
  run: null,
  presets: [
    {
      id: 1, name: '通常', stack: 10_000,
      levels: [blindLevel(), blindLevel(15, 200, 400, 50), { kind: 'break', minutes: 5 }, blindLevel(15, 300, 600, 100), blindLevel(15, 400, 800, 100)],
    },
    {
      id: 2, name: 'ショート', stack: 5_000,
      levels: [blindLevel(8, 50, 100), blindLevel(8, 100, 200, 25), { kind: 'break', minutes: 3 }, blindLevel(8, 200, 400, 50)],
    },
  ],
};

const integerInRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function validLevel(value: unknown): value is TournamentLevel {
  const level = record(value);
  if (!integerInRange(level.minutes, 1, tournamentLimits.minutes)) return false;
  if (level.kind === 'break') return true;
  return level.kind === 'blind'
    && integerInRange(level.small, 1, tournamentLimits.blind)
    && integerInRange(level.big, level.small, tournamentLimits.blind)
    && integerInRange(level.ante, 0, tournamentLimits.blind);
}

export function validTournamentPreset(value: unknown): value is TournamentPreset {
  const preset = record(value);
  return integerInRange(preset.id, 1, Number.MAX_SAFE_INTEGER)
    && typeof preset.name === 'string' && preset.name.trim().length > 0 && preset.name.length <= tournamentLimits.name
    && integerInRange(preset.stack, 1, tournamentLimits.stack)
    && Array.isArray(preset.levels) && preset.levels.every(validLevel)
    && preset.levels.some(({ kind }) => kind === 'blind');
}

function validRun(value: unknown): value is TournamentRun {
  const run = record(value);
  if (!validTournamentPreset(run.preset) || !integerInRange(run.index, 0, run.preset.levels.length - 1)) return false;
  if (run.status === 'running') return integerInRange(run.deadline, 1, Number.MAX_SAFE_INTEGER);
  return (run.status === 'paused' || run.status === 'ended')
    && integerInRange(run.remainingMs, 0, durationMs(run.preset.levels[run.index]));
}

export function readTournament(raw: string | null): TournamentData {
  if (!raw) return defaultData;
  try {
    const value = record(JSON.parse(raw));
    const presets = value.presets;
    if (!Array.isArray(presets) || presets.length === 0 || !presets.every(validTournamentPreset)) return defaultData;
    const selected = presets.find(({ id }) => id === value.selectedId) ?? presets[0];
    return { presets, selectedId: selected.id, run: validRun(value.run) ? value.run : null };
  } catch {
    return defaultData;
  }
}

export function tournamentPreset(data: TournamentData) {
  return data.presets.find(({ id }) => id === data.selectedId) ?? data.presets[0];
}

export const durationMs = (level: TournamentLevel) => level.minutes * 60_000;

export function projectTournament(run: TournamentRun | null, now: number): TournamentRun | null {
  if (run?.status !== 'running' || run.deadline > now) return run;
  let { deadline, index } = run;
  while (deadline <= now) {
    const next = run.preset.levels[index + 1];
    if (!next) return { preset: run.preset, index, status: 'ended', remainingMs: 0 };
    index++;
    deadline += durationMs(next);
  }
  return { ...run, deadline, index };
}

export function remainingTime(run: TournamentRun | null, preset: TournamentPreset, now: number) {
  if (!run) return durationMs(preset.levels[0]);
  if (run.status !== 'running') return run.remainingMs;
  return Math.min(run.deadline - now, durationMs(run.preset.levels[run.index]));
}

export function toggleTournament(data: TournamentData, now: number): TournamentData {
  const run = projectTournament(data.run, now);
  if (run?.status === 'running') {
    return { ...data, run: { preset: run.preset, index: run.index, status: 'paused', remainingMs: remainingTime(run, run.preset, now) } };
  }
  if (run?.status === 'paused') {
    return { ...data, run: { preset: run.preset, index: run.index, status: 'running', deadline: now + run.remainingMs } };
  }
  const preset = tournamentPreset(data);
  return { ...data, run: { preset, index: 0, status: 'running', deadline: now + durationMs(preset.levels[0]) } };
}

export function endTournament(data: TournamentData, now: number): TournamentData {
  const run = projectTournament(data.run, now);
  if (!run || run.status === 'ended') return { ...data, run };
  return { ...data, run: { preset: run.preset, index: run.index, status: 'ended', remainingMs: remainingTime(run, run.preset, now) } };
}

export const tournamentActive = (run: TournamentRun | null) => run?.status === 'running' || run?.status === 'paused';

export function formatClock(milliseconds: number) {
  const seconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map((value) => String(value).padStart(2, '0')).join(':');
}
