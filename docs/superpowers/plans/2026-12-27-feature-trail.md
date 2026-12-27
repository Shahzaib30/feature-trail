# Feature Trail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A VS Code extension that shows a project's features as guided lessons with a flow diagram, plus the Claude skill that writes those lessons.

**Architecture:** A Claude skill writes plain JSON lesson files into `.featuretrail/`. One dependency-free JavaScript library (`skill/feature-trail/lib.mjs`) validates those files and locates snippets; both the skill's checker script and the extension use it. The extension reads the files into a model, shows a tree view and a webview lesson panel, and never analyses code or calls the network.

**Tech Stack:** TypeScript, VS Code extension API (engine `^1.90.0`), esbuild, vitest, Node built-ins only at runtime.

**Spec:** `docs/superpowers/specs/2026-12-27-feature-trail-design.md`

## Global Constraints

- Lesson files live in `.featuretrail/` at the workspace root: `index.json` and `lessons/<id>.json`, both `"version": 1`.
- `kind` is one of `entry`, `screen`, `logic`, `data`, `external`, `output`. `group` is `Features` or `Behind the scenes`.
- `snippet` is at most 120 characters. Paths are workspace-relative with forward slashes.
- Lessons are a straight line of steps; the skill writes 4 to 9.
- The extension makes no network request and bundles everything it needs. No runtime npm dependencies.
- Claude is only ever started in a visible terminal, by a user click.
- Lesson files are never rewritten by the extension.
- Colours come from VS Code theme variables (`--vscode-*`).
- Own code, MIT licence, no code copied from CodeGlass or CodeTour.
- Repository: `~/feature-trail`. Commit messages carry no co-author line.
- Multi-root workspace: use the first folder and say so in the view.

## Review Focus

1. Lesson text containing HTML such as `<script>` or `<img onerror>` must appear as plain text in the panel (Task 6).
2. A `file` that is absolute or contains `..` must be rejected, so a lesson cannot open files outside the workspace (Task 1).
3. A feature `id` with shell characters (`"; rm -rf ~`) must be rejected before it can reach a terminal command (Tasks 1 and 8).
4. Source files with Windows line endings or tab indentation must still match their snippets (Task 2).
5. `index.json` read while Claude is half-way through writing it (invalid JSON) must show a message naming the file, then recover on the next change (Task 5).

---

## File Structure

| Path | Responsibility |
|---|---|
| `skill/feature-trail/lib.mjs` | validate index and lesson data, locate a snippet. Pure, no imports |
| `skill/feature-trail/check.mjs` | checker: `runCheck(root)` and a command-line wrapper |
| `skill/feature-trail/SKILL.md`, `format.md`, `example-lesson.json` | what Claude reads |
| `src/core/types.ts` | TypeScript types for the file format and the resolved model |
| `src/core/load.ts` | `loadTrail(root)`: read, validate, resolve step statuses |
| `src/core/layout.ts` | `wrapRows(count, perRow)` for the diagram |
| `src/lessonHtml.ts` | `renderLesson(view)`: the panel's HTML as a string |
| `src/claude.ts` | `claudeCommand`, `findOnPath`, `copySkill` |
| `src/progress.ts` | finished steps per workspace |
| `src/featuresView.ts` | tree view provider |
| `src/lessonPanel.ts` | webview panel and editor navigation |
| `src/extension.ts` | activation, commands, file watcher |
| `media/lesson.css`, `media/lesson.js`, `media/icon.svg` | panel style, panel script, activity bar icon |
| `sample/` | small notes app with ready-made lesson files |
| `test/*.test.ts` | vitest unit tests |

---

### Task 1: Scaffold and file validation

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore`, `LICENSE.txt`, `skill/feature-trail/lib.mjs`, `src/core/types.ts`
- Test: `test/validate.test.ts`

**Interfaces:**
- Produces, from `lib.mjs`:
  - `SUPPORTED_VERSION = 1`, `KINDS`, `GROUPS`, `ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/`
  - `validateIndex(data: unknown): Result<TrailIndex>`
  - `validateLesson(data: unknown): Result<Lesson>`
  - `Result<T> = { ok: true, value: T } | { ok: false, errors: string[], newer?: true }`
- Produces, from `types.ts`: `TrailIndex { version; features: Feature[] }`, `Feature { id; name; summary; group; start: Anchor; lesson?: string }`, `Anchor { file; line; snippet }`, `Lesson { version; id; name; summary; example; steps: Step[]; changes: Change[] }`, `Step extends Anchor { id; title; kind; explain; example }`, `Change { want; stepId; note }`.

- [ ] **Step 1:** `git init -b main`; write `package.json` (name `feature-trail`, publisher `shahzaib30`, version `0.1.0`, engine `^1.90.0`, devDependencies `typescript`, `esbuild`, `vitest`, `@types/vscode`, `@types/node`, `@vscode/vsce`; scripts `test: vitest run`, `build: node esbuild.mjs`, `package: vsce package`), `tsconfig.json` (`strict`, `allowJs`, `checkJs`, `module: ESNext`, `moduleResolution: Bundler`, `noEmit`), `.gitignore` (`node_modules`, `dist`, `*.vsix`), MIT `LICENSE.txt` (Copyright (c) 2026 Shahzaib30). Run `npm install`.

- [ ] **Step 2: Write the failing tests** in `test/validate.test.ts`. A helper `goodIndex()` and `goodLesson()` return the two examples from the spec (with the `next`-free step and 4 steps). Tests:

```ts
expect(validateIndex(goodIndex()).ok).toBe(true);
expect(validateLesson(goodLesson()).ok).toBe(true);
// each of these returns ok:false with one error that names the field
with(goodIndex(), f => f.features[0].id = '"; rm -rf ~')        // "features[0].id"
with(goodIndex(), f => f.features[0].start.file = '../x.ts')    // "features[0].start.file"
with(goodIndex(), f => f.features[0].start.file = '/etc/passwd')
with(goodIndex(), f => f.features[0].start.file = 'src\\a.ts')  // backslash rejected
with(goodIndex(), f => f.features[0].lesson = '../../login.json')
with(goodIndex(), f => f.features[0].group = 'Other')
with(goodIndex(), f => f.features.push({...f.features[0]}))     // duplicate id
with(goodLesson(), l => l.steps[0].kind = 'route')
with(goodLesson(), l => l.steps[0].snippet = 'x'.repeat(121))
with(goodLesson(), l => l.steps[0].line = 0)
with(goodLesson(), l => l.steps = [])
with(goodLesson(), l => l.steps = Array(13).fill(l.steps[0]))   // more than 12
with(goodLesson(), l => l.changes[0].stepId = 'nope')
expect(validateIndex({ version: 2, features: [] })).toMatchObject({ ok: false, newer: true });
expect(validateIndex(null).ok).toBe(false);
expect(validateIndex('text').ok).toBe(false);
```

- [ ] **Step 3:** Run `npx vitest run test/validate.test.ts`. Expected: FAIL, `lib.mjs` not found.
- [ ] **Step 4:** Implement `lib.mjs` validation with JSDoc types, and `src/core/types.ts`. Rules beyond the tests: every listed string field is a non-empty string; `lesson`, when present, equals `lessons/<id>.json`; a lesson has 1 to 12 steps with unique ids; `group` defaults to `Features` when absent; unknown extra fields are ignored. All errors are collected, not just the first.
- [ ] **Step 5:** Run the tests. Expected: PASS.
- [ ] **Step 6:** Commit: `Add project scaffold and lesson file validation`.

### Task 2: Snippet location

**Files:**
- Modify: `skill/feature-trail/lib.mjs`
- Test: `test/locate.test.ts`

**Interfaces:**
- Produces: `locateSnippet(text: string, line: number, snippet: string): { status: 'exact' | 'moved' | 'missing', line?: number }` (lines are 1-based).

- [ ] **Step 1: Write the failing tests:**

```ts
const src = 'a\n  async function onSubmit(e) {\nb\n';
expect(locateSnippet(src, 2, 'async function onSubmit(')).toEqual({ status: 'exact', line: 2 });
expect(locateSnippet('x\n' + src, 2, 'async function onSubmit(')).toEqual({ status: 'moved', line: 3 });
expect(locateSnippet('a\nb\n', 2, 'async function onSubmit(')).toEqual({ status: 'missing' });
expect(locateSnippet(src.replace(/\n/g, '\r\n'), 2, 'async function onSubmit(').status).toBe('exact');
expect(locateSnippet('a\n\t\tasync function onSubmit(e) {\n', 2, 'async function onSubmit(').status).toBe('exact');
// two matches: nearest to the stated line wins; a tie goes to the earlier line
expect(locateSnippet('m\nq\nq\nq\nm\n', 4, 'm')).toEqual({ status: 'moved', line: 5 });
expect(locateSnippet('m\nq\nm\n', 2, 'm')).toEqual({ status: 'moved', line: 1 });
expect(locateSnippet(src, 99, 'async function onSubmit(')).toEqual({ status: 'moved', line: 2 });
expect(locateSnippet('', 1, 'x')).toEqual({ status: 'missing' });
```

- [ ] **Step 2:** Run `npx vitest run test/locate.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. A line matches when its trimmed text starts with the trimmed snippet. Split on `/\r?\n/`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit: `Add snippet location`.

### Task 3: Sample project and checker

**Files:**
- Create: `sample/server.js`, `sample/store.js`, `sample/public/index.html`, `sample/public/app.js`, `sample/.featuretrail/index.json`, `sample/.featuretrail/lessons/add-note.json`, `skill/feature-trail/check.mjs`
- Test: `test/check.test.ts`

**Interfaces:**
- Consumes: `validateIndex`, `validateLesson`, `locateSnippet`.
- Produces: `runCheck(root: string): { problems: string[], warnings: string[], summary: string }`. Command line: `node check.mjs [root]` prints each problem as `<file>: <message>`, exits 1 when there are problems, otherwise prints `OK: 3 features, 1 lesson` and exits 0.

- [ ] **Step 1:** Write the sample: a notes app using only Node built-ins (`server.js` serves `public/` and `POST /notes`, `GET /notes`; `store.js` reads and writes `notes.json`). Write its lesson files by hand: features `add-note` (with a 5-step lesson: form submit in `app.js`, `POST /notes` handler, validation, `store.add`, the list refresh) and `list-notes` (no lesson), plus `notes-file` in `Behind the scenes`. Two entries in `changes`.
- [ ] **Step 2: Write the failing tests.** Each test copies `sample/` to a temp folder first.

```ts
expect(runCheck(copy).problems).toEqual([]);
expect(runCheck(copy).summary).toBe('OK: 3 features, 1 lesson');
// insert a blank line at the top of public/app.js
expect(runCheck(copy).problems[0]).toMatch(/lessons\/add-note\.json: step s1: snippet is not on line \d+ of public\/app\.js/);
// delete store.js
expect(runCheck(copy).problems.join()).toMatch(/store\.js does not exist/);
// write "{" to index.json
expect(runCheck(copy).problems[0]).toMatch(/index\.json: not valid JSON/);
// lesson with 3 steps
expect(runCheck(copy).warnings[0]).toMatch(/3 steps; aim for 4 to 9/);
// no .featuretrail folder
expect(runCheck(emptyDir).problems[0]).toMatch(/\.featuretrail\/index\.json does not exist/);
// lesson file whose id differs from its feature id
expect(runCheck(copy).problems.join()).toMatch(/id "x" does not match feature "add-note"/);
```

- [ ] **Step 3:** Run `npx vitest run test/check.test.ts`. Expected: FAIL.
- [ ] **Step 4:** Implement `check.mjs`. The checker demands `exact`; `moved` is a problem here.
- [ ] **Step 5:** Run the tests, then `node skill/feature-trail/check.mjs sample`. Expected: PASS and `OK: 3 features, 1 lesson`.
- [ ] **Step 6:** Commit: `Add sample project and lesson checker`.

### Task 4: The Claude skill text

**Files:**
- Create: `skill/feature-trail/SKILL.md`, `skill/feature-trail/format.md`, `skill/feature-trail/example-lesson.json`
- Test: `test/skill.test.ts`

**Interfaces:**
- Consumes: `validateLesson`; the checker command from Task 3.

- [ ] **Step 1: Write the failing tests:**

```ts
expect(validateLesson(JSON.parse(read('skill/feature-trail/example-lesson.json'))).ok).toBe(true);
const skill = read('skill/feature-trail/SKILL.md');
expect(skill).toMatch(/^---\nname: feature-trail\ndescription: /);
for (const k of KINDS) expect(read('skill/feature-trail/format.md')).toContain('`' + k + '`');
expect(skill).toContain('check.mjs');
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Write the three files. `example-lesson.json` is a copy of the sample's `add-note` lesson. `SKILL.md` covers, in this order: the three commands (`/feature-trail`, `/feature-trail <feature>`, `/feature-trail all`) and what each writes; how to find features (what counts, the two groups, 5 to 15, never more than 20, say what was left out); how to write a lesson (trace the real code path, 4 to 9 steps, one made-up example carried through every step, plain words, explain each technical term once, 2 to 4 common changes); the hard rules from the spec (read every line from the file, no secrets or `.env` values, refresh keeps the feature id); and the last step: run `node <skill folder>/check.mjs <project root>` and fix every problem before replying. The reply to the user ends with the feature names written and "Open Feature Trail in VS Code".
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit: `Add the feature-trail Claude skill`.

### Task 5: Loading the model

**Files:**
- Create: `src/core/load.ts`
- Modify: `src/core/types.ts`
- Test: `test/load.test.ts`

**Interfaces:**
- Consumes: `lib.mjs`.
- Produces:
  - `loadTrail(root: string): Promise<TrailModel>`
  - `TrailModel { state: 'none' | 'invalid' | 'newer' | 'ok'; error?: string; features: ResolvedFeature[] }`
  - `ResolvedFeature { feature: Feature; start: Located; lesson?: ResolvedLesson; lessonError?: string; stale: boolean }`
  - `ResolvedLesson { lesson: Lesson; steps: (Step & Located)[] }`
  - `Located { status: 'exact' | 'moved' | 'missing'; currentLine?: number }`
  - `stale` is true when any step is `missing`, or when the feature has no lesson and its start is `missing`.

- [ ] **Step 1: Write the failing tests** (each on a temp copy of `sample/`):

```ts
const m = await loadTrail(copy);
expect(m.state).toBe('ok');
expect(m.features.map(f => f.feature.id)).toEqual(['add-note', 'list-notes', 'notes-file']);
expect(m.features[0].lesson!.steps.every(s => s.status === 'exact')).toBe(true);
expect(m.features[1].lesson).toBeUndefined();
// blank line added at top of public/app.js -> s1 moved, currentLine = line + 1, stale false
// store.js deleted -> its step missing, stale true
// index.json = "{" -> { state: 'invalid', error: matching /index\.json/ }; rewrite it valid -> state 'ok' again
// lessons/add-note.json = "{" -> state 'ok', features[0].lessonError matches /add-note\.json/, other features intact
// index version 2 -> state 'newer'
// no .featuretrail -> state 'none'
// a step whose file is a 6 MB file -> status 'missing' (files over 5 MB are not read)
```

- [ ] **Step 2:** Run `npx vitest run test/load.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement with `node:fs/promises`. Read each source file once per load.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit: `Add lesson loading with step status`.

### Task 6: Lesson panel HTML

**Files:**
- Create: `src/core/layout.ts`, `src/lessonHtml.ts`, `media/lesson.css`
- Test: `test/lessonHtml.test.ts`

**Interfaces:**
- Produces:
  - `wrapRows(count: number, perRow: number): number[][]` (indexes per row; `wrapRows(5, 4)` is `[[0,1,2,3],[4]]`)
  - `renderLesson(view: LessonView, opts: { nonce: string; cssUri: string; jsUri: string; cspSource: string }): string`
  - `LessonView { featureId; name; summary; example?; steps: { title; kind; explain; example; status }[]; current: number; done: number[]; changes: { want; stepIndex; note }[]; stale: boolean; hasLesson: boolean; startStatus; claudeFound: boolean; command: string }`
- Element contract used by Task 7's script: step boxes are `<button class="step" data-index="N">`; controls have `data-action` of `open`, `prev`, `next`, `refresh`, `create`, `start`, `copy`; change links are `data-index` buttons with class `change`.

- [ ] **Step 1: Write the failing tests:**

```ts
const html = renderLesson(view({ steps: 5, current: 1 }), opts);
expect(html).toContain('step 2 of 5');
expect(html.match(/class="step[^"]*"/g)!.length).toBe(5);
expect(html).toMatch(/class="step kind-screen current"[^>]*data-index="1"/);
// escaping
const x = renderLesson(view({ title: '<script>alert(1)</script>', explain: '<img src=x onerror=1>' }), opts);
expect(x).not.toContain('<script>alert(1)');
expect(x).not.toContain('<img src=x');
expect(x).toContain('&lt;script&gt;');
// content security policy: no inline script, nonce on the one script tag
expect(html).toMatch(/Content-Security-Policy[^>]*default-src 'none'/);
expect(html).not.toMatch(/onclick=/);
// a missing step: marked, Open code disabled, banner with Refresh
const s = renderLesson(view({ current: 2, status: { 2: 'missing' }, stale: true }), opts);
expect(s).toContain('code changed');
expect(s).toMatch(/data-action="open"[^>]*disabled/);
expect(s).toMatch(/data-action="refresh"/);
// no lesson yet: Start here and Create lesson, no diagram
const n = renderLesson(view({ hasLesson: false }), opts);
expect(n).toMatch(/data-action="start"/);
expect(n).toMatch(/data-action="create"/);
expect(n).not.toContain('class="step');
// claude not found: the command is shown with a Copy button instead of Create
expect(renderLesson(view({ hasLesson: false, claudeFound: false }), opts)).toMatch(/data-action="copy"/);
expect(wrapRows(5, 4)).toEqual([[0,1,2,3],[4]]);
expect(wrapRows(0, 4)).toEqual([]);
```

- [ ] **Step 2:** Run `npx vitest run test/lessonHtml.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. The diagram is plain HTML: rows of 4 step buttons joined by arrows, coloured per kind with VS Code chart colour variables, finished steps ticked. `lesson.css` uses only `--vscode-*` variables.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit: `Add lesson panel rendering`.

### Task 7: The extension shell

**Files:**
- Create: `src/extension.ts`, `src/featuresView.ts`, `src/lessonPanel.ts`, `src/progress.ts`, `media/lesson.js`, `media/icon.svg`, `esbuild.mjs`, `.vscodeignore`
- Modify: `package.json` (contributes)
- Test: `test/progress.test.ts`

**Interfaces:**
- Consumes: `loadTrail`, `renderLesson`, the element contract from Task 6.
- Produces:
  - Commands: `featureTrail.refresh`, `featureTrail.openFeature` (argument: feature id), `featureTrail.startHere` (argument: feature id).
  - `Progress` class over a `Memento`-shaped object `{ get(key, fallback), update(key, value) }`: `done(featureId): number[]`, `markDone(featureId, index)`, `isFinished(featureId, stepCount): boolean`.
  - Webview messages: `{ type: 'select', index }`, `{ type: 'open' | 'prev' | 'next' | 'refresh' | 'create' | 'start' | 'copy' }`.

- [ ] **Step 1: Write the failing test** for `Progress` with a fake memento: marking 0,1,2 of 3 gives `isFinished('a', 3) === true`; marking twice stores once; progress for `a` does not affect `b`; `isFinished('a', 0) === false`.
- [ ] **Step 2:** Run `npx vitest run test/progress.test.ts`. Expected: FAIL. Implement `progress.ts`. Run again. Expected: PASS.
- [ ] **Step 3:** `package.json` contributes: an activity bar container `featureTrail` with `media/icon.svg`; a view `featureTrail.features` named **Features**; the three commands, with Refresh on the view title; `viewsWelcome` text for the empty state (Task 8 adds its buttons); `activationEvents`: `workspaceContains:.featuretrail/index.json` and `onView:featureTrail.features`. `main` is `dist/extension.js`. `esbuild.mjs` bundles `src/extension.ts` as CommonJS with `vscode` external.
- [ ] **Step 4:** Implement `featuresView.ts`: two collapsible groups; each feature shows name, summary as description, icon `pass` when finished, `warning` when stale, `circle-outline` otherwise; click runs `featureTrail.openFeature`. States `none`, `invalid` and `newer` set a context key so the welcome text shows; `invalid` shows the model's error and `newer` shows "update Feature Trail". In a multi-root workspace the view's `description` is "first folder only".
- [ ] **Step 5:** Implement `lessonPanel.ts`: one reusable panel beside the editor; selecting a step marks it done, opens its file at `currentLine` in the first editor column, keeps focus in the panel and decorates the whole line with `editor.findMatchHighlightBackground`; `next` and `prev` move the selection. `media/lesson.js` posts the messages above for clicks and for the Left and Right arrow keys. `localResourceRoots` is `media/` only.
- [ ] **Step 6:** Implement `extension.ts`: load on activation; a `FileSystemWatcher` on `.featuretrail/**` and an `onDidSaveTextDocument` listener reload the model after a 300 ms debounce and re-render the open panel, keeping the current step.
- [ ] **Step 7: Verify by hand.** `npm run build`, then `code --extensionDevelopmentPath=$PWD sample`. Check and screenshot each: the list with two groups; the `add-note` lesson with 5 boxes; arrow keys move and highlight the line; ticks appear; add a blank line at the top of `public/app.js` and save, and step 1 still opens the right line; delete `store.js`, and its step shows "code changed" with the banner; write `{` to `index.json`, and the view names the file; restore it, and the list returns.
- [ ] **Step 8:** Run `npm test`. Expected: all PASS. Commit: `Add features view and lesson panel`.

### Task 8: Claude integration

**Files:**
- Create: `src/claude.ts`
- Modify: `src/extension.ts`, `src/lessonPanel.ts`, `package.json`
- Test: `test/claude.test.ts`

**Interfaces:**
- Consumes: `ID_PATTERN`.
- Produces:
  - `claudeCommand(featureId?: string): string`
  - `findOnPath(name: string, pathVar: string | undefined, platform: NodeJS.Platform, exists: (p: string) => boolean): string | undefined`
  - `copySkill(srcDir: string, destDir: string): Promise<void>`
  - `skillInstalled(destDir: string): boolean`
  - Commands: `featureTrail.installSkill`, `featureTrail.createList`, `featureTrail.createLesson` (argument: feature id).

- [ ] **Step 1: Write the failing tests:**

```ts
expect(claudeCommand()).toBe('claude "/feature-trail"');
expect(claudeCommand('add-note')).toBe('claude "/feature-trail add-note"');
expect(() => claudeCommand('x"; rm -rf ~')).toThrow();
expect(() => claudeCommand('$(id)')).toThrow();
expect(findOnPath('claude', '/a:/b', 'linux', p => p === '/b/claude')).toBe('/b/claude');
expect(findOnPath('claude', 'C:\\a;C:\\b', 'win32', p => p === 'C:\\b\\claude.cmd')).toBe('C:\\b\\claude.cmd');
expect(findOnPath('claude', undefined, 'linux', () => true)).toBeUndefined();
// copySkill into a temp dir: SKILL.md, format.md, example-lesson.json, check.mjs and lib.mjs exist;
// an older SKILL.md already there is replaced; an unrelated file in destDir is left alone
```

- [ ] **Step 2:** Run `npx vitest run test/claude.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `claude.ts`. On Windows, `findOnPath` tries `.cmd` and `.exe`.
- [ ] **Step 4:** Wire the commands. `installSkill` shows a modal: "Copy the Feature Trail skill to ~/.claude/skills/feature-trail?" with **Install**; on confirm it copies and reports the folder. `createList` and `createLesson` first offer `installSkill` if the skill is missing, then open a terminal named **Feature Trail** in the workspace folder and send the command. When `claude` is not on the path they show the command with a **Copy** button instead. The empty-state welcome text gains two steps with buttons: **1. Install the Claude skill**, **2. Create the feature list**. The panel's `create` and `refresh` messages run `createLesson`; `copy` puts the command on the clipboard.
- [ ] **Step 5: Verify by hand** in the development host: with the skill folder renamed away, the empty state shows both steps; Install asks first, then the folder exists; Create lesson on `list-notes` opens a visible terminal with `claude "/feature-trail list-notes"` typed and nothing hidden running. Restore the folder name afterwards.
- [ ] **Step 6:** Run `npm test`. Expected: all PASS. Commit: `Add Claude skill install and lesson creation`.

### Task 9: Package and try on a real project

**Files:**
- Create: `README.md`
- Modify: `.vscodeignore`, `package.json`

- [ ] **Step 1:** Write `README.md`: what it is, the two setup steps, the three commands, what creating a lesson costs (Claude usage, in a visible terminal) and that opening one costs nothing, commit or ignore `.featuretrail/`, the limits of this version (straight-line lessons, Claude Code only, first folder of a multi-root workspace). `.vscodeignore` keeps `dist/`, `media/`, `skill/`, `README.md`, `LICENSE.txt`, `package.json` and drops everything else.
- [ ] **Step 2:** `npm test && npm run build && npx vsce package`. Expected: all tests pass and `feature-trail-0.1.0.vsix` is listed containing `dist/extension.js`, `media/` and `skill/feature-trail/` with five files.
- [ ] **Step 3:** `code --install-extension feature-trail-0.1.0.vsix`. Open `sample/` in a normal window and confirm the list and the lesson work from the packaged build.
- [ ] **Step 4:** Ask the owner which real project to use. In that project run `/feature-trail` then `/feature-trail <one feature>` in Claude Code, confirm the checker printed `OK`, and walk the lesson end to end with the owner. Record anything unclear as follow-up notes in `docs/notes.md`; do not fix them in this plan.
- [ ] **Step 5:** Commit: `Add README and package version 0.1.0`.
