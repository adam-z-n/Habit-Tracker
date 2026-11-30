import { describe, expect, it } from 'vitest';
import { makeBackup, tables } from '../src/core/exporter';
import { checkBackup, mergeData } from '../src/core/importer';
import { addTodo, createHabit, createTodoList, MAX_STARRED, setTodoStar, starredTodos, updateTodo } from '../src/core/ops';
import { SCHEMA_VERSION } from '../src/core/types';
import { clockAt, freshData } from './helpers';

const c = clockAt('2026-11-30');

function setup() {
  const data = freshData();
  const home = createTodoList(data, 'Home', c);
  const work = createTodoList(data, 'Work', c);
  const items = ['a', 'b', 'c', 'd', 'e', 'f'].map((t, i) => addTodo(data, i % 2 ? work.id : home.id, t, c));
  return { data, home, work, items };
}

describe('starred to-dos', () => {
  it('allows up to five open to-dos across all lists, in the order they were starred', () => {
    const { data, items } = setup();
    expect(MAX_STARRED).toBe(5);
    for (const item of [items[3], items[0], items[4], items[1], items[2]]) expect(setTodoStar(data, item.id, true, c)).toBe(true);
    expect(setTodoStar(data, items[5].id, true, c)).toBe(false);
    expect(items[5].starred).toBe(false);
    expect(starredTodos(data).map((t) => t.text)).toEqual(['d', 'a', 'e', 'b', 'c']);
    // Unstarring one makes room again.
    expect(setTodoStar(data, items[0].id, false, c)).toBe(true);
    expect(setTodoStar(data, items[5].id, true, c)).toBe(true);
    expect(starredTodos(data).map((t) => t.text)).toEqual(['d', 'e', 'b', 'c', 'f']);
  });

  it('undoing a tick puts the to-do back in its place among the starred', () => {
    const { data, items } = setup();
    for (const item of items.slice(0, 3)) setTodoStar(data, item.id, true, c);
    updateTodo(data, items[0].id, { done: true }, c);
    updateTodo(data, items[0].id, { done: false }, c);
    setTodoStar(data, items[0].id, true, c, true);
    expect(starredTodos(data).map((t) => t.text)).toEqual(['a', 'b', 'c']);
  });

  it('ticking a starred to-do off frees its star, and done to-dos cannot be starred', () => {
    const { data, items } = setup();
    setTodoStar(data, items[0].id, true, c);
    updateTodo(data, items[0].id, { done: true }, c);
    expect(items[0].starred).toBe(false);
    expect(starredTodos(data)).toEqual([]);
    expect(setTodoStar(data, items[0].id, true, c)).toBe(false);
  });

  it('ticking off from the starred list completes linked habits like ticking it in its list', () => {
    const { data, home, items } = setup();
    const habit = createHabit(data, { name: 'Tidy', todoListIds: [home.id] }, c);
    setTodoStar(data, items[0].id, true, c);
    updateTodo(data, items[0].id, { done: true }, c);
    expect(data.records).toMatchObject([{ habitId: habit.id, todoId: items[0].id }]);
    // Undo: untick and star it again in its old place.
    updateTodo(data, items[0].id, { done: false }, c);
    setTodoStar(data, items[0].id, true, c, true);
    expect(data.records).toEqual([]);
    expect(starredTodos(data).map((t) => t.id)).toEqual([items[0].id]);
  });

  it('sets updatedAt, survives export and backup, and upgrades version 5 data', () => {
    const { data, items } = setup();
    const later = clockAt('2026-12-01');
    setTodoStar(data, items[2].id, true, later);
    expect(items[2].updatedAt).toBe(later.now);
    const t = tables(data).find((x) => x.name === 'todo_items')!;
    expect(t.rows.find((r) => r[0] === items[2].id)![t.header.indexOf('starred')]).toBe('true');
    expect(mergeData(freshData(), data).todos.find((x) => x.id === items[2].id)!.starred).toBe(true);

    const old = structuredClone(data) as unknown as { schemaVersion: number; todos: { starred?: boolean }[] };
    old.schemaVersion = 5;
    for (const item of old.todos) delete item.starred;
    const up = checkBackup(JSON.stringify({ ...makeBackup(data, 'now', '0.5.0', 'UTC'), data: old })).backup!.data;
    expect(up.schemaVersion).toBe(SCHEMA_VERSION);
    expect(up.todos.every((x) => x.starred === false)).toBe(true);
  });
});
