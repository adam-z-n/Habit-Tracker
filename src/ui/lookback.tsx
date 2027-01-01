import { useState } from 'preact/hooks';
import { MONTH_SHORT } from '../core/dates';
import { axisLabels, coversRange, habitLines, LOOKBACK_PERIODS, lookbackRange, overallKept, todoLook, type LookbackPeriod } from '../core/lookback';
import { goalLook } from '../core/goals';
import type { Day } from '../core/types';
import { useData } from './store';

// Look back: how the last 1, 3, 6 or 12 months went, in one sentence and two quiet pictures.
// Each habit is a row of squares (a square per week, or per day for a month), darker when more of it was
// kept; to-dos are one bar per week, split by list in the lists' colors, with each list's total written out. Nothing here is stored.

// Kept while the app is open, so coming back to the tab shows the same period.
let lastPeriod: LookbackPeriod = '3M';

const SPAN: Record<LookbackPeriod, [string, string]> = {
  '1M': ['last month', 'month before'],
  '3M': ['last 3 months', '3 months before'],
  '6M': ['last 6 months', '6 months before'],
  '12M': ['last 12 months', '12 months before'],
};

const short = (day: Day, withYear: boolean) => `${MONTH_SHORT[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8))}${withYear ? `, ${day.slice(0, 4)}` : ''}`;

/**
 * A square's color: empty when nothing was kept, then the habit's color paler or stronger, ending in a
 * deeper shade so the best weeks stand out against the page.
 */
function shade(color: string, v: number): string {
  if (v < 0.2) return 'var(--surface-2)';
  if (v < 0.5) return `color-mix(in srgb, ${color} 45%, var(--surface-2))`;
  if (v < 0.8) return color;
  // --lb-ink is near-black in light mode and near-white in dark, so the best weeks stand out in both.
  return `color-mix(in srgb, ${color} 70%, var(--lb-ink))`;
}

/** A list's color as drawn in the to-do bars: a little deeper in light mode so pale colors still show. */
const deep = (color: string) => `color-mix(in srgb, ${color} var(--lb-deep), var(--lb-ink))`;

function Axis(props: { labels: { index: number; text: string }[]; count: number }) {
  return (
    <div class="lb-axis" aria-hidden="true">
      {props.labels.map((l) => (
        <span key={l.index} class={l.index < props.count * 0.06 ? 'start' : l.index > props.count * 0.94 ? 'end' : undefined} style={{ left: `${((l.index + 0.5) / props.count) * 100}%` }}>
          {l.text}
        </span>
      ))}
    </div>
  );
}

/** Look back, under the Goals / Look back switch in the Year tab. */
export function LookBack(props: { today: Day }) {
  const { data, index } = useData();
  const [period, setPeriodState] = useState<LookbackPeriod>(lastPeriod);
  const setPeriod = (p: LookbackPeriod) => {
    lastPeriod = p;
    setPeriodState(p);
  };
  const { range, previous, unit } = lookbackRange(period, props.today);
  const lines = habitLines(data, index, range, unit, props.today);
  const kept = overallKept(data, index, range, props.today);
  const before = coversRange(data, index, previous) ? overallKept(data, index, previous, props.today) : null;
  const todos = todoLook(data, range, unit);
  const count = lines[0]?.cells.length ?? todos.cells.length;
  const labels = axisLabels(range, unit, data.settings.weekStart);
  const [span, spanBefore] = SPAN[period];
  const crossesYear = range.from.slice(0, 4) !== range.to.slice(0, 4);
  const maxBar = Math.max(1, ...todos.cells);
  const goals = goalLook(data, index, range, props.today);
  const goalYear = props.today.slice(0, 4);

  let compare = '';
  if (kept !== null && before !== null) {
    const diff = kept - before;
    compare = diff >= 1 ? `up from ${before}% the ${spanBefore}` : diff <= -1 ? `down from ${before}% the ${spanBefore}` : `about the same as the ${spanBefore}`;
  }

  return (
    <>
      <div class="lb-periods" role="group" aria-label="Period">
        {LOOKBACK_PERIODS.map((p) => (
          <button key={p} class={p === period ? 'on' : ''} aria-pressed={p === period} onClick={() => setPeriod(p)}>
            {p}
          </button>
        ))}
      </div>

      {kept !== null ? (
        <p class="lb-headline">
          You kept up <b>{kept}%</b> of your habits in the {span}.
        </p>
      ) : (
        <p class="lb-headline">{lines.length ? `Nothing was due in the ${span}.` : 'Nothing to look back on yet.'}</p>
      )}
      <p class="lb-sub">
        {short(range.from, crossesYear)} – {short(range.to, crossesYear)}
        {compare && ` · ${compare}`}
      </p>

      {lines.length > 0 && (
        <section class="lb-section">
          <div class="lb-label">Habits · each square is a {unit}</div>
          {lines.map((line) => (
            <div key={line.habit.id} class="lb-row">
              <div class="lb-row-top">
                <span class="lb-name">{line.habit.name}</span>
                <span class="lb-pct">{line.kept === null ? '–' : `${line.kept}%`}</span>
              </div>
              <div
                class={`lb-cells${line.cells.length > 20 ? ' fine' : ''}`}
                role="img"
                aria-label={`${line.habit.name}: kept ${line.kept ?? 0}% of the time in the ${span}, ${line.cells.filter((v) => v !== null && v >= 0.8).length} strong ${unit}s out of ${line.cells.filter((v) => v !== null).length}`}
              >
                {line.cells.map((v, i) => (
                  <i key={i} class={`lb-cell${v === null ? ' off' : ''}`} style={v === null ? undefined : { background: shade(line.habit.color, v) }} />
                ))}
              </div>
            </div>
          ))}
          <Axis labels={labels} count={count} />
        </section>
      )}

      <section class="lb-section">
        <div class="lb-label">To-dos · each bar is a {unit}</div>
        {todos.total ? (
          <>
            <p class="lb-total">{todos.total} ticked off</p>
            <div class="lb-bars" role="img" aria-label={`To-dos ticked off each ${unit}: ${todos.total} in all, most from ${todos.byList[0]?.name ?? 'one list'}`}>
              {todos.stacks.map((bar, i) => (
                <span key={i} class="lb-bar" style={{ height: `${todos.cells[i] ? Math.max(6, (todos.cells[i] / maxBar) * 100) : 0}%` }}>
                  {bar.map((part) => (
                    <i key={part.id} style={{ flexGrow: part.count, background: deep(part.color) }} />
                  ))}
                </span>
              ))}
            </div>
            <Axis labels={labels} count={todos.cells.length} />
            <div class="lb-legend">
              {todos.byList.map((l) => (
                <span key={l.id}>
                  <i class="dot" style={{ background: deep(l.color) }} />
                  {l.name}
                  {l.archived ? ' (deleted)' : ''} <b>{l.count}</b>
                </span>
              ))}
            </div>
          </>
        ) : (
          <p class="calm-empty">No to-dos ticked off in the {span}.</p>
        )}
      </section>
      {goals.length > 0 && (
        <section class="lb-section">
          <div class="lb-label">Goals for {goalYear} · darker is this period</div>
          {goals.map((g) => (
            <div class="lb-goal" key={g.goal.id} role="img" aria-label={`${g.goal.title}: ${Math.round(g.fraction * 100)}% of the way, ${Math.round(g.gained * 100)} points of it in the ${span}`}>
              <div class="lb-row-top">
                <span class="lb-name">{g.goal.title}</span>
                <span class="lb-pct">{Math.round(g.fraction * 100)}%</span>
              </div>
              <div class="lb-goal-track">
                <i style={{ width: `${(g.fraction - g.gained) * 100}%`, background: g.goal.color }} />
                <i style={{ left: `${(g.fraction - g.gained) * 100}%`, width: `${g.gained * 100}%`, background: deep(g.goal.color) }} />
                {g.mark !== null && <b style={{ left: `${g.mark * 100}%` }} />}
              </div>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
