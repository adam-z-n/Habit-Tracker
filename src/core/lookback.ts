import { addDays, localDay, MONTH_SHORT, shiftMonths, weekStart } from './dates';
import { currentGoal, habitStart, percent, rate, recordsBetween, recordsOn, unitOf, type Index, type Rate } from './stats';
import type { AppData, Day, Habit } from './types';

// Look back: a calm summary of the last 1, 3, 6 or 12 months. Everything here is worked out from the
// records and to-dos, like the rest of the statistics; nothing is stored.

export type LookbackPeriod = '1M' | '3M' | '6M' | '12M';
export const LOOKBACK_PERIODS: LookbackPeriod[] = ['1M', '3M', '6M', '12M'];
const MONTHS: Record<LookbackPeriod, number> = { '1M': 1, '3M': 3, '6M': 6, '12M': 12 };

export interface Range {
  from: Day;
  to: Day;
}

/** The period ending today, the one just before it, and whether it is drawn by day or by week. */
export function lookbackRange(period: LookbackPeriod, today: Day): { range: Range; previous: Range; unit: 'day' | 'week' } {
  const months = MONTHS[period];
  const from = addDays(shiftMonths(today, -months), 1);
  const prevTo = addDays(from, -1);
  return { range: { from, to: today }, previous: { from: addDays(shiftMonths(prevTo, -months), 1), to: prevTo }, unit: period === '1M' ? 'day' : 'week' };
}

/** The days, or the weeks (cut to the range at both ends), that make up a range. */
export function buckets(range: Range, unit: 'day' | 'week', weekStartsOn: number): Range[] {
  const out: Range[] = [];
  if (unit === 'day') {
    for (let d = range.from; d <= range.to; d = addDays(d, 1)) out.push({ from: d, to: d });
    return out;
  }
  for (let start = weekStart(range.from, weekStartsOn); start <= range.to; start = addDays(start, 7)) {
    const end = addDays(start, 6);
    out.push({ from: start < range.from ? range.from : start, to: end > range.to ? range.to : end });
  }
  return out;
}

export interface HabitLine {
  habit: Habit;
  /** Share kept over the whole range, 0–100, or null when nothing was due. */
  kept: number | null;
  /** One value per bucket: the share kept (0–1), or null when nothing was due then. */
  cells: (number | null)[];
  rate: Rate;
}

function cellValue(habit: Habit, index: Index, b: Range, unit: 'day' | 'week', today: Day, weekStartsOn: number): number | null {
  // A weekly or monthly goal has nothing due on a given day; a day with activity still shows as done.
  if (unit === 'day' && unitOf(currentGoal(habit).frequency) !== 'day') return recordsOn(index, habit.id, b.from).length ? 1 : null;
  const r = rate(habit, index, b.from, b.to, today, weekStartsOn);
  return r.due ? Math.min(1, r.done / r.due) : null;
}

/** One line per habit that had something due or recorded in the range, ordered as on the Habits screen. */
export function habitLines(data: AppData, index: Index, range: Range, unit: 'day' | 'week', today: Day): HabitLine[] {
  const ws = data.settings.weekStart;
  const cells = buckets(range, unit, ws);
  return [...data.habits]
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((habit) => {
      const r = rate(habit, index, range.from, range.to, today, ws);
      return { habit, rate: r, kept: percent(r), cells: cells.map((b) => cellValue(habit, index, b, unit, today, ws)) };
    })
    .filter((line) => line.rate.due > 0 || recordsBetween(index, line.habit.id, range.from, range.to).length > 0);
}

/** The share of everything due that got done, across all habits in the range (0–100), or null. */
export function overallKept(data: AppData, index: Index, range: Range, today: Day): number | null {
  const sum = data.habits.reduce((acc, h) => {
    const r = rate(h, index, range.from, range.to, today, data.settings.weekStart);
    return { done: acc.done + r.done, due: acc.due + r.due };
  }, { done: 0, due: 0 } as Rate);
  return percent(sum);
}

/**
 * Whether there is a whole earlier period to compare with: some habit was already under way when it began.
 * Comparing against a few weeks of a new habit would mislead.
 */
export function coversRange(data: AppData, index: Index, range: Range): boolean {
  return data.habits.some((h) => habitStart(h, index) <= range.from);
}

export interface TodoLook {
  total: number;
  /** To-dos ticked off in each bucket. */
  cells: number[];
  /** Per list, most first; lists deleted since are included by name. Lists with none are left out. */
  byList: { id: string; name: string; color: string; count: number; archived: boolean }[];
  /** Each bucket split by list, in the order of byList (so the biggest list sits at the bottom of every bar). */
  stacks: { id: string; color: string; count: number }[][];
}

/** The day a to-do was ticked off, in local time. */
const doneDay = (doneAt: string): Day => localDay(new Date(doneAt));

/** To-dos ticked off in the range, including ones since cleared or on lists since deleted. */
export function todoLook(data: AppData, range: Range, unit: 'day' | 'week'): TodoLook {
  const cells = buckets(range, unit, data.settings.weekStart);
  const counts = cells.map(() => 0);
  const perCell = cells.map(() => new Map<string, number>());
  const perList = new Map<string, number>();
  let total = 0;
  for (const t of data.todos) {
    if (!t.done || !t.doneAt) continue;
    const day = doneDay(t.doneAt);
    if (day < range.from || day > range.to) continue;
    const i = cells.findIndex((b) => day >= b.from && day <= b.to);
    if (i >= 0) {
      counts[i]++;
      perCell[i].set(t.listId, (perCell[i].get(t.listId) ?? 0) + 1);
    }
    perList.set(t.listId, (perList.get(t.listId) ?? 0) + 1);
    total++;
  }
  const byList = data.todoLists
    .filter((l) => perList.has(l.id))
    .map((l) => ({ id: l.id, name: l.name, color: l.color, count: perList.get(l.id)!, archived: !!l.archived }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const stacks = perCell.map((m) => byList.filter((l) => m.has(l.id)).map((l) => ({ id: l.id, color: l.color, count: m.get(l.id)! })));
  return { total, cells: counts, byList, stacks };
}

/** Labels under the squares: the month where each one starts (by week), or a date every seven days (by day). */
export function axisLabels(range: Range, unit: 'day' | 'week', weekStartsOn: number): { index: number; text: string }[] {
  const cells = buckets(range, unit, weekStartsOn);
  const out: { index: number; text: string }[] = [];
  // Labels closer than this (in squares) would run into each other, so the later one is skipped.
  const gap = Math.max(2, Math.ceil(cells.length * 0.07));
  const room = (i: number) => !out.length || i - out[out.length - 1].index >= gap;
  cells.forEach((b, i) => {
    if (unit === 'day') {
      if (i % 7 === 0 && room(i)) out.push({ index: i, text: `${MONTH_SHORT[Number(b.from.slice(5, 7)) - 1]} ${Number(b.from.slice(8))}` });
      return;
    }
    // The week that holds the 1st of a month gets that month's letter.
    for (let d = b.from; d <= b.to; d = addDays(d, 1)) {
      if (d.endsWith('-01') || i === 0) {
        const m = Number(d.slice(5, 7)) - 1;
        if (room(i)) out.push({ index: i, text: MONTH_SHORT[m].slice(0, cells.length > 20 ? 1 : 3) });
        break;
      }
    }
  });
  return out;
}
