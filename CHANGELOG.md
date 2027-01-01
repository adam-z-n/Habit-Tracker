# Changelog

## 0.8.0

- Goals for the year, in the Year tab beside Look back (switch between them at the top). Each goal is a soft
  colored card with a bar that fills through the year, a thin mark where a steady pace would be by today, and
  a word on how it's going: Ahead, On pace, A little behind, or Done. The year menu shows other years.
- Five ways to track a goal: a habit (the number of times, or the share of days), a to-do list (to-dos ticked
  off that year), a number you raise with +1 on the card, steps to tick off, or check-ins only. Tap a goal
  for −1, its steps, its past check-ins, and Edit.
- Monthly check-in: from the 24th (and in the first three days of the next month) a card asks for a few
  words on each goal and opens the journal's writing page with a line per goal. A check-in-only goal shows
  what you last wrote about it.
- Look back shows this year's goals as bars, with the part gained in the chosen period darker.
- Data: schema version 8 adds `goals` and marks journal entries written as a check-in; older data is upgraded
  on load. The CSV export and Google Sheet gain a `goals` table.

## 0.7.0

- Look back, in a new Year tab: how the last 1, 3, 6 or 12 months went. One sentence with the share of
  habits kept (compared with the period before, when there is a whole one to compare with); each habit as a
  row of squares, one per week (per day for a month), darker when more of it was kept; to-dos ticked off as
  one bar per week, split by list in each list's color, with each list's total written out. Works in light and dark, with text descriptions for
  screen readers.
- Settings moved off the bottom bar to a gear at the top right of the Habits screen; it opens as a full page
  with Done to close. The bottom bar is now Habits, To-do, Journal and Year.
- To-do history is kept for Look back: Clear now hides ticked-off to-dos instead of deleting them, and
  deleting a list that has ticked-off to-dos archives it (hidden everywhere else) instead of deleting them.
  A list with nothing ticked off is still deleted outright.
- Data: schema version 7 adds `cleared` to to-dos and `archived` to to-do lists; older data is upgraded on
  load. The CSV export and Google Sheet gain matching columns.

## 0.6.1

- To-do: a new toggle next to + on the home page expands every list, showing its open to-dos inside its
  colored card. They can be ticked off, starred and opened in full there; tap a list's name to open it.
  Tap the toggle again to collapse. The choice is remembered on this device.

## 0.6.0

- To-do: star up to five to-dos in total, from any lists, with the ☆ on each open to-do. Starred to-dos show
  at the top of the To-do home page, with their list's color on the check circle, and can be ticked off there
  or in their list. Ticking one off from the home page offers Undo, which puts it back, still starred, in its
  place. Tap a starred to-do's text on the home page to open its list. Ticking a to-do off frees its star.
- Ticking off a starred to-do completes linked habits the same way as ticking it in its list.
- Journal habits: a habit can be completed by writing (Edit habit, "Journal"): either by journal entries, or
  by all writing (journal entries and notes on any habit). Writing marks the habit done for the entry's day;
  deleting the entry takes the mark back, and moving it to another day moves the mark. Writing done before
  the link was set does not count. Paused and archived habits are not affected.
- Data: schema version 6 adds `starred` to to-dos, `journalLink` to habits and `journalId` to records; older
  data is upgraded on load. The CSV export and Google Sheet gain `starred` (to-dos), `journal_link` (habits)
  and `journal_id` (records) columns.

## 0.5.0

- Habits: no more dots. Each day is a circle or a check; a day the habit is not due on has a fainter circle.
- A habit can be linked to one or more to-do lists (Edit habit, "To-do lists"). Ticking off something on a
  linked list marks the habit done for that day; unticking it takes that mark back, leaving any other check
  marks that day. Paused and archived habits are not affected. Deleting a ticked item, or clearing done
  items, keeps the day done. Deleting a list unlinks it.
- Data: schema version 5 adds `todoListIds` to habits and `todoId` to records; older data is upgraded on
  load. The CSV export and Google Sheet gain `todo_list_ids` (habits) and `todo_id` (records) columns.

## 0.4.3

- Fix: check marks added for days before a habit was created were shown but not counted. A habit starts on
  the day it is made, and earlier days were treated as not due, so "X of Y this week", streaks and the Stats
  calendar left them out. A habit now counts as started on its earliest check mark when that is earlier, so
  back-filled days count everywhere. Existing data is corrected on its own (nothing stored changes).

## 0.4.2

- Habits: under each habit's name, the smallest unit shows with its number in bold (or the schedule when
  there is no smallest unit), and the progress for the week sits on the right of the same line: sessions
  toward a weekly goal ("2 of 3 this week"), or done days out of due days ("4 of 7 this week").

## 0.4.1

- To-do: no + in the corner of an open list; add to-dos with the "Add a to-do" line. The + on the overview
  still creates a list.
- A to-do too long for the screen ends in "…". Tap its text to open it wrapped to full length and edit it;
  Enter or a tap elsewhere closes it again. The ✕ to delete shows while it is open.

## 0.4.0

- To-do opens on an overview of all your lists, each shown as a card in its color with how many to-dos are
  left. Tap one to open it; tapping the To-do tab again comes back to the overview.
- Each list has a color from the same palette as habits, chosen when you create a list and changeable with
  Edit list. An open list tints the screen in its color and shows its name in that color, in bold.
- The menu on the list's name still switches between lists (now with their colors), and adds All lists.
- Data: schema version 4 gives each list a `color`; existing lists get one automatically. The `todo_lists`
  export gains a `color` column.

## 0.3.0

- Habits: slimmer cards with a smaller name and no icon or reminder bell. Tapping a card shows only Add note,
  Stats and Edit. Habits that still have activity types open the activity picker when a day is tapped.
- Habit editor: name, color, how often, an optional smallest unit (a number and what it counts, e.g. "1
  page"), and Active/Paused/Archived. Icons, the daily amount, activity types, measurements, reminders,
  category, description, start date and Duplicate are gone from the editor; older habits keep what they had.
  The form is tinted with the habit's color, and the palette is softer.
- Stats for a habit: current and longest streak, a month calendar (look only; days no longer open), and its
  notes.
- Journal: one view at a time, chosen from the title menu: the general journal or a habit's notes, each habit
  with its color. A plain list by date, a + to write, and a blank writing page with Cancel (asks before
  discarding) and Save. Opening an entry lets you edit or delete it. Mood, search and filters are gone from
  the screen; moods already saved are kept.
- To-do replaces Progress in the tab bar: several named lists, items ticked off into a Done section, rename
  and delete lists.
- Reminders no longer show in the app, and Settings no longer has a Reminders section. Saved reminders stay
  in the data and backups.
- No more "partly done": a day with anything recorded is done. The dotted circle on the Habits screen, the
  Partly shading in the calendar, and the smallest-unit options when logging an activity are gone. Older
  smallest-unit entries and days short of an old daily amount now count as done, which can lengthen past
  streaks.
- Checked at the iPhone 17 screen size (402×874 points).
- Deleting a habit keeps its notes as journal entries.
- Data: schema version 3 (to-do lists, structured smallest unit, softer habit colors). Older data and
  backups are upgraded on load. CSV export and the Google Sheet gain `todo_lists` and `todo_items`.

## 0.2.0

- Habits screen shows each habit across the week: a mark per day that can be tapped on or off, the streak,
  the goal, and whether reminders are set. Earlier weeks can be paged to and edited the same way.
- Journal: choose between a journal entry and a note on a habit. Entries can be filtered (all, journal,
  habit notes), narrowed to one habit, sorted newest or oldest first, and searched. A habit's notes also
  show on its stats page, and can be added from its card.
- Data: journal entries have a `kind` (schema version 2). Older data and backups are upgraded on load.

## 0.1.0

First version. See `docs/ROADMAP.md` for what it covers and what comes next.
