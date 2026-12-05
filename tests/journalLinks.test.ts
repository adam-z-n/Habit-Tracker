import { describe, expect, it } from 'vitest';
import { makeBackup, tables } from '../src/core/exporter';
import { checkBackup } from '../src/core/importer';
import { createHabit, deleteJournal, logRecord, saveJournal } from '../src/core/ops';
import { buildIndex, dayStatus } from '../src/core/stats';
import type { AppData, Habit } from '../src/core/types';
import { clockAt, freshData } from './helpers';

const c = clockAt('2026-12-05');

function setup() {
  const data = freshData();
  const journalOnly = createHabit(data, { name: 'Journal', journalLink: 'journal' }, c);
  const anyWriting = createHabit(data, { name: 'Write something', journalLink: 'all' }, c);
  const plain = createHabit(data, { name: 'Read' }, c);
  const done = (h: Habit, day = '2026-12-05') => dayStatus(h, buildIndex(data.records), day) !== 'none';
  return { data, journalOnly, anyWriting, plain, done };
}

const entry = (data: AppData, kind: 'journal' | 'note', habitIds: string[] = [], date = '2026-12-05') => saveJournal(data, { kind, date, text: 'Some words', mood: null, habitIds }, c);

describe('habits completed by writing', () => {
  it('a journal entry completes both linked habits for its day', () => {
    const { data, journalOnly, anyWriting, plain, done } = setup();
    entry(data, 'journal');
    expect([done(journalOnly), done(anyWriting), done(plain)]).toEqual([true, true, false]);
  });

  it('a note on a habit completes only the habit linked to all writing', () => {
    const { data, journalOnly, anyWriting, plain, done } = setup();
    entry(data, 'note', [plain.id]);
    expect([done(journalOnly), done(anyWriting), done(plain)]).toEqual([false, true, false]);
  });

  it('an entry written for an earlier day completes that day', () => {
    const { data, journalOnly, done } = setup();
    entry(data, 'journal', [], '2026-12-03');
    expect([done(journalOnly, '2026-12-03'), done(journalOnly)]).toEqual([true, false]);
  });

  it('moving an entry to another day moves its check marks', () => {
    const { data, journalOnly, done } = setup();
    const e = entry(data, 'journal');
    saveJournal(data, { id: e.id, kind: 'journal', date: '2026-12-04', text: 'Moved', mood: null, habitIds: [] }, clockAt('2026-12-05', '10:00'));
    expect([done(journalOnly, '2026-12-04'), done(journalOnly)]).toEqual([true, false]);
    expect(data.records.filter((r) => r.journalId === e.id)).toHaveLength(2);
  });

  it('editing an entry does not add a second check mark', () => {
    const { data } = setup();
    const e = entry(data, 'journal');
    saveJournal(data, { id: e.id, kind: 'journal', date: e.date, text: 'Edited', mood: null, habitIds: [] }, c);
    expect(data.records).toHaveLength(2); // one each for the two linked habits
  });

  it('deleting an entry takes back its check marks and leaves others', () => {
    const { data, journalOnly, done } = setup();
    const first = entry(data, 'journal');
    deleteJournal(data, first.id, c);
    expect(done(journalOnly)).toBe(false);
    entry(data, 'journal');
    const third = entry(data, 'journal');
    logRecord(data, { habitId: journalOnly.id }, c); // also ticked on the Habits screen
    deleteJournal(data, third.id, c);
    expect(done(journalOnly)).toBe(true);
    expect(data.records.filter((r) => r.habitId === journalOnly.id)).toHaveLength(2);
  });

  it('leaves paused habits alone', () => {
    const { data, journalOnly } = setup();
    journalOnly.status = 'paused';
    entry(data, 'journal');
    expect(data.records.some((r) => r.habitId === journalOnly.id)).toBe(false);
  });

  it('exports the link, and upgrades older habits to not linked', () => {
    const { data, journalOnly } = setup();
    const e = entry(data, 'journal');
    const all = tables(data);
    const habits = all.find((t) => t.name === 'habits')!;
    expect(habits.rows.find((r) => r[0] === journalOnly.id)![habits.header.indexOf('journal_link')]).toBe('journal');
    const records = all.find((t) => t.name === 'activity_records')!;
    expect(records.rows[0][records.header.indexOf('journal_id')]).toBe(e.id);

    const old = structuredClone(data) as unknown as { schemaVersion: number; habits: { journalLink?: string }[] };
    old.schemaVersion = 5;
    for (const h of old.habits) delete h.journalLink;
    const up = checkBackup(JSON.stringify({ ...makeBackup(data, 'now', '0.5.0', 'UTC'), data: old })).backup!.data;
    expect(up.habits.map((h) => h.journalLink)).toEqual(['off', 'off', 'off']);
  });
});
