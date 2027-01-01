import { describe, expect, it } from 'vitest';
import { makeBackup } from '../src/core/exporter';
import { checkBackup } from '../src/core/importer';
import { addTodo, clearDone, createHabit, createTodoList, deleteTodoList, nextListColor, updateTodo, visibleTodoLists } from '../src/core/ops';
import { SCHEMA_VERSION } from '../src/core/types';
import { clockAt, freshData } from './helpers';

const c = clockAt('2026-12-20');

describe('to-do history kept for Look back (schema 7)', () => {
  it('Clear hides ticked-off to-dos instead of deleting them', () => {
    const data = freshData();
    const list = createTodoList(data, 'Home', c);
    const a = addTodo(data, list.id, 'Hoover', c);
    const b = addTodo(data, list.id, 'Dust', c);
    updateTodo(data, a.id, { done: true }, c);
    clearDone(data, list.id, clockAt('2026-12-21'));
    expect(data.todos.map((t) => [t.text, t.done, t.cleared])).toEqual([['Hoover', true, true], ['Dust', false, false]]);
    expect(a.updatedAt).toBe(clockAt('2026-12-21').now);
    expect(b.updatedAt).toBe(c.now);
    // Unticking a cleared to-do brings it back into view.
    updateTodo(data, a.id, { done: false }, c);
    expect(a.cleared).toBe(false);
  });

  it('deleting a list with ticked-off to-dos archives it and keeps only those', () => {
    const data = freshData();
    const list = createTodoList(data, 'Work', c);
    const habit = createHabit(data, { name: 'Focus', todoListIds: [list.id] }, c);
    const done = addTodo(data, list.id, 'Report', c);
    addTodo(data, list.id, 'Slides', c);
    updateTodo(data, done.id, { done: true }, c);
    deleteTodoList(data, list.id, c);
    expect(list.archived).toBe(true);
    expect(visibleTodoLists(data)).toEqual([]);
    expect(data.todos.map((t) => [t.text, t.cleared])).toEqual([['Report', true]]);
    expect(habit.todoListIds).toEqual([]);
    expect(data.deleted).toHaveLength(1); // the open to-do
  });

  it('deleting a list with nothing ticked off still deletes it', () => {
    const data = freshData();
    const list = createTodoList(data, 'Empty', c);
    addTodo(data, list.id, 'Someday', c);
    deleteTodoList(data, list.id, c);
    expect([data.todoLists.length, data.todos.length]).toEqual([0, 0]);
  });

  it('archived lists do not use up colors for new lists', () => {
    const data = freshData();
    const list = createTodoList(data, 'Old', c);
    updateTodo(data, addTodo(data, list.id, 'x', c).id, { done: true }, c);
    deleteTodoList(data, list.id, c);
    expect(nextListColor(data)).toBe(list.color);
  });

  it('upgrades version 6 data', () => {
    const data = freshData();
    const list = createTodoList(data, 'Home', c);
    addTodo(data, list.id, 'Hoover', c);
    const old = structuredClone(data) as unknown as { schemaVersion: number; todoLists: { archived?: boolean }[]; todos: { cleared?: boolean }[] };
    old.schemaVersion = 6;
    delete old.todoLists[0].archived;
    delete old.todos[0].cleared;
    const up = checkBackup(JSON.stringify({ ...makeBackup(data, 'now', '0.6.1', 'UTC'), data: old })).backup!.data;
    expect(up.schemaVersion).toBe(SCHEMA_VERSION);
    expect([up.todoLists[0].archived, up.todos[0].cleared]).toEqual([false, false]);
  });
});
