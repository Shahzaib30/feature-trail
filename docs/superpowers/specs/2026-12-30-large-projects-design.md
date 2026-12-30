# Feature Trail 0.2: large projects and a clearer first lesson

Superseded in part by 2026-12-30-whole-project-design.md (the feature and area limits, the steps in a lesson, the no-lesson explanation).

Approved by the owner on 30 December 2026, after the first use on a large project (amindar-pms: 2,500 files, over 50 pages).

## Why

Three things went wrong in that first use:

1. The list showed 17 features of a project with far more. The skill stops at 20.
2. **Create lesson** opened a terminal with Claude and said nothing about what was happening or how long it takes.
3. **Start here** on a feature with no lesson opens one line. Pressed again it opens the same line, which looked broken.

The reader is new to programming. They must be able to tell, without reading the README, what each button does and what state a feature is in.

## Goals

- A large project lists every feature a user can reach, sorted into areas.
- The reader always knows whether a feature has a lesson, has none, or is being written.
- Asking Claude for a lesson says what will happen before, shows that it is happening, and opens the lesson when it is ready.
- A list written by 0.1 still opens.

## Not in this version

- Starting Claude without a visible terminal, or answering its permission questions for the user.
- Writing lessons for many features with one click. `/feature-trail all` stays a typed command.
- Search or filter in the list.

## Approaches

- **Free-text areas in the existing `group` field (chosen).** One level of groups, named by Claude from the project. The file format changes by one rule, old lists stay valid, and the list view already draws groups.
- **A tree of areas and sub-areas.** Fits very large projects better, but it needs a new format version, and a newcomer has to open two levels to find anything. Not needed at 80 features.
- **Keep two groups and only raise the limit.** The smallest change, but 60 features in one flat group cannot be read.

For the writing state, the extension watches for the lesson file to appear (it already watches `.featuretrail/`) and for its terminal to close. Reading the terminal's output was rejected: it is fragile and Claude's output is not a contract.

## Design

### 1. File format and skill

- `group` is any text of 1 to 40 characters: the name of an area. It still defaults to `Features`. `Behind the scenes` keeps its meaning and is the only fixed name.
- `version` stays `1`. An 0.1 extension would reject a list with new area names; the extension and the skill are installed together, so this is accepted.
- Skill rules for the list:
  - Small project: 5 to 15 features, as before, in `Features` and `Behind the scenes`.
  - Project with more than 15 features: list every feature a user can reach, up to 80. Sort them into areas of 3 to 12 features. Name each area as the app's own menu does (Clients, Billing, Client portal). At most 12 areas. Say in the reply what was left out, if anything.
  - Running `/feature-trail` on an old list may move features into areas; ids and `lesson` values are kept.
- `/feature-trail all`: when more than 10 lessons are to be written, say how many and ask before starting.
- "Start here" is called "the first line" in the skill text too. The field name `start` does not change.

### 2. The list

- One collapsible group per area, in the order the areas first appear in the file, with `Behind the scenes` last. Each group shows how many features it has.
- With more than 20 features the groups start closed, except the first. Otherwise all are open.
- Each feature shows its state:

| State | Icon | Text beside the name |
| --- | --- | --- |
| No lesson | `dash` | no lesson yet |
| Being written | `loading~spin` | being written… |
| Lesson ready | `book` | lesson ready |
| All steps seen | `pass` | finished |
| Code changed or lesson broken | `warning` | code changed / cannot be shown |

  The summary moves to the tooltip.
- A new button at the top of the list, **Update Feature List**, asks first ("Claude Code will read the project again and update the list. Lessons already written are kept.") and then runs `claude "/feature-trail"` in a terminal. While it runs, the list says "Claude is updating the feature list. Look at the terminal."
- Before any Claude request, the installed skill is compared with the bundled one, file by file. If it differs, the install question asks to update it. (In 0.1 an old skill was never noticed.)

### 3. The lesson panel without a lesson

Before:

```
No lesson yet
Claude Code can write one. It opens a terminal, reads this feature's code
and writes the steps. It takes about a minute and may ask permission to
save the file: answer yes.
[Create lesson]   [Open first line]
```

While it is written:

```
Claude is writing this lesson…
Look at the terminal. If Claude asks permission to save the file or run
the check, answer yes. This page changes to the lesson when it is ready.
[Open first line]
```

- When the lesson file appears, the panel shows the lesson at step 1 and opens its code.
- When the terminal is closed first: "The terminal was closed before the lesson was written." with **Create lesson** again.
- Refreshing an existing lesson shows the same "being written" note above the old lesson until the file changes or the terminal closes.
- **Start here** is renamed **Open first line** everywhere: the panel, the button in the list and the command title. It is the second button; **Create lesson** is the first.

### Left to the builder

- Exact wording of tooltips and error messages, in the same plain style.
- How the writing state is kept (it does not need to survive a restart of VS Code).

## Checks before it is called done

- Unit tests for every rule above that does not need VS Code.
- By hand in a real VS Code window: a list with over 20 features in several areas; an 0.1 list; the three panel states; the lesson appearing on its own; the terminal closed early; the update button and its question; an outdated skill.
- The skill run in Claude Code on a real project with more than 15 features.
