# Feature Trail 0.3 (Whole Project) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A large project lists every feature, the reader can ask for a missing one, lessons have a step for every important moment, Claude runs on a fast model, and the page says when Claude has exited.

**Architecture:** The skill builds a list in a work file and the checker puts it in place with `--finish`, so `index.json` changes once per run and the 0.2 request tracker stays correct. The extension builds one command line from a typed request (`Ask`) and a model setting, starts it in a terminal that add-ons do not type into, and uses VS Code's shell integration to learn when it ends. The lesson page gains room for 30 steps and a "write again" button.

**Tech Stack:** TypeScript, VS Code extension API `^1.93.0`, vitest, esbuild. The skill is Markdown plus plain JavaScript (`lib.mjs`, `check.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-30-whole-project-design.md`. Read it before any task; its numbered sections are cited below as "spec §N". The 0.2 spec `docs/superpowers/specs/2026-12-30-large-projects-design.md` holds wherever this one is silent.

## Global Constraints

- `version` stays `1` in both file kinds. A list or lesson written by 0.1 or 0.2 must load and look as it did.
- A feature may have `"asked": true`; optional, a boolean when present.
- A lesson has 1 to 30 steps by the checker's rule; fewer than 4 is a warning.
- There is no limit on features or areas anywhere in code, skill or documents.
- The work file is `.featuretrail/index.next.json`. The extension never reads it.
- Claude is only ever started in a visible terminal, by a user click. The extension never answers Claude's questions.
- Text typed by the reader reaches the shell only inside double quotes and only when it is 1 to 80 characters of letters, marks, digits, spaces and `- _ , . / +`.
- The extension makes no network request and has no runtime npm dependencies. Lesson files are never written by the extension.
- Colours come from VS Code theme variables (`--vscode-*`).
- Modules that tests load must not import `vscode` (`src/claude.ts`, `src/writing.ts`, `src/lessonHtml.ts`, `src/lessonView.ts`, `src/viewMessage.ts`, `src/core/*`).
- Before each commit: `npm test`, `npx tsc -p .` and `npm run build` all pass.
- Commit messages are one plain sentence and carry no co-author line.
- Do not start VS Code or Claude Code. Checks by hand are done by the controller.
- Wording shown to the reader is plain: short sentences, no jargon. Copy given in this plan or the spec is used exactly.

## Review Focus

1. Add-box text with `"`, `$`, a backtick, `;`, `!`, `%`, a line break, or 81 characters is refused and nothing starts; Urdu or accented letters are accepted (Task 3).
2. `--finish` with an invalid work file leaves `index.json` byte for byte as it was and keeps the work file (Task 1).
3. `--finish` when a lesson file was deleted by hand: the feature loses its `lesson` value instead of the list failing the check (Task 1).
4. A model setting such as `sonnet; rm -rf ~` or one with a space or a quote starts nothing and shows the error (Task 3).
5. Claude exits a moment after writing the file: no "stopped" sentence and no notification (Task 4).

---

### Task 1: The file rules and `--finish`

**Files:**
- Modify: `skill/feature-trail/lib.mjs`, `skill/feature-trail/check.mjs`, `src/core/types.ts`
- Test: `test/validate.test.ts`, `test/check.test.ts`

**Interfaces:**
- Produces: `lib.mjs` no longer exports `MAX_FEATURES` or `MAX_AREAS`; it exports `MAX_STEPS = 30`. `Feature` (in `lib.mjs` typedefs and `src/core/types.ts`) gains `asked?: boolean`.
- Produces: `check.mjs` exports `finishList(root: string, now?: Date): { problems: string[], warnings: string[] }` beside the unchanged `runCheck(root)`.
- Produces: command line `node check.mjs <root> --finish`.

- [ ] **Step 1: Write failing tests in `test/validate.test.ts`**
  - `"asked": true` and `"asked": false` are accepted and kept on the feature; `"asked": "yes"` gives the error `features[0].asked: must be true or false`; a feature without it has no `asked` key.
  - A lesson with 30 steps is valid; with 31 the error is `steps: must have 1 to 30 steps`.
  - A list of 200 features in 30 areas is valid.

- [ ] **Step 2: Write failing tests in `test/check.test.ts`** (same temp-folder style as the file has)
  - A list of 81 features in 13 areas gives no warning.
  - A lesson of 3 steps warns `<lesson path>: 3 steps; a trigger, a save or a result is probably missing`; a lesson of 10 and one of 30 give no warning.
  - `finishList`, work file invalid (not JSON; and valid JSON breaking a rule): problems start with `.featuretrail/index.next.json:`, `index.json` is byte-identical, the work file is still there.
  - `finishList`, work file valid: `index.json` now holds the work file's features in order; the work file is gone; no `index.json.tmp` or other file is left in `.featuretrail/`; a feature whose `lessons/<id>.json` exists has `"lesson": "lessons/<id>.json"` even if the work file had none; a feature whose work-file entry had a `lesson` value but whose file does not exist has no `lesson` key; a field the validator does not know (for example `"note": "x"` on a feature) is still in `index.json`.
  - `finishList`, work file valid, old `index.json` had `a` and `b` with `"asked": true` and the new list has only `a`: warnings are exactly `['asked feature b is not in the new list']`. An old `index.json` that is missing or invalid gives no warning and no problem.
  - `finishList`, no work file: `index.json` content unchanged and its modification time equals the `now` passed in; with no `index.json` either, nothing is created and nothing is reported.
  - Run as a program (`node check.mjs <root> --finish`): with a valid work file it prints the usual `OK: ...` line and exits 0; with an invalid one it prints the problems, exits 1 and does not print `OK`; warnings go to stderr with the `warning: ` prefix; `--finish` before the root (`check.mjs --finish <root>`) works the same; without `--finish` a work file is ignored.

- [ ] **Step 3: Run `npx vitest run test/validate.test.ts test/check.test.ts`** — expected: the new tests fail.

- [ ] **Step 4: Implement.** In `lib.mjs`: remove the two constants, set and export `MAX_STEPS = 30`, read `asked` in `feature()`. In `check.mjs`: drop the two list warnings, change the step warning to below 4 only, add `finishList` following spec §1 "Finishing a list" (write the new `index.json` from the parsed work-file object, not from the validated value, as `JSON.stringify(data, null, 2)` plus a final newline, to a temporary file in `.featuretrail/` and rename it over `index.json`), and read `--finish` from anywhere in the arguments; the root is the first argument that does not start with `--`, default `.`. With `--finish`, run `finishList` first and `runCheck` only when it reported no problems. Add `asked?: boolean` to `Feature` in `src/core/types.ts`.

- [ ] **Step 5: Run `npm test`, `npx tsc -p .`, `npm run build`** — expected: all pass. Tests elsewhere that used the removed constants or the old warning texts are updated to the new rules, not deleted.

- [ ] **Step 6: Commit** — `Let lists and lessons grow and let the checker put a finished list in place`

---

### Task 2: The skill text

**Files:**
- Modify: `skill/feature-trail/SKILL.md`, `skill/feature-trail/format.md`
- Test: `test/skill.test.ts`

**Interfaces:**
- Consumes: `node check.mjs <root> --finish` and the `asked` field from Task 1.
- Produces: the skill command `/feature-trail add <words>` that Task 3 starts.

- [ ] **Step 1: Write failing assertions in `test/skill.test.ts`.** `SKILL.md` contains each of: `/feature-trail add`, `index.next.json`, `--finish`, `"asked": true`, `at most 30`, `Nothing important on this path was left out.`, `Left out:`. It contains none of: `up to 80`, `at most 12 areas`, `4 to 9`, `If 80 is not enough`. `format.md` contains `asked`, `index.next.json` and `at most 30`, and none of `4 to 9`, `more than 80`, `more than 12 areas`.

- [ ] **Step 2: Run `npx vitest run test/skill.test.ts`** — expected: fail.

- [ ] **Step 3: Rewrite the affected parts of `SKILL.md`.** The requirements are spec §1 (every bullet under "Skill", and that every list command ends with `--finish`), spec §2 "In the skill" and "An asked feature at an update", and spec §3 "Choose the steps". Keep the file's voice: plain sentences, the reason beside each rule, no capital-letter commands. Specifically:
  - the command table gains the `add` row;
  - "Which feature is meant" gains the `add` rule and says a feature that is not in the list can be added with `/feature-trail add <words>`;
  - "Running `/feature-trail` again" and "Finding the features" describe the work file, the area-by-area order, the unfinished work file found at the start, areas of 3 to 20 features with no limit on features or areas, and the asked features;
  - a new section "Adding what the user asks for" holds the `add` rules;
  - "2. Choose 4 to 9 steps" becomes "2. Choose the steps" with the spec's rules and the closing line of the reply;
  - the last step ("check") says which command ends a list command (`--finish`) and which ends a lesson command (the plain check), and what to do after the warning `asked feature <id> is not in the new list`;
  - the 0.2 hints that still hold stay (checker first on an update; a search result is enough for a first line; `all` asks above 10 lessons).

- [ ] **Step 4: Update `format.md`:** the `asked` row in the feature table; `steps` is "A list of steps in the order the code runs, at most 30"; the work file and what `--finish` does to it; the warning lines the checker can print now (the two from Task 1) in place of the removed ones.

- [ ] **Step 5: Read both files top to bottom once** and remove any sentence that contradicts another after the edits (limits, where the list is written, when the checker runs).

- [ ] **Step 6: Run `npm test`, `npx tsc -p .`, `npm run build`** — expected: all pass.

- [ ] **Step 7: Commit** — `Teach the skill the whole list, asked features and fuller lessons`

---

### Task 3: Requests: the model, Add a Feature, and a terminal of our own

**Files:**
- Modify: `src/claude.ts`, `src/writing.ts`, `src/claudeCommands.ts`, `src/lessonPanel.ts` (only where it builds the command to copy), `package.json`
- Test: `test/claude.test.ts`, `test/writing.test.ts`

**Interfaces:**
- Produces, in `src/claude.ts`:
  - `export type Ask = { kind: 'list' } | { kind: 'lesson'; featureId: string } | { kind: 'add'; words: string }`
  - `export function validModel(value: string): boolean`
  - `export function addWords(input: string): string | undefined` — the trimmed text when it is allowed, otherwise `undefined`
  - `export function claudeCommand(ask: Ask, model: string): string` — replaces the 0.2 signature; throws on a bad id, bad words or bad model
  - `export function terminalName(ask: Ask): string` — replaces the 0.2 signature
- Produces, in `src/writing.ts`:
  - `export const askKey = (ask: Ask): string` — the feature id for a lesson, `LIST_KEY` otherwise
  - `export function blockedByList(ask: Ask, listStatus: WritingStatus | undefined): boolean`
- Produces: command `featureTrail.addFeature`; setting `featureTrail.model`.

- [ ] **Step 1: Write failing tests in `test/claude.test.ts`**

```ts
expect(claudeCommand({ kind: 'list' }, 'sonnet')).toBe('claude --model "sonnet" "/feature-trail"');
expect(claudeCommand({ kind: 'lesson', featureId: 'add-note' }, '')).toBe('claude "/feature-trail add-note"');
expect(claudeCommand({ kind: 'add', words: 'integrations' }, 'sonnet[1m]')).toBe(
  'claude --model "sonnet[1m]" "/feature-trail add integrations"',
);
expect(() => claudeCommand({ kind: 'add', words: 'a"; rm -rf ~' }, '')).toThrow();
expect(() => claudeCommand({ kind: 'list' }, 'sonnet; rm -rf ~')).toThrow();
```

  - `validModel`: true for `''`, `sonnet`, `claude-sonnet-5-6`, `sonnet[1m]`, `us.anthropic.claude-sonnet-5-6-v1:0`, `a/b@c_d`; false for `son net`, `a"b`, `` a`b ``, `a$b`, `a;b`, a line break, and 101 characters.
  - `addWords`: `'  integrations  '` gives `'integrations'`; `'export clients to CSV, v2.1 +more/less_x-y'` is returned unchanged; `'انضمام'` and `'intégrations'` are returned; `undefined` for `''`, `'   '`, 81 characters, and any text holding one of `" ' $ ; ! % & | < > ( ) { } * ? ~ # \` a backtick, a tab or a line break. An 80-character text is returned.
  - `terminalName`: `Feature Trail: feature list`, `Feature Trail: add-note`, `Feature Trail: add feature`.
  - `claudeCommand` for a lesson still throws on an id that is not a feature id.

- [ ] **Step 2: Write failing tests in `test/writing.test.ts`** — `askKey` for the three kinds; `blockedByList` is true only for a lesson ask while the list status is `'writing'` (false for `'stopped'`, `undefined`, and for list and add asks).

- [ ] **Step 3: Run `npx vitest run test/claude.test.ts test/writing.test.ts`** — expected: fail.

- [ ] **Step 4: Implement the pure functions.** Allowed characters for `addWords`, as one Unicode regular expression over the whole trimmed text: letters, marks, digits, the space character, and `- _ , . / +`. Allowed for `validModel`: letters, digits and `. - _ : / @ [ ]`, 0 to 100 characters.

- [ ] **Step 5: `package.json`.** Add under `contributes.configuration` (title `Feature Trail`) the property `featureTrail.model`: type `string`, default `sonnet`, description `The Claude model that writes lists and lessons. "sonnet" is fast. Leave it empty to use Claude Code's own default model.` Add the command `featureTrail.addFeature`, title `Add a Feature`, the same category as the other commands, icon `$(add)`, and a `view/title` entry with `when: view == featureTrail.features && featureTrail.state == ok` and `group: navigation@0`.

- [ ] **Step 6: `src/claudeCommands.ts`.** `ask` takes an `Ask`. In this order: no project folder; already writing this key (0.2 message); `blockedByList` → information message `Claude is updating the feature list. Ask for the lesson when it is done.` and nothing starts; read the setting (`featureTrail.model`, trimmed) and when it is not a `validModel` show the error `The setting featureTrail.model is not a model name.` and start nothing; then the 0.2 order (repeat, skill question, Claude not found, terminal). The terminal is created with `{ name: terminalName(ask), cwd: root, hideFromUser: true, isTransient: true }` and shown at once. `featureTrail.addFeature`: when the list is already being written, the 0.2 "already writing" message; otherwise `showInputBox` with title `Add a feature`, prompt `What is missing from the list? Claude Code looks for it in the code and adds it.`, placeholder `For example: integrations`, and a `validateInput` that returns `Use letters, numbers and spaces, up to 80 characters.` when the text is not blank and `addWords` refuses it; a blank or dismissed box starts nothing; otherwise `ask({ kind: 'add', words })`. The existing commands pass `{ kind: 'list' }` and `{ kind: 'lesson', featureId }`.

- [ ] **Step 7: The command to copy.** Wherever the lesson page is given the command text for a reader without Claude Code, build it with the current setting; when the setting is not a valid model, build it with `''`.

- [ ] **Step 8: Run `npm test`, `npx tsc -p .`, `npm run build`** — expected: all pass.

- [ ] **Step 9: Commit** — `Add a model setting and an Add a Feature box, and keep add-ons out of the terminal`

---

### Task 4: Saying when Claude has exited

**Files:**
- Create: `src/runInTerminal.ts`
- Modify: `src/writing.ts`, `src/claudeCommands.ts`, `src/lessonHtml.ts`, `src/lessonView.ts` and `src/lessonPanel.ts` (to carry the reason to the page), `package.json`, `package-lock.json`
- Test: `test/writing.test.ts`, `test/lessonHtml.test.ts`

**Interfaces:**
- Consumes: `Ask`, `askKey` from Task 3.
- Produces, in `src/writing.ts`: `export type StopReason = 'closed' | 'exited'`; `Writing.stop(key: string, by: StopReason = 'closed'): void`; `Writing.stoppedBy(key: string): StopReason | undefined` (defined only while the status is `'stopped'`). `WritingStatus` stays `'writing' | 'stopped'`.
- Produces, in `src/runInTerminal.ts` (imports `vscode`): `export function runInTerminal(terminal: vscode.Terminal, command: string, onEnd: () => void): vscode.Disposable`.
- Produces: `LessonView` gains `stoppedBy?: StopReason`.

- [ ] **Step 1: Write failing tests in `test/writing.test.ts`** — after `start` then `stop(key, 'exited')`: status `'stopped'`, `stoppedBy` `'exited'`, `onChange` called once; `stop(key)` gives `'closed'`; `stop` on a key that was already settled or never started changes nothing and does not call `onChange` (Review Focus 5); a new `start` clears `stoppedBy`; `settle` forgets a key stopped by `'exited'` when its file is there.

- [ ] **Step 2: Write failing tests in `test/lessonHtml.test.ts`** — a feature with no lesson, `writing: 'stopped'`, `stoppedBy: 'exited'` shows `Claude stopped before the lesson was written. The terminal shows why.` and not the terminal-closed sentence, with the same buttons as the 0.2 stopped state (Create lesson; Refresh for a broken file); with `stoppedBy: 'closed'` or none, the 0.2 sentence `The terminal was closed before the lesson was written.` is shown as before.

- [ ] **Step 3: Run the two test files** — expected: fail.

- [ ] **Step 4: Implement the tracker and page changes**, and carry `stoppedBy` from the tracker to `LessonView` the way `writing` is carried.

- [ ] **Step 5: `package.json`:** `engines.vscode` becomes `^1.93.0`; run `npm install --save-dev @types/vscode@~1.93.0` so that `package-lock.json` follows.

- [ ] **Step 6: `src/runInTerminal.ts`.** If the terminal has no `shellIntegration` yet, wait for `window.onDidChangeTerminalShellIntegration` for this terminal, at most 3000 ms. With integration: `terminal.shellIntegration.executeCommand(command)`, then call `onEnd` once, at the first `window.onDidEndTerminalShellExecution` whose `terminal` is this terminal (match the terminal, not the execution object). Without integration after the wait: `terminal.sendText(command, true)` and `onEnd` is never called. If the terminal was closed during the wait (`exitStatus` is set), do nothing. The returned disposable stops the waiting and the listening.

- [ ] **Step 7: `src/claudeCommands.ts`.** The tracker is started before the command, as in 0.2. Start the command with `runInTerminal`. In `onEnd`: wait 1000 ms (longer than the reload delay, so a file written just before the exit has been seen), then, only if this is still the newest request for its key and `writing.status(key) === 'writing'`: `writing.stop(key, 'exited')`, and for the list key also show the information message `Claude stopped before the feature list was changed. The terminal shows why.` Closing the terminal keeps its 0.2 handling and disposes the listener. As after a closed terminal, the request is forgotten so that asking again at once is not a repeat.

- [ ] **Step 8: Run `npm test`, `npx tsc -p .`, `npm run build`** — expected: all pass.

- [ ] **Step 9: Commit** — `Say when Claude has exited before writing what was asked`

---

### Task 5: The lesson page, the README and the version

**Files:**
- Modify: `src/lessonHtml.ts`, `src/lessonPanel.ts`, `media/lesson.js`, `media/lesson.css`, `README.md`, `package.json`, `docs/superpowers/specs/2026-12-30-large-projects-design.md` (one "superseded in part" line under its title, as 0.1's spec has)
- Test: `test/lessonHtml.test.ts`

**Interfaces:**
- Consumes: the commands and messages of Tasks 3 and 4.
- Produces: page action `'rewrite'`.

- [ ] **Step 1: Write failing tests in `test/lessonHtml.test.ts`**
  - A lesson of 30 steps renders 30 diagram boxes, and exactly one of them is marked as the current one for `current: 17`.
  - A ready lesson that is not being written ends with a button `Write this lesson again` (action `rewrite`), after the common changes; while `writing: 'writing'` the button is absent; a feature with no lesson has no such button.
  - The no-lesson explanation is exactly `Claude Code can write one. It opens a terminal, reads this feature's code and writes the steps. It usually takes a few minutes and may ask permission to save the file: answer yes.`

- [ ] **Step 2: Run `npx vitest run test/lessonHtml.test.ts`** — expected: fail.

- [ ] **Step 3: Implement in `src/lessonHtml.ts`.** The new button uses the quiet (non-primary) style.

- [ ] **Step 4: Make 30 steps usable** in `media/lesson.css` and `media/lesson.js` (spec §3 "Extension"): when the step changes, the diagram row of the current step is scrolled into view, and the text of the current step can be read without scrolling past the whole diagram at each step. A lesson of 9 steps or fewer must look as it does in 0.2.

- [ ] **Step 5: `src/lessonPanel.ts`.** On `rewrite`: a modal question `Claude Code will write this lesson again from the code. It replaces the lesson you have.` with the one button `Write again`; on that button, run `featureTrail.createLesson` with the feature id, as `refresh` does. Anything else does nothing.

- [ ] **Step 6: `README.md` and `package.json`.** Version `0.3.0`. The README, in its plain style, is brought in line with spec §1 to §7: no limit and the area-by-area work file; **Add a Feature** with one example; lessons with as many steps as needed and **Write this lesson again**; the `featureTrail.model` setting and how to use Claude Code's own default; that Ctrl+F in the list finds a feature; the two "Claude stopped" messages; that no lesson can be asked for while the list is being updated; that a 0.2 list gains the missing features at the next **Update Feature List**; VS Code 1.93 or newer. Remove every sentence that names 80 features, 12 areas or 4 to 9 steps.

- [ ] **Step 7: Run `npm test`, `npx tsc -p .`, `npm run build`, `npm run package`** — expected: all pass and `feature-trail-0.3.0.vsix` is written (it is not committed).

- [ ] **Step 8: Commit** — `Make room for long lessons, add Write this lesson again and describe 0.3`
