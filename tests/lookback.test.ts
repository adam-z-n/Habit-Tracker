import { describe, expect, it } from 'vitest';
import { axisLabels, buckets, coversRange, habitLines, lookbackRange, overallKept, todoLook } from '../src/core/lookback';
import { addTodo, clearDone, createHabit, createTodoList, deleteTodoList, logRecord, updateTodo } from '../src/core/ops';
import { buildIndex } from '../src/core/stats';
import { clockAt, freshData } from './helpers';

// Sunday 2026-12-20 is "today" in these tests; weeks start on Monday (the default setting).
const today = '2026-12-20';
const at = (day: string) => clockAt(day, '12:00');

describe('Look back ranges', () => {
  it('covers the months up to today, and the same length before', () => {
    expect(lookbackRange('1M', today)).toEqual({ range: { from: '2026-11-21', to: today }, previous: { from: '2026-10-21', to: '2026-11-20' }, unit: 'day' });
    expect(lookbackRange('3M', today).range).toEqual({ from: '2026-09-21', to: today });
    expect(lookbackRange('12M', today)).toMatchObject({ range: { from: '2025-12-21', to: today }, unit: 'week' });
  });

  it('splits a range into days, or into weeks cut at both ends', () => {
    expect(buckets({ from: '2026-12-18', to: '2026-12-20' }, 'day', 1)).toHaveLength(3);
    // Thu 3 Dec to Tue 15 Dec: Thu–Sun, Mon–Sun, Mon–Tue.
    expect(buckets({ from: '2026-12-03', to: '2026-12-15' }, 'week', 1)).toEqual([
      { from: '2026-12-03', to: '2026-12-06' },
      { from: '2026-12-07', to: '2026-12-13' },
      { from: '2026-12-14', to: '2026-12-15' },
    ]);
    expect(buckets(lookbackRange('12M', today).range, 'week', 1).length).toBeGreaterThanOrEqual(52);
  });
});

describe('habit lines', () => {
  it('shows each week as the share kept, and the overall share', () => {
    const data = freshData();
    const read = createHabit(data, { name: 'Read', startDate: '2026-12-07' }, at('2026-12-07'));
    // Week of 7 Dec: 7 of 7 days. Week of 14 Dec: 3 of 7 days (today, Sunday, not done, so not due yet).
    for (let d = 7; d <= 13; d++) logRecord(data, { habitId: read.id, date: `2026-12-${String(d).padStart(2, '0')}` }, at(today));
    for (const d of ['14', '15', '16']) logRecord(data, { habitId: read.id, date: `2026-12-${d}` }, at(today));
    const index = buildIndex(data.records);
    const range = { from: '2026-12-07', to: today };
    const [line] = habitLines(data, index, range, 'week', today);
    expect(line.cells).toEqual([1, 0.5]);
    expect(line.kept).toBe(77); // 10 of 13
    expect(overallKept(data, index, range, today)).toBe(77);
  });

  it('leaves days a habit was not due on empty, and counts back-filled days', () => {
    const data = freshData();
    const stretch = createHabit(data, { name: 'Stretch', frequency: { type: 'weekdays', days: [1, 3, 5] } }, at('2026-12-16'));
    logRecord(data, { habitId: stretch.id, date: '2026-12-14' }, at('2026-12-16')); // Monday, before it was made
    const index = buildIndex(data.records);
    // Seen the next day: Wednesday, due and not done, is a miss. (Today itself is not a miss until it is over.)
    const [line] = habitLines(data, index, { from: '2026-12-14', to: '2026-12-16' }, 'day', '2026-12-17');
    expect(line.cells).toEqual([1, null, 0]);
  });

  it('shows days with activity for a weekly goal, and skips habits with nothing due or done', () => {
    const data = freshData();
    const run = createHabit(data, { name: 'Run', frequency: { type: 'perWeek', times: 3 }, startDate: '2026-12-01' }, at('2026-12-01'));
    createHabit(data, { name: 'Later', startDate: '2027-01-05' }, at('2026-12-01'));
    logRecord(data, { habitId: run.id, date: '2026-12-15' }, at(today));
    const index = buildIndex(data.records);
    const lines = habitLines(data, index, { from: '2026-12-14', to: '2026-12-16' }, 'day', today);
    expect(lines.map((l) => [l.habit.name, l.cells])).toEqual([['Run', [null, 1, null]]]);
  });
});

describe('comparing with the period before', () => {
  it('only compares when a habit was already under way when that period began', () => {
    const data = freshData();
    createHabit(data, { name: 'Read', startDate: '2026-12-01' }, at('2026-12-01'));
    const index = buildIndex(data.records);
    expect(coversRange(data, index, { from: '2026-11-21', to: '2026-12-20' })).toBe(false);
    expect(coversRange(data, index, { from: '2026-12-01', to: '2026-12-10' })).toBe(true);
  });
});

describe('to-dos in Look back', () => {
  it('counts to-dos ticked off in the range, including cleared ones and deleted lists', () => {
    const data = freshData();
    const home = createTodoList(data, 'Home', at('2026-12-01'));
    const work = createTodoList(data, 'Work', at('2026-12-01'));
    const tick = (listId: string, text: string, day: string) => updateTodo(data, addTodo(data, listId, text, at(day)).id, { done: true }, at(day));
    tick(home.id, 'Hoover', '2026-12-08');
    tick(home.id, 'Dust', '2026-12-15');
    tick(work.id, 'Report', '2026-12-16');
    tick(work.id, 'Old thing', '2026-11-01'); // before the range
    addTodo(data, home.id, 'Still open', at('2026-12-10'));
    clearDone(data, home.id, at(today));
    deleteTodoList(data, work.id, at(today));
    const look = todoLook(data, { from: '2026-12-07', to: today }, 'week');
    expect(look.total).toBe(3);
    expect(look.cells).toEqual([1, 2]);
    expect(look.byList.map((l) => [l.name, l.count, l.archived])).toEqual([['Home', 2, false], ['Work', 1, true]]);
    // Each bar is split by list, biggest list first (at the bottom).
    expect(look.stacks.map((bar) => bar.map((part) => [part.id === home.id ? 'Home' : 'Work', part.count]))).toEqual([[['Home', 1]], [['Home', 1], ['Work', 1]]]);
  });
});

describe('shiftMonths', () => {
  it('keeps the day of the month, or the last day of a shorter month', async () => {
    const { shiftMonths } = await import('../src/core/dates');
    expect([shiftMonths('2026-12-20', -1), shiftMonths('2026-03-31', -1), shiftMonths('2024-02-29', 12), shiftMonths('2026-01-15', -12)]).toEqual(['2026-11-20', '2026-02-28', '2025-02-28', '2025-01-15']);
  });
});

describe('axis labels', () => {
  it('marks where each month starts, by week', () => {
    const labels = axisLabels({ from: '2026-09-21', to: today }, 'week', 1);
    // Sep is only one week before Oct starts, so Oct is skipped rather than drawn on top of it.
    expect(labels.map((l) => l.text)).toEqual(['Sep', 'Nov', 'Dec']);
    expect(labels[0].index).toBe(0);
  });

  it('uses one letter for a year of weeks, and dates by day', () => {
    const year = axisLabels(lookbackRange('12M', today).range, 'week', 1);
    expect(year[0].text).toBe('D');
    expect(year.every((l, i) => i === 0 || l.index - year[i - 1].index >= 4)).toBe(true);
    expect(axisLabels({ from: '2026-12-01', to: '2026-12-15' }, 'day', 1).map((l) => l.text)).toEqual(['Dec 1', 'Dec 8', 'Dec 15']);
  });
});
