import { useEffect, useState } from 'preact/hooks';
import { diffDays, formatDay, MONTH_LONG } from '../core/dates';
import { checkinDue, checkinHistory, checkinTemplate, goalPace, goalProgress, goalsFor, goalYears, lastCheckin, paceMark, PACE_WORDS, yearTo, type Progress } from '../core/goals';
import { SOFT_COLORS } from '../core/importer';
import { bumpGoal, createGoal, deleteGoal, toggleGoalStep, updateGoal, visibleTodoLists, type GoalInput } from '../core/ops';
import type { AppData, Day, YearGoal, YearGoalKind } from '../core/types';
import { CHECK, ColorPicker, Icon, PLUS, Segmented, TitleMenu, type MenuItem } from './common';
import { openJournalEditor } from './journal';
import { LookBack } from './lookback';
import { confirmSheet, openSheet } from './sheet';
import { clock, mutate, useData } from './store';

// The Year tab: goals for the year, and Look back. A goal is a soft card with a bar filling up through the
// year and a thin mark where a steady pace would be by now; a monthly check-in asks for a few words on each.

type Mode = 'goals' | 'back';

// Kept while the app is open, so coming back to the tab shows the same place.
let lastMode: Mode = 'goals';
let lastYear: number | null = null;

export function YearScreen(props: { today: Day }) {
  const { data } = useData();
  const thisYear = Number(props.today.slice(0, 4));
  const [mode, setModeState] = useState<Mode>(lastMode);
  const [year, setYearState] = useState<number>(lastYear ?? thisYear);
  const setMode = (m: Mode) => {
    lastMode = m;
    setModeState(m);
  };
  const setYear = (y: number) => {
    lastYear = y;
    setYearState(y);
  };
  const years: MenuItem[] = goalYears(data, props.today).map((y) => ({ key: String(y), label: String(y), on: y === year, run: () => setYear(y) }));

  return (
    <div class="screen calm">
      <header class="calm-top">
        {mode === 'goals' ? <TitleMenu title={String(year)} items={years} label="Choose a year" /> : <h1 class="calm-title">Look back</h1>}
        {mode === 'goals' && (
          <button class="plain-btn" aria-label={`New goal for ${year}`} onClick={() => openGoalEditor(null, year)}>
            <Icon d={PLUS} size={26} />
          </button>
        )}
      </header>
      <div class="year-switch">
        <Segmented
          value={mode}
          label="Show"
          onChange={setMode}
          options={[
            { value: 'goals', label: 'Goals' },
            { value: 'back', label: 'Look back' },
          ]}
        />
      </div>
      {mode === 'goals' ? <Goals year={year} today={props.today} /> : <LookBack today={props.today} />}
    </div>
  );
}

function Goals(props: { year: number; today: Day }) {
  const { data, index } = useData();
  const goals = goalsFor(data, props.year);
  const thisYear = Number(props.today.slice(0, 4));
  const due = checkinDue(data, props.today);
  const dayOfYear = diffDays(`${thisYear}-01-01`, props.today) + 1;
  const daysInYear = diffDays(`${thisYear}-01-01`, yearTo(thisYear)) + 1;
  return (
    <>
      {due && Number(due.month.slice(0, 4)) === props.year && (
        <button class="checkin-card" onClick={() => openJournalEditor(null, props.today, { kind: 'journal', text: checkinTemplate(data, due.month), checkin: due.month })}>
          <span>
            <b>{due.name} check-in</b>
            <span>A few words on each of your goals.</span>
          </span>
          <span class="go">Write</span>
        </button>
      )}
      {props.year === thisYear && goals.length > 0 && (
        <div class="year-line">
          <span>{formatDay(props.today, String(thisYear))}</span>
          <span class="year-track" aria-hidden="true">
            <i style={{ width: `${(dayOfYear / daysInYear) * 100}%` }} />
          </span>
          <span>
            day {dayOfYear} of {daysInYear}
          </span>
        </div>
      )}
      {goals.length ? (
        <div class="goals">
          {goals.map((g) => (
            <GoalCard key={g.id} goal={g} progress={goalProgress(data, index, g, props.today, props.today)} today={props.today} />
          ))}
        </div>
      ) : (
        <div class="goals-empty">
          <p class="calm-empty">{props.year < thisYear ? `No goals for ${props.year}.` : `What would you like ${props.year} to hold? Add a goal with +.`}</p>
          {props.year >= thisYear && (
            <button class="btn" onClick={() => openGoalEditor(null, props.year)}>
              Add a goal
            </button>
          )}
        </div>
      )}
    </>
  );
}

/** The line under a goal's title: what it counts and how far along it is. */
function describe(data: AppData, goal: YearGoal, p: Progress): string {
  const habit = data.habits.find((h) => h.id === goal.habitId)?.name ?? 'Habit deleted';
  switch (goal.kind) {
    case 'habit':
      return `${habit} · ${p.value} of ${p.target} ${p.target === 1 ? 'time' : 'times'}`;
    case 'habitShare':
      return p.value === null ? `${habit} · aiming for ${p.target}% of days` : `${habit} · ${p.value}% of days so far`;
    case 'todo': {
      const list = data.todoLists.find((l) => l.id === goal.todoListId);
      return `${list && !list.archived ? list.name : 'List deleted'} · ${p.value} of ${p.target} done`;
    }
    case 'count':
      return `${p.value} of ${p.target}${goal.unit ? ` ${goal.unit}` : ''}`;
    case 'steps':
      return `${p.value} of ${p.target} ${p.target === 1 ? 'step' : 'steps'}`;
    case 'checkin':
      return 'Monthly check-in';
  }
}

function GoalCard(props: { goal: YearGoal; progress: Progress; today: Day }) {
  const { data } = useData();
  const { goal, progress: p } = props;
  const pace = goalPace(goal, p, props.today);
  const mark = paceMark(goal, props.today);
  const canBump = goal.kind === 'count' && goal.year === Number(props.today.slice(0, 4));
  const said = goal.kind === 'checkin' ? lastCheckin(data, goal) : null;
  return (
    <div class="goal" style={{ '--c': goal.color }}>
      <button class="goal-open" aria-label={`${goal.title}: ${describe(data, goal, p)}${pace ? `, ${PACE_WORDS[pace]}` : ''}`} onClick={() => openGoalSheet(goal.id, goal.title)} />
      <div class="goal-top">
        <div>
          <div class="goal-title">{goal.title}</div>
          <div class="goal-sub">{describe(data, goal, p)}</div>
        </div>
        {canBump ? (
          <button class="plus1" aria-label={`Add 1 to ${goal.title}`} onClick={() => mutate((d, c) => bumpGoal(d, goal.id, 1, c))}>
            +1
          </button>
        ) : (
          pace && <span class={`pace ${pace}`}>{PACE_WORDS[pace]}</span>
        )}
      </div>
      {goal.kind === 'steps' ? (
        <div class="goal-steps" aria-hidden="true">
          {goal.steps.map((s) => (
            <i key={s.id} class={s.doneOn ? 'on' : ''} />
          ))}
        </div>
      ) : goal.kind === 'checkin' ? (
        <p class={`goal-quote${said ? '' : ' empty'}`}>{said ? `“${said.text}”` : 'A few words on this in each monthly check-in.'}</p>
      ) : (
        <div class="goal-track" aria-hidden="true">
          <i class="fill" style={{ width: `${(p.fraction ?? 0) * 100}%` }} />
          {mark !== null && <i class="mark" style={{ left: `${mark * 100}%` }} />}
        </div>
      )}
      {canBump && pace && <div class="goal-sub goal-pace">{PACE_WORDS[pace]}</div>}
    </div>
  );
}

// ---- A goal up close: +1 and -1, steps to tick, past check-ins ----

export function openGoalSheet(id: string, title: string): void {
  openSheet(title, (close) => <GoalSheet id={id} close={close} />, { tall: true });
}

function GoalSheet(props: { id: string; close: () => void }) {
  const { data, index } = useData();
  const goal = data.goals.find((g) => g.id === props.id);
  // Deleted from the editor on top: this sheet goes too.
  useEffect(() => {
    if (!goal) props.close();
  }, [goal]);
  if (!goal) return null;
  const today = clock().today;
  const p = goalProgress(data, index, goal, today, today);
  const pace = goalPace(goal, p, today);
  const history = checkinHistory(data, goal);
  const habit = data.habits.find((h) => h.id === goal.habitId);
  const list = data.todoLists.find((l) => l.id === goal.todoListId);
  const how: Record<YearGoalKind, string> = {
    habit: `Counts each day you check off ${habit?.name ?? 'the habit'} in ${goal.year}.`,
    habitShare: `The share of days you checked off ${habit?.name ?? 'the habit'} in ${goal.year}, aiming for ${goal.target}%.`,
    todo: `Counts the to-dos you tick off on ${list?.name ?? 'the list'} in ${goal.year}.`,
    count: 'Add 1 as you go.',
    steps: 'Tick off each step as you get there.',
    checkin: 'No number to reach: write a few words on it in each monthly check-in.',
  };
  return (
    <div class="stack goal-sheet" style={{ '--c': goal.color }}>
      <div>
        <p class="muted">
          {describe(data, goal, p)}
          {pace ? ` · ${PACE_WORDS[pace]}` : ''}
        </p>
      </div>
      {goal.kind === 'count' && (
        <div class="bump-row">
          <button class="btn" disabled={!goal.log.length} onClick={() => mutate((d, c) => bumpGoal(d, goal.id, -1, c))} aria-label="Take 1 away">
            −1
          </button>
          <button class="btn primary" onClick={() => mutate((d, c) => bumpGoal(d, goal.id, 1, c))}>
            +1
          </button>
        </div>
      )}
      {goal.kind === 'steps' && (
        <ul class="step-list">
          {goal.steps.map((s) => (
            <li key={s.id}>
              <button class={`step${s.doneOn ? ' done' : ''}`} aria-pressed={!!s.doneOn} onClick={() => mutate((d, c) => toggleGoalStep(d, goal.id, s.id, c))}>
                <span class="step-check">{s.doneOn && <Icon d={CHECK} size={16} width={2.2} />}</span>
                <span class="grow">{s.text}</span>
                {s.doneOn && <span class="muted small">{formatDay(s.doneOn, String(goal.year))}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p class="muted small">{how[goal.kind]}</p>
      {history.length > 0 && (
        <section class="stack">
          <span class="ed-label">Check-ins</span>
          <ul class="checkin-list">
            {history.map((h) => (
              <li key={h.entry.id}>
                <button class="jrow" onClick={() => openJournalEditor(h.entry, today)}>
                  <span class="jdate">{MONTH_LONG[Number(h.month.slice(5)) - 1]}</span>
                  <span class="jtext">{h.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button class="btn" onClick={() => openGoalEditor(goal.id, goal.year)}>
        Edit goal
      </button>
    </div>
  );
}

// ---- Adding and editing a goal ----

type Way = 'habit' | 'todo' | 'count' | 'steps' | 'checkin';

const WAYS: { value: Way; label: string; hint: string }[] = [
  { value: 'habit', label: 'A habit', hint: 'Counts the check marks on a habit you already track, or the share of days it was done.' },
  { value: 'todo', label: 'A to-do list', hint: 'Counts the to-dos you tick off on a list.' },
  { value: 'count', label: 'A number', hint: 'A number you raise with +1 as you go: books, trips, visits.' },
  { value: 'steps', label: 'Steps', hint: 'A few milestones to tick off along the way.' },
  { value: 'checkin', label: 'Check-ins only', hint: 'No number: a few words on it in each monthly check-in.' },
];

interface Draft {
  title: string;
  color: string;
  colorChosen: boolean;
  way: Way;
  share: boolean;
  habitId: string | null;
  todoListId: string | null;
  target: string;
  unit: string;
  steps: string;
}

function draftOf(goal: YearGoal | null, data: AppData, year: number): Draft {
  const used = new Set(goalsFor(data, year).map((g) => g.color));
  return {
    title: goal?.title ?? '',
    color: goal?.color ?? SOFT_COLORS.find((c) => !used.has(c)) ?? SOFT_COLORS[0],
    colorChosen: !!goal,
    way: goal ? (goal.kind === 'habitShare' ? 'habit' : goal.kind) : 'habit',
    share: goal?.kind === 'habitShare',
    habitId: goal?.habitId ?? null,
    todoListId: goal?.todoListId ?? null,
    target: goal?.target === null || goal?.target === undefined ? '' : String(goal.target),
    unit: goal?.unit ?? '',
    steps: goal?.steps.map((s) => s.text).join('\n') ?? '',
  };
}

export function openGoalEditor(id: string | null, year: number): void {
  openSheet(id ? 'Edit goal' : `New goal for ${year}`, (close) => <GoalEditor id={id} year={year} close={close} />, { tall: true });
}

function GoalEditor(props: { id: string | null; year: number; close: () => void }) {
  const { data } = useData();
  const goal = props.id ? data.goals.find((g) => g.id === props.id) ?? null : null;
  const [d, setD] = useState<Draft>(() => draftOf(goal, data, props.year));
  const [error, setError] = useState('');
  const set = (patch: Partial<Draft>) => setD((old) => ({ ...old, ...patch }));
  const habits = data.habits.filter((h) => h.status !== 'archived' || h.id === d.habitId).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const lists = visibleTodoLists(data);
  const way = WAYS.find((w) => w.value === d.way)!;

  const save = () => {
    const title = d.title.trim();
    if (!title) return setError('Give the goal a name.');
    const target = Number(d.target);
    const needsTarget = d.way === 'habit' || d.way === 'todo' || d.way === 'count';
    if (d.way === 'habit' && !d.habitId) return setError('Pick the habit to count.');
    if (d.way === 'todo' && !d.todoListId) return setError('Pick the list to count.');
    if (needsTarget && !(Number.isFinite(target) && target > 0)) return setError('The target should be a number above zero.');
    if (d.way === 'habit' && d.share && target > 100) return setError('A share of days goes up to 100%.');
    const steps = d.steps.split('\n').map((s) => s.trim()).filter(Boolean);
    if (d.way === 'steps' && !steps.length) return setError('Add at least one step, one per line.');
    const kind: YearGoalKind = d.way === 'habit' && d.share ? 'habitShare' : d.way;
    const input: GoalInput = { title, color: d.color, kind, habitId: d.habitId, todoListId: d.todoListId, target: needsTarget ? Math.round(target) : null, unit: d.unit, steps };
    mutate((data, c) => {
      if (props.id) updateGoal(data, props.id, input, c);
      else createGoal(data, props.year, input, c);
    });
    props.close();
  };

  const pickColor = (color: string | undefined) => !d.colorChosen && color && SOFT_COLORS.includes(color) && { color };

  return (
    <div class="stack editor" style={{ '--c': d.color }}>
      <section class="ed-group">
        <label class="ed-label" for="goal-title">
          What do you want to do{props.year === Number(clock().today.slice(0, 4)) ? ' this year' : ` in ${props.year}`}?
        </label>
        <input id="goal-title" class="input name" placeholder="Run 150 times, read 24 books…" value={d.title} onInput={(e) => set({ title: (e.target as HTMLInputElement).value })} />
      </section>

      <section class="ed-group">
        <span class="ed-label" id="goal-way">
          How will you track it?
        </span>
        <div class="chips" role="group" aria-labelledby="goal-way">
          {WAYS.map((w) => (
            <button key={w.value} type="button" class={`chip way${d.way === w.value ? ' on' : ''}`} aria-pressed={d.way === w.value} onClick={() => set({ way: w.value })}>
              {w.label}
            </button>
          ))}
        </div>
        <p class="muted small">{way.hint}</p>
      </section>

      {d.way === 'habit' && (
        <section class="ed-group">
          <span class="ed-label">Which habit?</span>
          {habits.length ? (
            <div class="chips">
              {habits.map((h) => (
                <button key={h.id} type="button" class={`chip ed-list${d.habitId === h.id ? ' on' : ''}`} style={{ '--lc': h.color }} aria-pressed={d.habitId === h.id} onClick={() => set({ habitId: h.id, ...pickColor(h.color) })}>
                  <span class="dot" style={{ background: h.color }} />
                  {h.name}
                </button>
              ))}
            </div>
          ) : (
            <p class="muted small">No habits yet. Add one on the Habits screen first.</p>
          )}
          <Segmented
            value={d.share ? 'share' : 'times'}
            label="Count"
            onChange={(v) => set({ share: v === 'share', target: '' })}
            options={[
              { value: 'times', label: 'Number of times' },
              { value: 'share', label: 'Share of days' },
            ]}
          />
          <div class="ed-inline">
            <input class="input count" type="number" inputMode="numeric" min="1" max={d.share ? 100 : undefined} placeholder={d.share ? '80' : '150'} aria-label={d.share ? 'Percent of days' : 'Times'} value={d.target} onInput={(e) => set({ target: (e.target as HTMLInputElement).value })} />
            <span>{d.share ? '% of days' : `times in ${props.year}`}</span>
          </div>
        </section>
      )}

      {d.way === 'todo' && (
        <section class="ed-group">
          <span class="ed-label">Which list?</span>
          {lists.length ? (
            <div class="chips">
              {lists.map((l) => (
                <button key={l.id} type="button" class={`chip ed-list${d.todoListId === l.id ? ' on' : ''}`} style={{ '--lc': l.color }} aria-pressed={d.todoListId === l.id} onClick={() => set({ todoListId: l.id, ...pickColor(l.color) })}>
                  <span class="dot" style={{ background: l.color }} />
                  {l.name}
                </button>
              ))}
            </div>
          ) : (
            <p class="muted small">No lists yet. Make one in To-do first.</p>
          )}
          <div class="ed-inline">
            <input class="input count" type="number" inputMode="numeric" min="1" placeholder="12" aria-label="To-dos" value={d.target} onInput={(e) => set({ target: (e.target as HTMLInputElement).value })} />
            <span>to-dos in {props.year}</span>
          </div>
        </section>
      )}

      {d.way === 'count' && (
        <section class="ed-group">
          <span class="ed-label">How many?</span>
          <div class="ed-inline">
            <input class="input count" type="number" inputMode="numeric" min="1" placeholder="24" aria-label="Target" value={d.target} onInput={(e) => set({ target: (e.target as HTMLInputElement).value })} />
            <input class="input" placeholder="books, trips, visits…" aria-label="What it counts" value={d.unit} onInput={(e) => set({ unit: (e.target as HTMLInputElement).value })} />
          </div>
        </section>
      )}

      {d.way === 'steps' && (
        <section class="ed-group">
          <label class="ed-label" for="goal-steps">
            Steps, one per line
          </label>
          <textarea id="goal-steps" class="input steps-input" rows={5} placeholder={'Make a starter\nFirst loaf\nSourdough for friends'} value={d.steps} onInput={(e) => set({ steps: (e.target as HTMLTextAreaElement).value })} />
        </section>
      )}

      <section class="ed-group">
        <span class="ed-label">Color</span>
        <ColorPicker value={d.color} onChange={(color) => set({ color, colorChosen: true })} />
      </section>

      {error && <p class="error">{error}</p>}
      <button class="btn ed-save" onClick={save}>
        {goal ? 'Save changes' : 'Add goal'}
      </button>
      {goal && (
        <button
          class="btn danger-text"
          onClick={() =>
            confirmSheet(`Delete “${goal.title}”?`, 'The goal goes, along with its +1s and steps. Habits, to-dos and check-ins stay as they are.', 'Delete goal', () => {
              mutate((data, c) => deleteGoal(data, goal.id, c));
              props.close();
            })
          }
        >
          Delete goal
        </button>
      )}
    </div>
  );
}
