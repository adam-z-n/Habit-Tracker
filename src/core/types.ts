// The data model. Everything the app stores is plain JSON in this shape; see docs/DATA_FORMAT.md.

/** A local calendar day, `YYYY-MM-DD`. */
export type Day = string;

export const SCHEMA_VERSION = 8;

export type Frequency =
  | { type: 'daily' }
  /** Specific days of the week; 0 is Sunday. */
  | { type: 'weekdays'; days: number[] }
  | { type: 'perWeek'; times: number }
  | { type: 'perMonth'; times: number }
  /** Every N days, counted from the habit's start date. */
  | { type: 'interval'; every: number };

/** A daily amount to reach, summed over one measurement field. */
export interface Target {
  fieldId: string;
  amount: number;
}

/** One version of a habit's goal. Editing a goal adds a version, so past days keep the goal they had. */
export interface Goal {
  from: Day;
  frequency: Frequency;
  target: Target | null;
}

export interface FieldDef {
  id: string;
  name: string;
  kind: 'number' | 'choice' | 'text';
  unit?: string;
  /** Decimal places for number fields. */
  precision?: number;
  options?: string[];
  required?: boolean;
  /** Removed fields are kept, hidden, so old records still have a name for their values. */
  archived?: boolean;
}

export interface Minimum {
  /** How the smallest unit reads, e.g. "1 page". Kept in step with `amount` and `unit`. */
  label: string;
  /** When true, doing the smallest unit counts as completing the habit. */
  countsAsComplete: boolean;
  /** The number part of the smallest unit, if one was given (schema 3). */
  amount?: number;
  /** What the number counts, e.g. "page" or "minutes" (schema 3). */
  unit?: string;
}

export type HabitStatus = 'active' | 'paused' | 'archived';

export type JournalLink = 'off' | 'journal' | 'all';

export interface Habit {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  category: string;
  startDate: Day;
  status: HabitStatus;
  order: number;
  goals: Goal[];
  minimum: Minimum | null;
  fields: FieldDef[];
  /** To-do lists whose items complete this habit for the day they are ticked off (schema 5). */
  todoListIds: string[];
  /**
   * Whether writing completes this habit for the entry's day (schema 6): `journal` for general journal
   * entries, `all` for those and notes on any habit, `off` for neither.
   */
  journalLink: JournalLink;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityType {
  id: string;
  habitId: string;
  name: string;
  icon: string;
  color?: string;
  /** Which of the habit's fields this activity uses; null means all of them. */
  fieldIds: string[] | null;
  /** Values filled in when the activity is logged with one tap. */
  defaults: Record<string, number | string>;
  order: number;
  /** Removed activity types are kept, hidden, so history stays intact. */
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RecordValue {
  fieldId: string;
  value: number | string;
  /** The unit the value was recorded in. */
  unit?: string;
}

export interface ActivityRecord {
  id: string;
  habitId: string;
  /** null for a plain check-off with no activity chosen. */
  activityTypeId: string | null;
  date: Day;
  /** Local time `HH:MM`, if known. */
  time: string | null;
  /** IANA time zone the record was made in. */
  tz: string;
  /** `min` marks a smallest-unit effort. */
  level: 'full' | 'min';
  values: RecordValue[];
  note: string;
  /** The to-do whose ticking off made this record, if any; unticking it removes the record (schema 5). */
  todoId?: string;
  /** The journal entry or note whose saving made this record, if any; deleting it removes the record (schema 6). */
  journalId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface JournalEntry {
  id: string;
  /** A general journal entry, or a note about one habit (then `habitIds` holds that habit). */
  kind: 'journal' | 'note';
  date: Day;
  text: string;
  /** 1 (rough) to 5 (great). */
  mood: number | null;
  habitIds: string[];
  /** The month (`YYYY-MM`) a monthly goal check-in is for; null for ordinary entries (schema 8). */
  checkin: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Reminder {
  id: string;
  habitId: string;
  time: string;
  days: number[];
  text: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A named to-do list (schema 3). */
export interface TodoList {
  id: string;
  name: string;
  /** One of the habit colors (schema 4). */
  color: string;
  /** A deleted list whose ticked-off to-dos are kept for Look back; hidden everywhere else (schema 7). */
  archived: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface TodoItem {
  id: string;
  listId: string;
  text: string;
  done: boolean;
  /** When it was ticked off; null while open. */
  doneAt: string | null;
  /** Starred to-dos (at most five open ones across all lists) show at the top of the To-do screen (schema 6). */
  starred: boolean;
  /** Ticked off and then cleared from its list: hidden, but kept for Look back (schema 7). */
  cleared: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * How a goal for the year is tracked (schema 8). Progress is always worked out from the data, never stored:
 * `habit` counts the days a habit was done; `habitShare` is the share of days it was done; `todo` counts
 * to-dos ticked off in a list; `count` is a number raised with +1; `steps` are milestones ticked off;
 * `checkin` has no number, only the monthly check-in.
 */
export type YearGoalKind = 'habit' | 'habitShare' | 'todo' | 'count' | 'steps' | 'checkin';

export interface GoalStep {
  id: string;
  text: string;
  /** The day it was ticked off; null while open. */
  doneOn: Day | null;
}

/** A goal for one calendar year (schema 8). */
export interface YearGoal {
  id: string;
  year: number;
  title: string;
  color: string;
  order: number;
  kind: YearGoalKind;
  /** For `habit` and `habitShare`. */
  habitId: string | null;
  /** For `todo`. */
  todoListId: string | null;
  /** Times (`habit`), percent of days (`habitShare`), to-dos (`todo`) or the number (`count`); null otherwise. */
  target: number | null;
  /** What a `count` goal counts, e.g. "books". */
  unit: string;
  /** For `count`: the day of each +1. */
  log: Day[];
  /** For `steps`. */
  steps: GoalStep[];
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  theme: 'auto' | 'light' | 'dark';
  accent: string;
  weekStart: 0 | 1;
  distanceUnit: 'mi' | 'km';
  timeFormat: '12h' | '24h';
  detail: 'compact' | 'detailed';
  updatedAt: string;
}

/** Remembers a deletion so that merging an older backup does not bring the item back. */
export interface Tombstone {
  id: string;
  at: string;
}

export interface AppData {
  schemaVersion: number;
  habits: Habit[];
  activityTypes: ActivityType[];
  records: ActivityRecord[];
  journal: JournalEntry[];
  reminders: Reminder[];
  todoLists: TodoList[];
  todos: TodoItem[];
  /** Goals for the year (schema 8). */
  goals: YearGoal[];
  settings: Settings;
  deleted: Tombstone[];
}

export function defaultSettings(now: string): Settings {
  return {
    theme: 'auto',
    accent: '#2f6f5e',
    weekStart: 1,
    distanceUnit: 'mi',
    timeFormat: '12h',
    detail: 'detailed',
    updatedAt: now,
  };
}

export function emptyData(now: string): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    habits: [],
    activityTypes: [],
    records: [],
    journal: [],
    reminders: [],
    todoLists: [],
    todos: [],
    goals: [],
    settings: defaultSettings(now),
    deleted: [],
  };
}
