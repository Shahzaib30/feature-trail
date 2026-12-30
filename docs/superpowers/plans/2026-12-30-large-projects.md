# Feature Trail 0.2 (Large Projects) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A large project lists up to 80 features sorted into areas, and the reader always sees whether a lesson exists, is being written or is missing.

**Architecture:** The `group` field of `index.json` becomes a free-text area name; the list view draws one collapsible group per area. A small tracker (`src/writing.ts`, no `vscode`) remembers which Claude requests are under way; it is cleared when the file appears and marked stopped when the terminal closes. The list and the lesson panel read that tracker. Everything that can be decided without `vscode` lives in a pure module with tests.

**Tech Stack:** TypeScript, VS Code extension API `^1.90.0`, vitest, esbuild. The skill is Markdown plus plain JavaScript (`lib.mjs`, `check.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-30-large-projects-design.md`. The 0.1 spec `docs/superpowers/specs/2026-12-27-feature-trail-design.md` still holds wherever this one is silent.

## Global Constraints

- `version` stays `1` in both file kinds. A list written by 0.1 must load and look as it did.
- `group` is any text of 1 to 40 characters after trimming, with no line break. It defaults to `Features`. `Behind the scenes` is the only fixed name.
- The skill lists up to 80 features in a large project, in areas of 3 to 12 features, at most 12 areas.
- Claude is only ever started in a visible terminal, by a user click. The extension never answers Claude's questions.
- The extension makes no network request and has no runtime npm dependencies. Lesson files are never written by the extension.
- Colours come from VS Code theme variables (`--vscode-*`).
- Modules that tests load must not import `vscode`.
- Before each commit: `npm test`, `npx tsc -p .` and `npm run build` all pass.
- Commit messages are one plain sentence and carry no co-author line.
- Do not start VS Code or Claude Code. Checks by hand are done by the controller.
- Wording shown to the reader is plain: short sentences, no jargon. Copy given in this plan is used exactly.

## Review Focus

1. A 0.1 list (groups `Features` and `Behind the scenes`, up to 20 features) shows both groups open, in that order (Task 1 and Task 3 tests).
2. An area name that is only spaces, longer than 40 characters or holds a line break is rejected with an error naming the field (Task 1).
3. `Behind the Scenes` in another letter case, or listed first in the file, is still the last group (Task 1).
4. The reader closes the terminal and asks again, or the lesson appears after the terminal was closed: the state follows (Task 2).
5. While a lesson file is half-written and not valid JSON for a moment, the panel keeps saying it is being written and does not show "cannot be shown" (Task 3).

---

### Task 1: Areas in the file format and the skill

**Files:**
- Modify: `skill/feature-trail/lib.mjs`, `skill/feature-trail/check.mjs`, `skill/feature-trail/SKILL.md`, `skill/feature-trail/format.md`, `src/core/types.ts`, `src/featuresView.ts`
- Create: `src/featureGroups.ts`
- Test: `test/validate.test.ts`, `test/check.test.ts`, `test/skill.test.ts`, `test/featureGroups.test.ts`

**Interfaces:**
- Produces, in `lib.mjs`: `DEFAULT_GROUP = 'Features'`, `BEHIND_THE_SCENES = 'Behind the scenes'`, `MAX_GROUP = 40`, `MAX_FEATURES = 80`, `MAX_AREAS = 12`. `GROUPS` is removed.
- Produces, in `src/core/types.ts`: `export type Group = string;`
- Produces, in `src/featureGroups.ts`: `groupNames(features: readonly { group: string }[]): string[]`: each name once, in order of first appearance, with any name equal to `Behind the scenes` ignoring case moved to the end.

- [ ] **Step 1: Write the failing tests.**
  - `test/validate.test.ts`: replace the `unknown group` row. New tests: `group: 'Client portal'` is valid and kept; `'  Billing '` is valid and stored as `'Billing'`; `'   '`, a 41-character name and `'A\nB'` each give an error that contains `features[0].group`; a 40-character name is valid; a number gives an error naming the field. The default test still expects `'Features'`.
  - `test/featureGroups.test.ts`: `groupNames` of groups `['Clients','Billing','Clients']` is `['Clients','Billing']`; `['Behind the scenes','Clients']` is `['Clients','Behind the scenes']`; `['Behind the Scenes','Clients']` is `['Clients','Behind the Scenes']`; `[]` is `[]`; `['Features','Behind the scenes']` is unchanged.
  - `test/check.test.ts` (on a temp copy of `sample/`, as the other tests there): an index with 81 features gives a warning `.featuretrail/index.json: 81 features; the limit is 80` and still no problem; 13 different areas give `.featuretrail/index.json: 13 areas; aim for at most 12`.
  - `test/skill.test.ts`: `SKILL.md` contains `80` and the word `areas`, and no longer contains `never write more than 20`; neither `SKILL.md` nor `format.md` contains `Start here`.
- [ ] **Step 2:** Run `npx vitest run test/validate.test.ts test/featureGroups.test.ts test/check.test.ts test/skill.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the validation, the two checker warnings, `Group = string` and `groupNames`. In `src/featuresView.ts`, `getChildren()` at the root returns `groupNames(this.features.map(({ feature }) => feature))`; nothing else in that file changes in this task.
- [ ] **Step 4:** Edit the skill text.
  - `SKILL.md`, "Finding the features": keep the test sentence and where to look. Replace the two group bullets and the "Aim for 5 to 15" paragraph with these rules, in the file's own plain style: a small project has 5 to 15 features, in the groups `Features` and `Behind the scenes`; when a project has more than 15, list every feature a user can reach, up to 80, and sort them into areas of 3 to 12 features, at most 12 areas; name an area as the app's own menu or navigation names it (examples: Clients, Billing, Client portal), 1 to 3 words; `Behind the scenes` stays the one group for what nobody clicks; put the areas and the features inside them in the order a user meets them; if 80 is not enough, keep what a user meets first and say in the reply what was left out.
  - "Running `/feature-trail` again": add that features may move to a new area, and that `id` and `lesson` never change when they do.
  - "For `all`": add, after the sorting rules: when more than 10 lessons are to be written, tell the user how many and ask before writing the first.
  - Rename "Start here" to "the first line" in `SKILL.md` (three places) and `format.md` (one place); the field name `start` stays.
  - `format.md`, `group` row: "The area the feature belongs to, 1 to 40 characters, such as `Clients`. Use `Features` in a small project. `Behind the scenes`, spelled exactly so, is for what nobody clicks."
- [ ] **Step 5:** Run `npm test`, `npx tsc -p .`, `npm run build`, `node skill/feature-trail/check.mjs sample`. Expected: all pass, `OK: 3 features, 1 lesson`.
- [ ] **Step 6:** Commit: `Let the feature list use named areas and up to 80 features`.

### Task 2: Know when Claude is writing

**Files:**
- Create: `src/writing.ts`
- Modify: `src/claude.ts`, `src/claudeCommands.ts`, `src/extension.ts`, `package.json`
- Test: `test/writing.test.ts`, `test/claude.test.ts`

**Interfaces:**
- Produces, in `src/writing.ts` (no `vscode`):

```ts
/** The key for the feature list. It can never be a feature id. */
export const LIST_KEY = '*list';
export type WritingStatus = 'writing' | 'stopped';
export class Writing {
  constructor(onChange: () => void);
  /** A request was started. `stamp` says what the file was like then; undefined when there was none. */
  start(key: string, stamp: string | undefined): void;
  /** The terminal of the request was closed. Only changes a key that is 'writing'. */
  stop(key: string): void;
  /** Forgets every key for which `done(key, stamp)` is true, also a stopped one. Returns those keys. */
  settle(done: (key: string, stamp: string | undefined) => boolean): string[];
  status(key: string): WritingStatus | undefined;
}
```
  `onChange` is called once after any call that changed a status, and not otherwise.
- Produces, in `src/claude.ts`: `skillCurrent(srcDir: string, destDir: string): boolean` (every skill file exists in `destDir` with the same bytes as in `srcDir`) and `fileStamp(path: string): string | undefined` (`"<mtimeMs>:<size>"`, undefined when the file cannot be read).
- Produces: command `featureTrail.updateList`, title `Update Feature List`, category `Feature Trail`, icon `$(sparkle)`.
- Changes: `registerClaudeCommands(extensionUri, root, writing: Writing)`.

- [ ] **Step 1: Write the failing tests.**
  - `test/writing.test.ts`: `status` is undefined at first; after `start('a', undefined)` it is `'writing'` and `onChange` ran once; `stop('a')` gives `'stopped'`; `stop('b')` on an unknown key changes nothing and does not call `onChange`; `start('a', …)` after a stop gives `'writing'` again; `settle` passes each key with the stamp given at `start`, removes the keys for which the callback returns true, returns them, and calls `onChange` once only if it removed any; a stopped key is settled too; `'a'` and `'b'` are independent; `LIST_KEY` does not match `ID_PATTERN` from `lib.mjs`.
  - `test/claude.test.ts`: `skillCurrent` is true after `copySkill` into a temp folder, false when one file is missing, and false when one file's content differs; `fileStamp` is undefined for a missing file and changes when the file is written again with a different length.
- [ ] **Step 2:** Run `npx vitest run test/writing.test.ts test/claude.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/writing.ts` and the two functions in `src/claude.ts`. Run the tests. Expected: PASS.
- [ ] **Step 4:** Wire `src/claudeCommands.ts`.
  - Skill check in `ask()`: when the skill is not installed, behave as now. When it is installed but `skillCurrent` is false, ask with the modal `The Feature Trail skill in ~/.claude/skills/feature-trail is older than this version of Feature Trail. Update it?` and the button `Update`; if the reader declines, carry on with the old skill. `installSkill()` run as a command uses the same wording when the skill is installed and not current, and reports `The Feature Trail skill is up to date.` without copying when it is current.
  - `featureTrail.updateList`: when `.featuretrail/index.json` exists in the project, first show the modal `Claude Code will read the project again and update the feature list. Lessons already written are kept.` with the button `Update`; without the file it behaves as `featureTrail.createList`.
  - After a terminal is created: `writing.start(key, fileStamp(path))`, where the key is the feature id and the path its `.featuretrail/lessons/<id>.json`, or `LIST_KEY` and `.featuretrail/index.json`. Remember which terminal belongs to which key; on `vscode.window.onDidCloseTerminal` call `writing.stop(key)`. A newer request for the same key replaces the older terminal in that record, so closing the older one does nothing.
  - When Claude Code is not found, nothing is started and `writing` is not touched.
- [ ] **Step 5:** Wire `src/extension.ts`: create `const writing = new Writing(() => { view.refresh(); panel.redraw(); })` (add a public `redraw()` to `LessonPanel` that calls its `render()`), pass it to `registerClaudeCommands`, and after every load that is applied call `writing.settle(...)` with this rule: a feature key is done when the model has a `lesson` for that feature and `fileStamp` of its lesson file differs from the stamp given; `LIST_KEY` is done when `model.state === 'ok'` and the stamp of `index.json` differs. Export that rule as a pure function `isWritten(key, stamp, model, stampNow: (key: string) => string | undefined): boolean` in `src/writing.ts` with tests: no lesson yet gives false; a lesson whose stamp is unchanged (a refresh not yet written) gives false; a lesson with a new stamp gives true; a feature with `lessonError` and no `lesson` gives false; the list with state `invalid` gives false.
- [ ] **Step 6:** `package.json`: add the command; show it in `view/title` of `featureTrail.features` when `featureTrail.state == ok`, group `navigation`, before Refresh. `featureTrail.createList` keeps its title and stays in the palette.
- [ ] **Step 7:** Run `npm test`, `npx tsc -p .`, `npm run build`. Expected: all pass.
- [ ] **Step 8:** Commit: `Track Claude requests and offer to update the list and the skill`.

### Task 3: Show the state in the list and the panel

**Files:**
- Modify: `src/featureItem.ts`, `src/featureGroups.ts`, `src/featuresView.ts`, `src/viewMessage.ts`, `src/lessonHtml.ts`, `src/lessonView.ts`, `src/lessonPanel.ts`, `src/extension.ts`, `media/lesson.css`, `package.json`
- Test: `test/featureItem.test.ts`, `test/featureGroups.test.ts`, `test/viewMessage.test.ts`, `test/lessonHtml.test.ts`, `test/lessonView.test.ts`

**Interfaces:**
- Consumes: `Writing`, `WritingStatus`, `LIST_KEY` from `src/writing.ts`; `groupNames` from `src/featureGroups.ts`.
- Produces, in `src/featureItem.ts` (replacing `featureIcon`):

```ts
export type FeatureState = 'writing' | 'broken' | 'changed' | 'finished' | 'ready' | 'none';
export function featureState(
  resolved: Pick<ResolvedFeature, 'stale' | 'lessonError' | 'lesson'>,
  finished: boolean,
  writing: WritingStatus | undefined,
): FeatureState;
export const FEATURE_LOOK: Record<FeatureState, { icon: string; text: string }>;
```
  The first that applies wins: `writing` (status is `'writing'`), `broken` (`lessonError` set), `changed` (`stale`), `finished`, `ready` (has a lesson), `none`. Looks: writing `loading~spin` / `being written…`; broken `warning` / `cannot be shown`; changed `warning` / `code changed`; finished `pass` / `finished`; ready `book` / `lesson ready`; none `dash` / `no lesson yet`.
- Produces, in `src/featureGroups.ts`: `groupDescription(count: number): string` (`1 feature`, `6 features`) and `startsOpen(groupIndex: number, featureCount: number): boolean` (true when `featureCount <= 20` or `groupIndex === 0`).
- Changes: `viewMessage(model: TrailModel, list: WritingStatus | undefined): string | undefined`; `LessonView` gains `writing?: WritingStatus`; `PanelState` gains it too.

- [ ] **Step 1: Write the failing tests.**
  - `test/featureItem.test.ts`: one test per row of the order above, including: writing wins over a broken lesson (Review Focus 5); `'stopped'` is not `writing`; a stale feature without a lesson is `changed`. `FEATURE_LOOK` has the six icon and text pairs exactly.
  - `test/featureGroups.test.ts`: `groupDescription(1)` and `(6)`; `startsOpen(1, 20)` true, `startsOpen(1, 21)` false, `startsOpen(0, 80)` true.
  - `test/viewMessage.test.ts`: with list status `'writing'` and state `none`: `Claude is writing the feature list. Look at the terminal.`; with `'writing'` and state `ok`: `Claude is updating the feature list. Look at the terminal.`; with `'stopped'` the result is the same as with undefined; state `invalid` with `'writing'` gives the writing text for `none`, not the error.
  - `test/lessonHtml.test.ts`, for a feature without a lesson and with Claude found:
    - no status: heading `No lesson yet`; the paragraph `Claude Code can write one. It opens a terminal, reads this feature's code and writes the steps. It takes about a minute and may ask permission to save the file: answer yes.`; buttons in this order: `Create lesson` (primary), `Open first line`. The text `Start here` appears nowhere.
    - `'writing'`: heading `Claude is writing this lesson…`; the paragraph `Look at the terminal. If Claude asks permission to save the file or run the check, answer yes. This page changes to the lesson when it is ready.`; one button, `Open first line`; no `Create lesson` button; and no "cannot be shown" text even when `lessonError` is set.
    - `'stopped'`: the paragraph `The terminal was closed before the lesson was written.` above the no-status content, with `Create lesson`.
    - a lesson that exists, with `'writing'`: a note `Claude is writing this lesson again. Look at the terminal.` is shown, and no `Refresh` button; with no status the page is as in 0.1.
    - the existing cases keep passing with `Start here` replaced by `Open first line`: the line gone (button disabled), a newer lesson (that button only), Claude not found (the command to copy).
  - `test/lessonView.test.ts`: `toLessonView` passes `writing` through.
- [ ] **Step 2:** Run those five test files. Expected: FAIL.
- [ ] **Step 3:** Implement the pure modules and `lessonHtml.ts`. The spinner beside the "writing" heading is CSS only, in `media/lesson.css`, coloured with `--vscode-progressBar-background`, and still when `prefers-reduced-motion: reduce`.
- [ ] **Step 4:** `src/featuresView.ts`: the constructor also takes the `Writing`. A group item has the id `group:<name>`, the description `groupDescription(count)` and is `Expanded` or `Collapsed` by `startsOpen`. A feature item gets its icon and description from `FEATURE_LOOK[featureState(...)]`; its tooltip is the summary, then `Some of this code has changed.` and the lesson error when they apply. `show()` keeps the model, and both `show()` and `refresh()` set the message with `viewMessage(model, writing.status(LIST_KEY))`, so the text follows a request that starts or ends between two loads.
- [ ] **Step 5:** `src/lessonPanel.ts`: take a `status: (featureId: string) => WritingStatus | undefined` in the constructor and put it in the view. In `update(model)`: when the shown feature had no lesson and the new model has one, call `select(0)` instead of `render()`, so the lesson opens at step 1 with its code. `src/extension.ts` passes the two new arguments.
- [ ] **Step 6:** `package.json`: the title of `featureTrail.startHere` becomes `Open First Line`. No command id changes.
- [ ] **Step 7:** Run `npm test`, `npx tsc -p .`, `npm run build`. Expected: all pass.
- [ ] **Step 8:** Commit: `Show each feature's state and explain Create lesson`.

### Task 4: README, version 0.2.0 and package

**Files:**
- Modify: `README.md`, `package.json`, `package-lock.json`, `docs/superpowers/specs/2026-12-27-feature-trail-design.md`

- [ ] **Step 1:** `README.md`: replace every `Start here` with `Open first line`; in the part about using it, describe the five states a feature shows in the list (the table in the spec, in words), what happens after **Create lesson** (terminal, about a minute, permission questions, the page changes by itself), the **Update Feature List** button and that it asks first, and that a large project is sorted into areas with up to 80 features. In the limits section, remove nothing that is still true. Add a short "What changed in 0.2" list at the end with these four points.
- [ ] **Step 2:** In the 0.1 spec, add one line under its title: `Superseded in part by 2026-12-30-large-projects-design.md (groups, the feature limit, the no-lesson panel).`
- [ ] **Step 3:** Set the version to `0.2.0` with `npm version 0.2.0 --no-git-tag-version`.
- [ ] **Step 4:** Run `npm test && npx tsc -p . && npm run package`. Expected: all tests pass and `feature-trail-0.2.0.vsix` is listed with `dist/extension.js`, `media/` (3 files) and `skill/feature-trail/` (5 files), and nothing from `src/`, `test/`, `docs/` or `sample/`.
- [ ] **Step 5:** Commit: `Describe 0.2 in the README and set version 0.2.0`. The `.vsix` is not committed.
