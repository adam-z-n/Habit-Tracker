import { addDays, diffDays, localDay, maxDay, MONTH_LONG, minDay } from './dates';
import { habitStart, type Index } from './stats';
import type { AppData, Day, JournalEntry, YearGoal } from './types';

// Goals for the year: how far along each one is, whether that is on pace, and the monthly check-in.
// Progress is worked out from habits, to-dos, +1s and steps every time; nothing here is stored.

export const yearFrom = (year: number): Day => `${year}-01-01`;
export const yearTo = (year: number): Day => `${year}-12-31`;
const yearOf = (day: Day) => Number(day.slice(0, 4));
const localDayOf = (iso: string): Day => localDay(new Date(iso));

export function goalsFor(data: AppData, year: number): YearGoal[] {
  return data.goals.filter((g) => g.year === year).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/** Years to offer in the year menu: every year with goals, this year and next, newest first. */
export function goalYears(data: AppData, today: Day): number[] {
  const now = yearOf(today);
  return [...new Set([now + 1, now, ...data.goals.map((g) => g.year)])].sort((a, b) => b - a);
}

export interface Progress {
  /** Days, to-dos, the number, steps done, or the percent of days (`habitShare`); null if there is nothing yet to measure. */
  value: number | null;
  /** What `value` is aiming for (the step count for steps); null for check-in goals. */
  target: number | null;
  /** How full the bar is, 0 to 1; null for check-in goals. */
  fraction: number | null;
}

/** A goal's progress counting everything up to and including `upTo` (and never past `today`). */
export function goalProgress(data: AppData, index: Index, goal: YearGoal, upTo: Day, today: Day): Progress {
  const from = yearFrom(goal.year);
  const to = minDay(minDay(upTo, yearTo(goal.year)), today);
  const out = (value: number | null, target: number | null): Progress => ({
    value,
    target,
    fraction: value === null || !target ? (target === null ? null : 0) : Math.min(1, value / target),
  });
  if (to < from) return out(goal.kind === 'habitShare' ? null : 0, goal.kind === 'steps' ? goal.steps.length : goal.target);
  switch (goal.kind) {
    case 'habit': {
      const days = goal.habitId ? index.get(goal.habitId) : undefined;
      let n = 0;
      if (days) for (const day of days.keys()) if (day >= from && day <= to) n++;
      return out(n, goal.target);
    }
    case 'habitShare': {
      const habit = data.habits.find((h) => h.id === goal.habitId);
      const days = habit ? index.get(habit.id) : undefined;
      if (!habit) return out(null, goal.target);
      const start = maxDay(from, habitStart(habit, index));
      let due = 0;
      let done = 0;
      for (let day = start; day <= to; day = addDays(day, 1)) {
        const did = !!days?.get(day)?.length;
        // Today only counts once it is done; it isn't a miss until it is over.
        if (day === today && !did) continue;
        due++;
        if (did) done++;
      }
      if (!due) return out(null, goal.target);
      const value = Math.round((done / due) * 100);
      return { value, target: goal.target, fraction: value / 100 };
    }
    case 'todo': {
      let n = 0;
      for (const t of data.todos) {
        if (t.listId !== goal.todoListId || !t.done || !t.doneAt) continue;
        const day = localDayOf(t.doneAt);
        if (day >= from && day <= to) n++;
      }
      return out(n, goal.target);
    }
    case 'count':
      return out(goal.log.filter((d) => d <= to).length, goal.target);
    case 'steps':
      return out(goal.steps.filter((s) => s.doneOn !== null && s.doneOn <= to).length, goal.steps.length);
    case 'checkin':
      return { value: null, target: null, fraction: null };
  }
}

export type Pace = 'ahead' | 'on' | 'behind' | 'done';

export const PACE_WORDS: Record<Pace, string> = { ahead: 'Ahead', on: 'On pace', behind: 'A little behind', done: 'Done' };

/** Where on the bar you would be by today if you kept a steady pace: 0 to 1, or null when there is no bar. */
export function paceMark(goal: YearGoal, today: Day): number | null {
  if (goal.kind === 'checkin' || goal.kind === 'steps') return null;
  if (goal.kind === 'habitShare') return goal.target === null ? null : Math.min(1, goal.target / 100);
  const year = yearOf(today);
  if (goal.year !== year) return null;
  // Goals counted by hand start their pace on the day they were made; the rest count from January 1.
  const start = goal.kind === 'count' ? maxDay(yearFrom(year), localDayOf(goal.createdAt)) : yearFrom(year);
  const length = diffDays(start, yearTo(year)) + 1;
  return Math.max(0, Math.min(1, (diffDays(start, today) + 1) / length));
}

/** A gentle word on how a goal is going, or null when there is nothing to say (another year, or too early). */
export function goalPace(goal: YearGoal, progress: Progress, today: Day): Pace | null {
  if (progress.value === null || progress.target === null || progress.fraction === null) return null;
  if (progress.fraction >= 1 && goal.kind !== 'habitShare') return 'done';
  if (goal.year !== yearOf(today)) return null;
  if (goal.kind === 'habitShare') {
    if (progress.value >= progress.target + 5) return 'ahead';
    return progress.value >= progress.target - 5 ? 'on' : 'behind';
  }
  if (goal.kind === 'steps') {
    // Steps are few and uneven, so they are only ever on pace or done.
    return 'on';
  }
  const expected = progress.target * (paceMark(goal, today) ?? 0);
  const slack = Math.max(1, progress.target * 0.05);
  const diff = progress.value - expected;
  return diff >= slack ? 'ahead' : diff >= -slack ? 'on' : 'behind';
}

// ---- Monthly check-in ----

/**
 * The month whose check-in is waiting to be written: this month from the 24th on, or last month in the
 * first three days of this one. Only months in a year with goals, and only until the check-in is written.
 */
export function checkinDue(data: AppData, today: Day): { month: string; name: string } | null {
  const date = Number(today.slice(8));
  let month: string | null = null;
  if (date >= 24) month = today.slice(0, 7);
  else if (date <= 3) month = addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  if (!month) return null;
  if (!goalsFor(data, Number(month.slice(0, 4))).length) return null;
  if (data.journal.some((e) => e.checkin === month)) return null;
  return { month, name: MONTH_LONG[Number(month.slice(5)) - 1] };
}

/** The check-in page starts with a line for each goal of that year. */
export function checkinTemplate(data: AppData, month: string): string {
  return goalsFor(data, Number(month.slice(0, 4)))
    .map((g) => `${g.title}: `)
    .join('\n\n');
}

const lineFor = (text: string, title: string): string | null => {
  const want = title.trim().toLowerCase();
  for (const line of text.split('\n')) {
    const i = line.indexOf(':');
    if (i < 0 || line.slice(0, i).trim().toLowerCase() !== want) continue;
    const said = line.slice(i + 1).trim();
    if (said) return said;
  }
  return null;
};

/** Everything the check-ins said about a goal (its line, `Title: …`), newest month first. */
export function checkinHistory(data: AppData, goal: YearGoal): { text: string; month: string; entry: JournalEntry }[] {
  const entries = data.journal.filter((e) => e.checkin && e.checkin.startsWith(String(goal.year))).sort((a, b) => b.checkin!.localeCompare(a.checkin!) || b.updatedAt.localeCompare(a.updatedAt));
  const out: { text: string; month: string; entry: JournalEntry }[] = [];
  for (const entry of entries) {
    const text = lineFor(entry.text, goal.title);
    if (text) out.push({ text, month: entry.checkin!, entry });
  }
  return out;
}

/** What the latest check-in said about a goal, and the month it was for. */
export function lastCheckin(data: AppData, goal: YearGoal): { text: string; month: string; entry: JournalEntry } | null {
  return checkinHistory(data, goal)[0] ?? null;
}

// ---- In Look back ----

export interface GoalLook {
  goal: YearGoal;
  /** How full the bar is at the end of the period. */
  fraction: number;
  /** The part of that gained during the period. */
  gained: number;
  mark: number | null;
  value: number | null;
  target: number | null;
}

/**
 * This year's goals with a bar (not check-in goals), each with how far it got by the end of the range
 * and how much of that came during the range. Share-of-days goals show where they stand, with no gain.
 */
export function goalLook(data: AppData, index: Index, range: { from: Day; to: Day }, today: Day): GoalLook[] {
  const year = yearOf(minDay(range.to, today));
  return goalsFor(data, year)
    .filter((g) => g.kind !== 'checkin')
    .map((goal) => {
      const now = goalProgress(data, index, goal, range.to, today);
      const fraction = now.fraction ?? 0;
      let gained = 0;
      if (goal.kind !== 'habitShare') {
        const before = range.from > yearFrom(year) ? goalProgress(data, index, goal, addDays(range.from, -1), today).fraction ?? 0 : 0;
        gained = Math.max(0, fraction - before);
      }
      return { goal, fraction, gained, mark: paceMark(goal, today), value: now.value, target: now.target };
    });
}
