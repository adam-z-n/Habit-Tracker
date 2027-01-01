import { describe, expect, it } from 'vitest';
import { checkinDue, checkinTemplate, goalLook, goalPace, goalProgress, lastCheckin, paceMark } from '../src/core/goals';
import { checkBackup, mergeData, migrate } from '../src/core/importer';
import { makeBackup } from '../src/core/exporter';
import { addTodo, bumpGoal, createGoal, createHabit, createTodoList, deleteGoal, logRecord, saveJournal, toggleGoalStep, updateGoal, updateTodo } from '../src/core/ops';
import { buildIndex } from '../src/core/stats';
import type { AppData } from '../src/core/types';
import { clockAt, freshData } from './helpers';

const at = (day: string) => clockAt(day, '12:00');
// Friday 2 July 2027: day 183 of 365, almost exactly half the year.
const today = '2027-07-02';

describe('goal progress', () => {
  it('counts the days a habit was done this year', () => {
    const data = freshData();
    const run = createHabit(data, { name: 'Run', startDate: '2026-06-01' }, at('2026-06-01'));
    for (const day of ['2026-12-30', '2027-01-01', '2027-03-04', '2027-03-04', '2027-07-01']) logRecord(data, { habitId: run.id, date: day }, at(day));
    const goal = createGoal(data, 2027, { title: 'Run 10 times', color: '#f4b27a', kind: 'habit', habitId: run.id, target: 10 }, at('2027-01-01'));
    const p = goalProgress(data, buildIndex(data.records), goal, today, today);
    // Last year's run doesn't count, and two records on one day are one day.
    expect(p).toEqual({ value: 3, target: 10, fraction: 0.3 });
  });

  it('measures a share of days from the later of January 1 and the habit start, leaving out today until it is done', () => {
    const data = freshData();
    const med = createHabit(data, { name: 'Meditate', startDate: '2027-06-23' }, at('2027-06-23'));
    // 23 Jun – 1 Jul is 9 days; 6 done.
    for (const d of ['23', '24', '25', '27', '29', '30']) logRecord(data, { habitId: med.id, date: `2027-06-${d}` }, at(today));
    const goal = createGoal(data, 2027, { title: 'Meditate 4 days in 5', color: '#b39ae0', kind: 'habitShare', habitId: med.id, target: 80 }, at('2027-01-01'));
    const p = goalProgress(data, buildIndex(data.records), goal, today, today);
    expect(p).toEqual({ value: 67, target: 80, fraction: 0.67 });
    expect(goalPace(goal, p, today)).toBe('behind');
    expect(paceMark(goal, today)).toBe(0.8);
  });

  it('counts to-dos ticked off this year on the list, +1s and steps', () => {
    const data = freshData();
    const home = createTodoList(data, 'Home', at('2027-01-01'));
    for (const [text, day] of [['Paint', '2026-12-31'], ['Shelves', '2027-02-10'], ['Gutter', '2027-05-05']]) updateTodo(data, addTodo(data, home.id, text, at(day)).id, { done: true }, at(day));
    addTodo(data, home.id, 'Still open', at('2027-01-02'));
    const todo = createGoal(data, 2027, { title: 'House projects', color: '#72bdb5', kind: 'todo', todoListId: home.id, target: 4 }, at('2027-01-01'));
    const books = createGoal(data, 2027, { title: 'Read 24 books', color: '#7eaee0', kind: 'count', target: 24, unit: 'books' }, at('2027-01-01'));
    bumpGoal(data, books.id, 1, at('2027-02-01'));
    bumpGoal(data, books.id, 1, at('2027-03-01'));
    bumpGoal(data, books.id, 1, at('2027-04-01'));
    bumpGoal(data, books.id, -1, at('2027-04-02'));
    const bread = createGoal(data, 2027, { title: 'Bake bread', color: '#ecca6a', kind: 'steps', steps: ['Starter', 'First loaf', 'Sourdough'] }, at('2027-01-01'));
    toggleGoalStep(data, bread.id, bread.steps[0].id, at('2027-03-01'));
    const index = buildIndex(data.records);
    expect(goalProgress(data, index, todo, today, today)).toMatchObject({ value: 2, target: 4, fraction: 0.5 });
    expect(goalProgress(data, index, books, today, today)).toMatchObject({ value: 2, target: 24 });
    expect(books.log).toEqual(['2027-02-01', '2027-03-01']);
    expect(goalProgress(data, index, bread, today, today)).toMatchObject({ value: 1, target: 3 });
  });

  it('keeps ticked steps when the steps are edited', () => {
    const data = freshData();
    const g = createGoal(data, 2027, { title: 'Bread', color: '#ecca6a', kind: 'steps', steps: ['Starter', 'Loaf'] }, at('2027-01-01'));
    toggleGoalStep(data, g.id, g.steps[0].id, at('2027-02-01'));
    updateGoal(data, g.id, { title: 'Bread', color: '#ecca6a', kind: 'steps', steps: ['Buy flour', 'Starter', 'Loaf'] }, at('2027-02-02'));
    expect(g.steps.map((s) => [s.text, s.doneOn])).toEqual([['Buy flour', null], ['Starter', '2027-02-01'], ['Loaf', null]]);
  });
});

describe('pace', () => {
  it('compares with where a steady pace would be by today', () => {
    const data = freshData();
    const g = createGoal(data, 2027, { title: 'Read 24 books', color: '#7eaee0', kind: 'count', target: 24, unit: 'books' }, at('2027-01-01'));
    expect(paceMark(g, today)).toBeCloseTo(183 / 365, 5);
    const p = (value: number) => ({ value, target: 24, fraction: value / 24 });
    // About 12 expected by now; within 1.2 either way is on pace.
    expect([goalPace(g, p(9), today), goalPace(g, p(12), today), goalPace(g, p(14), today), goalPace(g, p(24), today)]).toEqual(['behind', 'on', 'ahead', 'done']);
  });

  it('starts the pace of a number goal on the day it was made, and says nothing for other years', () => {
    const data = freshData();
    const g = createGoal(data, 2027, { title: 'Swims', color: '#7eaee0', kind: 'count', target: 10 }, at('2027-07-02'));
    expect(paceMark(g, today)).toBeCloseTo(1 / 183, 5);
    expect(goalPace(g, { value: 0, target: 10, fraction: 0 }, today)).toBe('on');
    expect(goalPace(g, { value: 3, target: 10, fraction: 0.3 }, '2028-01-05')).toBeNull();
    expect(goalPace(g, { value: 10, target: 10, fraction: 1 }, '2028-01-05')).toBe('done');
  });
});

describe('monthly check-in', () => {
  function withGoals(): AppData {
    const data = freshData();
    createGoal(data, 2027, { title: 'Be kinder to myself', color: '#e89bb3', kind: 'checkin' }, at('2027-01-01'));
    createGoal(data, 2027, { title: 'Read 24 books', color: '#7eaee0', kind: 'count', target: 24 }, at('2027-01-01'));
    return data;
  }

  it('is due from the 24th, and for last month in the first three days, until it is written', () => {
    const data = withGoals();
    expect(checkinDue(data, '2027-06-23')).toBeNull();
    expect(checkinDue(data, '2027-06-24')).toEqual({ month: '2027-06', name: 'June' });
    expect(checkinDue(data, '2027-07-03')).toEqual({ month: '2027-06', name: 'June' });
    expect(checkinDue(data, '2027-01-02')).toBeNull(); // December 2026 had no goals
    expect(checkinTemplate(data, '2027-06')).toBe('Be kinder to myself: \n\nRead 24 books: ');
    saveJournal(data, { date: '2027-06-28', text: 'Be kinder to myself: Said no twice.\n\nRead 24 books:', mood: null, habitIds: [], checkin: '2027-06' }, at('2027-06-28'));
    expect(checkinDue(data, '2027-06-29')).toBeNull();
    expect(lastCheckin(data, data.goals[0])).toMatchObject({ text: 'Said no twice.', month: '2027-06' });
    // An empty line says nothing.
    expect(lastCheckin(data, data.goals[1])).toBeNull();
  });
});

describe('goals in Look back', () => {
  it('shows how far each goal got and the part gained in the period', () => {
    const data = freshData();
    const g = createGoal(data, 2027, { title: 'Read 10 books', color: '#7eaee0', kind: 'count', target: 10 }, at('2027-01-01'));
    for (const day of ['2027-02-01', '2027-03-01', '2027-05-01', '2027-06-01']) bumpGoal(data, g.id, 1, at(day));
    createGoal(data, 2027, { title: 'Kind', color: '#e89bb3', kind: 'checkin' }, at('2027-01-01'));
    const [look, ...rest] = goalLook(data, buildIndex(data.records), { from: '2027-04-02', to: today }, today);
    expect(rest).toEqual([]);
    expect(look.fraction).toBeCloseTo(0.4);
    expect(look.gained).toBeCloseTo(0.2);
  });
});

describe('schema 8', () => {
  it('adds goals and check-ins to older data, and merges goals by id', () => {
    const data = freshData();
    createGoal(data, 2027, { title: 'Read', color: '#7eaee0', kind: 'count', target: 5 }, at('2027-01-01'));
    const old = structuredClone(data) as unknown as Record<string, unknown> & { journal: Record<string, unknown>[] };
    old.schemaVersion = 7;
    delete old.goals;
    old.journal = [{ id: 'j1', kind: 'journal', date: '2027-01-01', text: 'x', mood: null, habitIds: [], createdAt: 'a', updatedAt: 'a' }];
    const up = migrate(old as unknown as AppData);
    expect(up.goals).toEqual([]);
    expect(up.journal[0].checkin).toBeNull();

    const mine = freshData();
    const theirs = structuredClone(data);
    const merged = mergeData(mine, theirs);
    expect(merged.goals.map((g) => g.title)).toEqual(['Read']);
    // A goal deleted here stays deleted when an older backup that still has it is merged in.
    const here = structuredClone(data);
    deleteGoal(here, theirs.goals[0].id, at('2027-02-01'));
    expect(mergeData(here, theirs).goals).toEqual([]);

    const checked = checkBackup(JSON.stringify(makeBackup(data, 'now', '0.8.0', 'UTC')));
    expect(checked.ok).toBe(true);
    expect(checked.summary?.goals).toBe(1);
  });
});
