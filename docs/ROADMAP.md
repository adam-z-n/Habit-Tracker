# Roadmap

## Done (0.1, phase 1 plus the core of phase 2)

Habits with goals, smallest unit, activity types and custom measurements; one-tap logging; calendar with
retroactive editing; streaks and completion rates; Progress overview and per-habit dashboard (activity
donut, stacked bars over time, goal trend, period comparison); journal; reminders while the app is open and
calendar-file export; JSON and CSV export; restore with merge or replace; Google Sheets backup; installable
and offline.

## Done (0.3)

Simpler habits and habit editor, softer colors, a calmer journal (general journal or one habit's notes),
and to-do lists in place of the Progress tab.

## Done (0.4–0.7)

To-do lists with colors, stars and an expand-all view; habits completed from to-do lists or by writing in
the journal; Look back (Year tab): the last 1, 3, 6 or 12 months of habits and to-dos at a glance.

## Next: goals for the year

Agreed with the owner (mockups in the 0.7 discussion), in the Year tab beside Look back:

- Goals for the year as soft colored cards with a progress bar and a tick for where you'd be on pace, and a
  gentle word (on pace, a little behind, ahead). A year menu shows past years.
- Five ways to track a goal: a habit (check marks, or share of days), a to-do list (done items), a number
  (+1 as you go), steps (milestones), or check-ins only.
- A monthly check-in card that opens the journal's writing page with a line per goal.
- Goals in Look back: progress bars with the part gained in the period shown darker.

## Later (rest of phase 2)

The Progress tab was removed in 0.3 at the owner's request; Look back now covers the overview. Still open:

- Monthly and annual Wrapped summaries, saved or shared as an image.
- PDF report (habit summaries, statistics, charts, optional journal).
- Compare any two periods side by side (today: the period against the one before it).

## Later (phase 3)

- Native iOS wrapper (Capacitor) for Home Screen widgets and notifications that arrive when the app is
  closed. A web app cannot do either on its own. (In-app reminders were removed in 0.3; saved reminders
  are still in the data.)
- Push reminders for the web app (needs a small server to send them).
- Sync between devices (today: back up on one, merge-restore on the other).
- More backup destinations, journal enhancements, more chart types, per-habit theming.
