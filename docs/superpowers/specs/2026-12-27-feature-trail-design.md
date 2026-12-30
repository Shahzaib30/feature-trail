# Feature Trail: design

Superseded in part by 2026-12-30-large-projects-design.md (groups, the feature limit, the no-lesson panel).

Date: 2026-12-27. Working name: **Feature Trail** (no VS Code extension with this name was found on the Marketplace on this date).

## Intent

Many people now build projects with Claude Code and rarely read the code. When they do need to look, they don't know where a feature starts or what to search for. Feature Trail gives them a ready list of the project's features and a guided lesson for each one: where it starts, how it flows, and where to edit to change it.

The owner is a newcomer who works this way and will be the first user.

## Goals

1. Open a project and see its features by name, without asking anything.
2. Each feature has a clear **Start here**: one file and line.
3. Each lesson shows a flow diagram and walks through it step by step, following one made-up example (for instance `user@example.com` signing in).
4. After a lesson the reader can make a small change safely: each lesson lists a few common changes and the step to edit for each.
5. Lessons are saved in the project. Opening one costs no Claude usage.
6. A lesson never silently points at the wrong code.

## Non-goals for this version

- Quizzes and exercises.
- Failure paths (wrong password and similar) as separate diagram branches.
- Marks for "Claude changed this since you last looked".
- AI providers other than Claude Code.
- Automatic regeneration when code changes.
- Publishing to the Marketplace (later, under publisher `shahzaib30`).
- Analysing code inside the extension. The extension only displays lesson files.

## Anti-goals

- A step that opens the wrong line or a file that no longer exists, with no warning.
- Spending Claude usage without the user starting it and seeing it.
- The extension making any network request.
- Jargon in lesson text that a newcomer can't follow.

## Approaches considered

1. **Claude skill that writes CodeTour files, no extension.** Cheapest: Microsoft's CodeTour plays the steps. But it has no flow diagram and no feature overview, and its Marketplace listing was last updated in August 2025. It doesn't give the "see the whole flow" view the owner asked for.
2. **Own extension plus a Claude skill that writes lesson files (chosen).** The skill does the hard thinking and writes plain JSON files. The extension only reads and displays them, so it stays small, works for any programming language and needs no AI code of its own.
3. **Fork CodeGlass (MIT) and add lessons.** Reuses its code graph, but it is a large codebase the owner didn't write, and it draws flows from static analysis while this product wants taught lessons. Too much to maintain for a first extension.

The owner left the technical choices to the designer; approach 2 is the designer's pick.

Several small extensions already generate guided walkthroughs with Claude (for example CodeWalk AI, CodeWalk Reader and Agent CodeWalk, each under 100 installs on this date). Feature Trail differs by starting from a feature list, showing a flow diagram with a travelling example, and listing common changes.

## How it works

Two parts, shipped together in one extension package.

### Part 1: the Claude skill `feature-trail`

Installed to `~/.claude/skills/feature-trail/`. The extension offers to install it on first use and asks before copying.

Commands the user types in Claude Code:

- `/feature-trail`: study the project and write the feature list (`index.json`) with a Start here point for each feature. Does not write lessons.
- `/feature-trail <feature>`: write or refresh the lesson for one feature.
- `/feature-trail all`: write a lesson for every feature that has none, and rewrite each lesson the checker finds a problem in. Lessons that already pass are skipped, to save Claude usage; `/feature-trail <feature>` rewrites one on purpose.

Rules the skill gives Claude:

- A feature is something a person using the project can see or do (Login, Checkout, "scan a site"). Also list the few behind-the-scenes things a newcomer goes looking for, such as settings, scheduled jobs and database setup, marked with `"group": "Behind the scenes"` in `index.json`.
- Aim for 5 to 15 features, never more than 20. In a large project, prefer the features a user meets first and say in the reply what was left out.
- Every file, line and snippet must be read from the real file, never recalled.
- 4 to 9 steps per lesson. Plain words; explain any technical term the first time.
- Example data is made up. Never copy values from `.env` files or other secrets.
- After writing, run the bundled checker script. Fix anything it reports before finishing.

The skill bundles: `SKILL.md`, the file format reference, one example lesson and a checker script (Node, no dependencies) that validates the JSON and confirms every snippet is on its stated line.

### Part 2: the VS Code extension

- An activity bar icon opens the **Features** list: name, one-line summary, a tick when the lesson is finished, a warning icon when it is out of date.
- Clicking a feature opens the **lesson panel** beside the editor:

```
Login                                         step 2 of 4
[Login button] -> [API route] -> [Check password] -> [Session]      (always one straight line)
                   ^ you are here
This receives the email and password from the form.
Example here: { email: "user@example.com" }
[Open code]  [Previous]  [Next]

Common changes
- Change the error message  -> step 3
```

- Selecting a step opens its file and highlights its line. Left and right arrow keys move between steps.
- A feature with no lesson yet still shows **Start here**, plus a **Create lesson** button.
- **Create lesson** and **Refresh** open a visible terminal running `claude "/feature-trail <feature>"`. If the `claude` command isn't found, the panel shows the command to copy instead. Nothing runs hidden.
- With no `.featuretrail` folder, the view explains the two setup steps: install the skill, then run `/feature-trail`.
- Progress (finished steps and lessons) is stored per workspace in VS Code's own storage, not in the project files.
- Colours come from the active VS Code theme.

### Lesson files

Stored in `.featuretrail/` at the workspace root. The README tells users they can commit the folder to share lessons or ignore it.

`index.json`:

```json
{
  "version": 1,
  "features": [
    {
      "id": "login",
      "name": "Login",
      "summary": "Lets a user sign in with email and password.",
      "group": "Features",
      "start": { "file": "src/pages/Login.tsx", "line": 24, "snippet": "async function onSubmit(" },
      "lesson": "lessons/login.json"
    }
  ]
}
```

`lesson` is absent until the lesson exists. `group` is `Features` or `Behind the scenes`; the list shows the two groups separately.

`lessons/login.json`:

```json
{
  "version": 1,
  "id": "login",
  "name": "Login",
  "summary": "Lets a user sign in with email and password.",
  "example": "A user signs in as user@example.com",
  "steps": [
    {
      "id": "s1",
      "title": "Login button",
      "kind": "screen",
      "file": "src/pages/Login.tsx",
      "line": 24,
      "snippet": "async function onSubmit(",
      "explain": "Runs when the user presses Log in.",
      "example": "email = user@example.com"
    }
  ],
  "changes": [
    { "want": "Change the error message", "stepId": "s3", "note": "Edit the text in the catch block." }
  ]
}
```

- `kind` is one of `entry`, `screen`, `logic`, `data`, `external`, `output`; the diagram colours boxes by kind. `entry` is wherever the feature is triggered: a web route, a command, a plugin hook, a tool handler or a scheduled job. These kinds are meant to fit web apps, backends, command-line tools, plugins and mobile apps alike.
- `snippet` is the trimmed text of the stated line, or its start, at most 120 characters.
- Steps are a straight line in this version, walked in list order. There are no branches: the lesson follows the one example from start to finish. Every step has an `example` value.
- Paths are relative to the workspace root, with forward slashes.

### Staying honest when code changes

Each time a lesson or the list is shown, and when a lesson's files are saved, the extension checks every step:

1. Snippet is on the stated line: fine.
2. Snippet is elsewhere in the same file: use the nearest match for display and navigation. The lesson file is not rewritten.
3. Snippet or file is missing: the step is marked **code changed**, its Open code button is disabled, and the lesson shows a banner offering **Refresh**.

### Bad or partial files

Files are validated when read. An invalid file shows a message that names the file and the problem; the rest of the list still works. A lesson whose `version` is higher than the extension knows shows "update Feature Trail".

## Constraints

- TypeScript, VS Code extension API, bundled to one file. No runtime dependencies fetched from the network; any diagram code is bundled.
- Works in a single-folder workspace. In a multi-root workspace, use the first folder and say so in the view.
- Linux, macOS and Windows paths.
- Own code under the MIT licence. No code copied from CodeGlass or CodeTour.
- Project lives in `~/feature-trail`, a git repository. Commits carry no co-author line.

## Testing

- Unit tests for: file validation, snippet re-location (the three cases above), and wrapping of a long diagram line.
- The skill's checker script has its own tests.
- A small sample project in `sample/` with ready-made lesson files, used for manual checks and screenshots: features list, lesson panel, a step whose code moved, a step whose code was deleted, an invalid file, and no `.featuretrail` folder.
- Final check: generate lessons for one of the owner's real projects with the skill and walk a lesson end to end.

## Left to the builder

- How the diagram is drawn (own SVG or plain HTML), as long as boxes are clickable, the current step is highlighted, a long line wraps readably and theme colours are used.
- Minimum VS Code version, bundler, test runner and file layout of the extension source.
- Exact wording of messages and the look of the panel, keeping the text plain.
- How the checker script reports problems.
- The icon (a simple placeholder is fine for this version).

## Calls made by the designer, not confirmed by the owner

- The name Feature Trail and the folder name `.featuretrail`.
- Lessons are created per feature on request, not all at once, to save usage.
- "Common changes" and the out-of-date check are in this version; failure paths and "Claude changed this" marks are not.
- Progress ticks are included.
- Lessons are straight lines with no branches; the step kinds are general so non-web projects fit.
- What counts as a feature, the two groups and the 5 to 15 target.
