import type { ActivityRecord, ActivityType, AppData, Day, FieldDef, Frequency, Goal, GoalStep, Habit, JournalEntry, RecordValue, Reminder, Target, TodoItem, TodoList, YearGoal, YearGoalKind } from './types';
import { SOFT_COLORS } from './importer';
import { currentGoal } from './stats';

// Every change to the data goes through these functions. They mutate the AppData they are given
// and keep `updatedAt` and the deletion list right, which is what merging two backups relies on.

export function newId(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
}

export interface Clock {
  /** ISO timestamp. */
  now: string;
  today: Day;
  time: string;
  tz: string;
}

export interface HabitInput {
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  category?: string;
  startDate?: Day;
  frequency?: Frequency;
  target?: Target | null;
  fields?: FieldDef[];
  minimum?: Habit['minimum'];
  todoListIds?: string[];
  journalLink?: Habit['journalLink'];
}

export function createHabit(data: AppData, input: HabitInput, clock: Clock): Habit {
  const habit: Habit = {
    id: newId(),
    name: input.name,
    description: input.description ?? '',
    icon: input.icon ?? '✅',
    color: input.color ?? '#7fb39a',
    category: input.category ?? '',
    startDate: input.startDate ?? clock.today,
    status: 'active',
    order: data.habits.reduce((max, h) => Math.max(max, h.order), -1) + 1,
    goals: [{ from: input.startDate ?? clock.today, frequency: input.frequency ?? { type: 'daily' }, target: input.target ?? null }],
    minimum: input.minimum ?? null,
    fields: input.fields ?? [],
    todoListIds: input.todoListIds ?? [],
    journalLink: input.journalLink ?? 'off',
    createdAt: clock.now,
    updatedAt: clock.now,
  };
  data.habits.push(habit);
  return habit;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Changes a habit's goal from today on. Earlier days keep the goal they were tracked against, so
 * past statistics do not change.
 */
export function setGoal(habit: Habit, frequency: Frequency, target: Target | null, clock: Clock): void {
  const last = currentGoal(habit);
  if (same(last.frequency, frequency) && same(last.target, target)) return;
  const next: Goal = { from: clock.today, frequency, target };
  if (last.from >= clock.today || habit.goals.length === 1 && habit.startDate >= clock.today) habit.goals[habit.goals.length - 1] = { ...next, from: last.from };
  else habit.goals.push(next);
  habit.updatedAt = clock.now;
}

export function addActivityType(data: AppData, habitId: string, input: Partial<ActivityType> & { name: string }, clock: Clock): ActivityType {
  const type: ActivityType = {
    id: newId(),
    habitId,
    name: input.name,
    icon: input.icon ?? '',
    color: input.color,
    fieldIds: input.fieldIds ?? null,
    defaults: input.defaults ?? {},
    order: input.order ?? data.activityTypes.filter((t) => t.habitId === habitId).reduce((max, t) => Math.max(max, t.order), -1) + 1,
    archived: false,
    createdAt: clock.now,
    updatedAt: clock.now,
  };
  data.activityTypes.push(type);
  return type;
}

/** The measurement fields that apply when logging a habit, or one of its activity types. */
export function fieldsFor(habit: Habit, type: ActivityType | null | undefined): FieldDef[] {
  return habit.fields.filter((f) => !f.archived && (!type || type.fieldIds === null || type.fieldIds.includes(f.id)));
}

export interface RecordInput {
  habitId: string;
  activityTypeId?: string | null;
  date?: Day;
  time?: string | null;
  level?: 'full' | 'min';
  values?: RecordValue[];
  note?: string;
  todoId?: string;
  journalId?: string;
}

export function logRecord(data: AppData, input: RecordInput, clock: Clock): ActivityRecord {
  const date = input.date ?? clock.today;
  const rec: ActivityRecord = {
    id: newId(),
    habitId: input.habitId,
    activityTypeId: input.activityTypeId ?? null,
    date,
    time: input.time !== undefined ? input.time : date === clock.today ? clock.time : null,
    tz: clock.tz,
    level: input.level ?? 'full',
    values: input.values ?? [],
    note: input.note ?? '',
    ...(input.todoId ? { todoId: input.todoId } : {}),
    ...(input.journalId ? { journalId: input.journalId } : {}),
    createdAt: clock.now,
    updatedAt: clock.now,
  };
  data.records.push(rec);
  return rec;
}

/**
 * The values a one-tap log should carry: the activity's defaults, and for a habit with a daily
 * amount, that amount, so ticking "Read 20 minutes" records 20 minutes.
 */
export function quickValues(habit: Habit, type: ActivityType | null, level: 'full' | 'min'): RecordValue[] {
  const values: RecordValue[] = [];
  const fields = fieldsFor(habit, type);
  if (type) {
    for (const field of fields) {
      const value = type.defaults[field.id];
      if (value !== undefined && value !== '') values.push({ fieldId: field.id, value, ...(field.unit ? { unit: field.unit } : {}) });
    }
  }
  const target = currentGoal(habit).target;
  if (level === 'full' && target && !values.some((v) => v.fieldId === target.fieldId)) {
    const field = fields.find((f) => f.id === target.fieldId);
    if (field) values.push({ fieldId: field.id, value: target.amount, ...(field.unit ? { unit: field.unit } : {}) });
  }
  return values;
}

function bury(data: AppData, id: string, clock: Clock): void {
  data.deleted.push({ id, at: clock.now });
}

export function deleteRecord(data: AppData, id: string, clock: Clock): void {
  const before = data.records.length;
  data.records = data.records.filter((r) => r.id !== id);
  if (data.records.length !== before) bury(data, id, clock);
}

/** Deletes a habit with its activity types, records and reminders. Archiving keeps them instead. */
export function deleteHabit(data: AppData, id: string, clock: Clock): void {
  const drop = <T extends { id: string }>(list: T[], gone: (item: T) => boolean): T[] =>
    list.filter((item) => {
      if (!gone(item)) return true;
      bury(data, item.id, clock);
      return false;
    });
  data.habits = drop(data.habits, (h) => h.id === id);
  data.activityTypes = drop(data.activityTypes, (t) => t.habitId === id);
  data.records = drop(data.records, (r) => r.habitId === id);
  data.reminders = drop(data.reminders, (r) => r.habitId === id);
  for (const entry of data.journal) {
    if (entry.habitIds.includes(id)) {
      entry.habitIds = entry.habitIds.filter((h) => h !== id);
      // A note about the deleted habit is kept as a journal entry, so it stays visible.
      if (entry.kind === 'note') entry.kind = 'journal';
      entry.updatedAt = clock.now;
    }
  }
}

/** Copies a habit's setup (not its history) as a new habit. */
export function duplicateHabit(data: AppData, id: string, clock: Clock): Habit | null {
  const source = data.habits.find((h) => h.id === id);
  if (!source) return null;
  const fieldIds = new Map(source.fields.map((f) => [f.id, newId()]));
  const goal = currentGoal(source);
  const copy = createHabit(
    data,
    {
      name: `${source.name} copy`,
      description: source.description,
      icon: source.icon,
      color: source.color,
      category: source.category,
      frequency: structuredClone(goal.frequency),
      target: goal.target ? { fieldId: fieldIds.get(goal.target.fieldId) ?? goal.target.fieldId, amount: goal.target.amount } : null,
      fields: source.fields.filter((f) => !f.archived).map((f) => ({ ...structuredClone(f), id: fieldIds.get(f.id)! })),
      minimum: source.minimum ? { ...source.minimum } : null,
    },
    clock,
  );
  for (const type of data.activityTypes.filter((t) => t.habitId === id && !t.archived)) {
    addActivityType(
      data,
      copy.id,
      {
        name: type.name,
        icon: type.icon,
        color: type.color,
        order: type.order,
        fieldIds: type.fieldIds ? type.fieldIds.map((f) => fieldIds.get(f) ?? f) : null,
        defaults: Object.fromEntries(Object.entries(type.defaults).map(([k, v]) => [fieldIds.get(k) ?? k, v])),
      },
      clock,
    );
  }
  for (const reminder of data.reminders.filter((r) => r.habitId === id)) {
    data.reminders.push({ ...reminder, id: newId(), habitId: copy.id, days: [...reminder.days], createdAt: clock.now, updatedAt: clock.now });
  }
  return copy;
}

export function saveJournal(data: AppData, input: { id?: string; kind?: JournalEntry['kind']; date: Day; text: string; mood: number | null; habitIds: string[]; checkin?: string | null }, clock: Clock): JournalEntry {
  const kind = input.kind ?? 'journal';
  const existing = input.id ? data.journal.find((j) => j.id === input.id) : undefined;
  if (existing) {
    Object.assign(existing, { kind, date: input.date, text: input.text, mood: input.mood, habitIds: input.habitIds, updatedAt: clock.now });
    // Moving an entry to another day moves the check marks it made.
    for (const rec of data.records) if (rec.journalId === existing.id && rec.date !== existing.date) Object.assign(rec, { date: existing.date, updatedAt: clock.now });
    return existing;
  }
  const entry: JournalEntry = { id: newId(), kind, date: input.date, text: input.text, mood: input.mood, habitIds: input.habitIds, checkin: input.checkin ?? null, createdAt: clock.now, updatedAt: clock.now };
  data.journal.push(entry);
  // A new entry completes, for its day, every active habit linked to that kind of writing.
  for (const habit of data.habits) {
    if (habit.status !== 'active') continue;
    if (habit.journalLink === 'all' || (habit.journalLink === 'journal' && kind === 'journal')) logRecord(data, { habitId: habit.id, date: entry.date, journalId: entry.id }, clock);
  }
  return entry;
}

export function deleteJournal(data: AppData, id: string, clock: Clock): void {
  data.journal = data.journal.filter((j) => j.id !== id);
  bury(data, id, clock);
  // Deleting an entry takes back the check marks it made.
  for (const rec of data.records.filter((r) => r.journalId === id)) deleteRecord(data, rec.id, clock);
}

/** Replaces a habit's reminders with the edited list. */
export function setReminders(data: AppData, habitId: string, reminders: Reminder[], clock: Clock): void {
  const keep = new Set(reminders.map((r) => r.id));
  for (const old of data.reminders) if (old.habitId === habitId && !keep.has(old.id)) bury(data, old.id, clock);
  data.reminders = [...data.reminders.filter((r) => r.habitId !== habitId), ...reminders];
}

/** The smallest unit from a number and what it counts; both are optional. */
export function makeMinimum(amount: number | null, unit: string, countsAsComplete: boolean): Habit['minimum'] {
  const what = unit.trim();
  if (amount === null && !what) return null;
  const label = [amount === null ? '' : String(amount), what].filter(Boolean).join(' ');
  return { label, countsAsComplete, ...(amount === null ? {} : { amount }), ...(what ? { unit: what } : {}) };
}

// ---- To-do lists ----

const nextOrder = (list: { order: number }[]) => list.reduce((max, x) => Math.max(max, x.order), -1) + 1;

/** The first habit color no list uses yet, or the next one in turn when all are taken. */
export function nextListColor(data: AppData): string {
  const used = new Set(visibleTodoLists(data).map((l) => l.color));
  return SOFT_COLORS.find((c) => !used.has(c)) ?? SOFT_COLORS[data.todoLists.length % SOFT_COLORS.length];
}

export function createTodoList(data: AppData, name: string, clock: Clock, color?: string): TodoList {
  const list: TodoList = { id: newId(), name: name.trim() || 'To-do', color: color || nextListColor(data), archived: false, order: nextOrder(data.todoLists), createdAt: clock.now, updatedAt: clock.now };
  data.todoLists.push(list);
  return list;
}

export function updateTodoList(data: AppData, id: string, patch: { name?: string; color?: string }, clock: Clock): void {
  const list = data.todoLists.find((l) => l.id === id);
  if (!list) return;
  const name = patch.name?.trim();
  if (name && name !== list.name) Object.assign(list, { name, updatedAt: clock.now });
  if (patch.color && patch.color !== list.color) Object.assign(list, { color: patch.color, updatedAt: clock.now });
}

/** The lists people see: everything but deleted lists kept for Look back. */
export function visibleTodoLists(data: AppData): TodoList[] {
  return data.todoLists.filter((l) => !l.archived).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/**
 * Deletes a list and unlinks it from habits; records it already made are kept. A list with ticked-off
 * to-dos is archived instead (hidden everywhere but Look back) and keeps only those; its open ones go.
 */
export function deleteTodoList(data: AppData, id: string, clock: Clock): void {
  for (const habit of data.habits) {
    if (habit.todoListIds.includes(id)) Object.assign(habit, { todoListIds: habit.todoListIds.filter((x) => x !== id), updatedAt: clock.now });
  }
  const list = data.todoLists.find((l) => l.id === id);
  if (list && data.todos.some((t) => t.listId === id && t.done)) {
    for (const item of data.todos) {
      if (item.listId !== id) continue;
      if (item.done) Object.assign(item, { cleared: true, starred: false, updatedAt: clock.now });
      else bury(data, item.id, clock);
    }
    data.todos = data.todos.filter((t) => t.listId !== id || t.done);
    Object.assign(list, { archived: true, updatedAt: clock.now });
    return;
  }
  for (const item of data.todos) if (item.listId === id) bury(data, item.id, clock);
  data.todos = data.todos.filter((t) => t.listId !== id);
  if (data.todoLists.some((l) => l.id === id)) bury(data, id, clock);
  data.todoLists = data.todoLists.filter((l) => l.id !== id);
}

export function addTodo(data: AppData, listId: string, text: string, clock: Clock): TodoItem {
  const item: TodoItem = { id: newId(), listId, text: text.trim(), done: false, doneAt: null, starred: false, cleared: false, order: nextOrder(data.todos.filter((t) => t.listId === listId)), createdAt: clock.now, updatedAt: clock.now };
  data.todos.push(item);
  return item;
}

export function updateTodo(data: AppData, id: string, patch: { text?: string; done?: boolean }, clock: Clock): void {
  const item = data.todos.find((t) => t.id === id);
  if (!item) return;
  if (patch.text !== undefined && patch.text.trim() !== item.text) Object.assign(item, { text: patch.text.trim(), updatedAt: clock.now });
  if (patch.done !== undefined && patch.done !== item.done) {
    // Ticking a to-do off also frees its star.
    Object.assign(item, { done: patch.done, doneAt: patch.done ? clock.now : null, updatedAt: clock.now, ...(patch.done ? { starred: false } : { cleared: false }) });
    if (patch.done) {
      // Ticking off an item completes today for every active habit linked to its list.
      for (const habit of data.habits) {
        if (habit.status === 'active' && habit.todoListIds.includes(item.listId)) logRecord(data, { habitId: habit.id, date: clock.today, todoId: item.id }, clock);
      }
    } else {
      // Unticking it takes back exactly the records it made, so other check marks that day stay.
      for (const rec of data.records.filter((r) => r.todoId === item.id)) deleteRecord(data, rec.id, clock);
    }
  }
}

export const MAX_STARRED = 5;

/** Open, starred to-dos across all lists, in the order they were starred. */
export function starredTodos(data: AppData): TodoItem[] {
  return data.todos.filter((t) => t.starred && !t.done);
}

/**
 * Stars or unstars a to-do. At most five open to-dos are starred at once, across all lists; returns false
 * (and changes nothing) when starring would go past that, or when the to-do is done. A newly starred to-do
 * goes to the end of the starred list; `keepPlace` (for undo) leaves it where it was.
 */
export function setTodoStar(data: AppData, id: string, starred: boolean, clock: Clock, keepPlace = false): boolean {
  const item = data.todos.find((t) => t.id === id);
  if (!item) return false;
  if (item.starred === starred) return true;
  if (starred && (item.done || starredTodos(data).length >= MAX_STARRED)) return false;
  // Moving to the end keeps the starred list in the order things were starred.
  if (starred && !keepPlace) data.todos = [...data.todos.filter((t) => t.id !== id), item];
  Object.assign(item, { starred, updatedAt: clock.now });
  return true;
}

/** Clears a list's ticked-off to-dos from view. They are kept, hidden, so Look back still counts them. */
export function clearDone(data: AppData, listId: string, clock: Clock): void {
  for (const item of data.todos) {
    if (item.listId === listId && item.done && !item.cleared) Object.assign(item, { cleared: true, updatedAt: clock.now });
  }
}

export function deleteTodo(data: AppData, id: string, clock: Clock): void {
  const before = data.todos.length;
  data.todos = data.todos.filter((t) => t.id !== id);
  if (data.todos.length !== before) bury(data, id, clock);
}

// ---- Goals for the year ----

export interface GoalInput {
  title: string;
  color: string;
  kind: YearGoalKind;
  habitId?: string | null;
  todoListId?: string | null;
  target?: number | null;
  unit?: string;
  /** Step texts, in order. Existing steps are matched by text so their ticks are kept. */
  steps?: string[];
}

function applyGoal(goal: YearGoal, input: GoalInput): void {
  const uses = (kinds: YearGoalKind[]) => kinds.includes(input.kind);
  goal.title = input.title;
  goal.color = input.color;
  goal.kind = input.kind;
  goal.habitId = uses(['habit', 'habitShare']) ? input.habitId ?? null : null;
  goal.todoListId = uses(['todo']) ? input.todoListId ?? null : null;
  goal.target = uses(['habit', 'habitShare', 'todo', 'count']) ? input.target ?? null : null;
  goal.unit = input.kind === 'count' ? (input.unit ?? '').trim() : '';
  if (input.kind === 'steps') {
    const old = [...goal.steps];
    goal.steps = (input.steps ?? [])
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text): GoalStep => {
        const i = old.findIndex((s) => s.text === text);
        return i >= 0 ? old.splice(i, 1)[0] : { id: newId(), text, doneOn: null };
      });
  }
}

export function createGoal(data: AppData, year: number, input: GoalInput, clock: Clock): YearGoal {
  const goal: YearGoal = {
    id: newId(),
    year,
    title: '',
    color: '',
    order: data.goals.filter((g) => g.year === year).reduce((max, g) => Math.max(max, g.order), -1) + 1,
    kind: input.kind,
    habitId: null,
    todoListId: null,
    target: null,
    unit: '',
    log: [],
    steps: [],
    createdAt: clock.now,
    updatedAt: clock.now,
  };
  applyGoal(goal, input);
  data.goals.push(goal);
  return goal;
}

/** Edits a goal. Its +1s and ticked steps are kept even if the way it is tracked changes. */
export function updateGoal(data: AppData, id: string, input: GoalInput, clock: Clock): void {
  const goal = data.goals.find((g) => g.id === id);
  if (!goal) return;
  applyGoal(goal, input);
  goal.updatedAt = clock.now;
}

export function deleteGoal(data: AppData, id: string, clock: Clock): void {
  const before = data.goals.length;
  data.goals = data.goals.filter((g) => g.id !== id);
  if (data.goals.length !== before) bury(data, id, clock);
}

/** +1 (or -1, which takes back the latest) on a number goal. */
export function bumpGoal(data: AppData, id: string, by: 1 | -1, clock: Clock): void {
  const goal = data.goals.find((g) => g.id === id);
  if (!goal) return;
  if (by === 1) goal.log = [...goal.log, clock.today];
  else if (goal.log.length) {
    const sorted = [...goal.log].sort();
    sorted.pop();
    goal.log = sorted;
  } else return;
  goal.updatedAt = clock.now;
}

export function toggleGoalStep(data: AppData, goalId: string, stepId: string, clock: Clock): void {
  const goal = data.goals.find((g) => g.id === goalId);
  const step = goal?.steps.find((s) => s.id === stepId);
  if (!goal || !step) return;
  step.doneOn = step.doneOn ? null : clock.today;
  goal.updatedAt = clock.now;
}
