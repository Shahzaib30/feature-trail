# Feature Trail 0.3: the whole project, features you ask for, and lessons that skip nothing important

Approved in outline by the owner on 30 December 2026 ("yes start"), after the first use of 0.2 on amindar-pms. The owner chose Sonnet as the default model. Everything marked **my call** was decided by the designer and not by the owner.

It builds on 0.2 (`2026-12-30-large-projects-design.md`), which still holds where this document is silent.

## Why

What the owner said and what was found on their machine:

1. **"Why is the limit 80? Big projects have more features."** The update of amindar-pms stopped at 80 and left out about twenty things. The limit was a choice, not a technical wall.
2. **"There is a new feature for integration, I can't see it in the list."** Asking Claude for a feature that is not in the list is refused today. The reader has no way to say "this is missing, add it".
3. **"Don't skip things, the important part."** A lesson has 4 to 9 steps and leaves the rest out. The owner wants the important parts of a feature all there, and accepts that a big project takes Claude a long time.
4. **"It is writing the lesson for like 10 minutes."** Two causes were found:
   - The button starts Claude Code with the reader's default model. The owner's is Fable thinking at high effort: 14 seconds of thinking before the first action in a test, and 6 minutes for a list of 17 features. The same skill on Sonnet wrote 80 features in 2.5 minutes.
   - At the time of the complaint no Claude was running in the project at all, and two earlier requests (10:33 and 10:56) had left no lesson and no session record. The page still said a lesson was being written. Why those two died is not known; two replays started normally.
5. **A stray message to Claude.** VS Code's Python add-on types `source .venv/bin/activate` into every new terminal. In the owner's first run that line reached Claude as a second message.

The reader is new to programming. They must be able to tell what is happening without reading the README.

## Goals

- A large project lists every feature a user can reach. No fixed number.
- The reader can ask for a missing feature in their own words and see it in the list.
- A lesson has a step for every important moment of its feature, however many that is.
- Lists and lessons are written by a fast model unless the reader chooses another.
- Nothing but Feature Trail's own command is typed into its terminal.
- When Claude exits without writing what was asked, the page says so at once.
- Lists and lessons written by 0.1 and 0.2 still open.

## Not in this version

- A lesson that explains every single line. The owner asked for the important parts.
- Areas inside areas.
- A search box. VS Code's own find in a list (Ctrl+F in the list) already works and the README says so.
- Writing lessons for many features with one click. `/feature-trail all` stays a typed command and still asks above 10 lessons.
- Starting Claude without a visible terminal, or answering its permission questions for the user.
- Finding out why the two requests on 30 December died. Goal 6 makes the next such case visible.

## Must not happen

- Text the reader types into the Add box being run by the shell as anything but one quoted argument.
- A feature the reader asked for disappearing at the next update while its code is still there.
- A lesson so long that the page cannot show it, or a list so long that the checker or the page rejects it.
- The page saying "being written" while nothing is running and the extension could have known.

## Approaches

**The list.** Three ways were considered.

- **No fixed number, written area by area in one run, into a work file that is put in place at the end (chosen).** Claude first writes down the areas from the app's own navigation, then fills one area at a time and saves the work file after each. An interrupted run keeps the areas it finished, and the list the reader sees is never half an update. One click for the reader.
- The same, saved straight into `index.json` after each area. The list would grow while the reader watches, but the extension could not tell a finished list from one that stopped at area 2 of 12, and an interrupted update would lose old features and their lessons.
- A higher number (150 or 200). It moves the same problem to the next larger project.
- One Claude run per area, started by the extension. More reliable for a huge project but many terminals and many questions for the reader; not needed at this size.

**Asking for a feature.** Two ways.

- **A new skill command, `/feature-trail add <words>`, and a button with a text box (chosen).** It adds to the list without reading the whole project again, and the same command works when typed.
- Free text passed to the update. It would re-read the whole project for one feature.

**Not typing into Claude.** Three ways.

- **Create the terminal hidden and show it at once (chosen, my call).** The Python add-ons skip a terminal whose creation options say `hideFromUser` (checked in the installed `ms-python.python` 2026.14 and `ms-python.vscode-python-envs` 1.46). `Terminal.show()` then shows it as usual.
- Running Claude as the terminal's own program without a shell. The reader's shell settings would not be loaded, and the Python add-on may still type into it.
- Waiting a few seconds before the command. The add-on waits up to several seconds itself, so no delay is safe.

**Knowing that Claude exited.** One sensible way (my call): VS Code's shell integration reports when a command it started has ended. Where the shell has no integration, behaviour stays as in 0.2.

## The design

### 1. The list has no fixed number

Skill (`SKILL.md`, `format.md`):

- The small-project rule stays: 5 to 15 features in `Features` and `Behind the scenes`.
- A project with more than 15 features lists **every** feature a user can reach. The limit of 80 and the limit of 12 areas go.
- An area holds 3 to 20 features. An area that would hold more is split the way the app's own navigation splits it (tabs, sub-menus); one that would hold 1 or 2 joins the nearest related area. Area names stay 1 to 3 words taken from the app's navigation.
- **Working order for every list, new or updated:** the list is built in a work file, `.featuretrail/index.next.json`, which has the format of `index.json`. Write down the areas first; then one area at a time find its features and their first lines and save the work file with that area added; then the next. `Behind the scenes` comes last. `index.json` is not touched while this goes on.
- **The last step of every list command** (`/feature-trail` and `/feature-trail add ...`) is `node <skill folder>/check.mjs <project root> --finish`. See "Finishing a list" below.
- **A work file found at the start** is an unfinished list from a run that was interrupted: keep its areas, check their first lines, and carry on with the areas that are missing. After an interrupted update the work file is the copy `--start` made plus the edits so far, so every area is gone through again.
- An update (`/feature-trail` when a list exists) follows the same order and the 0.2 rules: features are found again as if there were no list, every feature still there keeps its `id`, its `lesson` value and its `asked` flag, and everything is sorted into areas.
- The reply still ends with the table of areas and counts. It no longer has a "left out at the limit" part; it names only what was left out on purpose (plain reading pages and the like).

Checker and library (`lib.mjs`, `check.mjs`): `MAX_FEATURES` and `MAX_AREAS` and their two warnings are removed. The 5 MB file limit stays.

**Finishing a list.** `check.mjs <root> --finish` does this, in order, and then the usual check:

1. If `.featuretrail/index.next.json` exists and is not a valid list, print its problems (with that file's name), change nothing and exit with 1.
2. If it exists and is valid: give every feature in it the `lesson` value `lessons/<id>.json` when that file exists and no `lesson` value when it does not; print `warning: asked feature <id> is not in the new list` for every feature of the old `index.json` that has `"asked": true` and is missing, and `warning: feature <id> of the old list is not in the new list` for every other missing feature of a valid old list (the skill puts such a feature back if its code is still there and it is a feature by the finding rules, and otherwise names it in the reply with the reason); then put the result in place as `index.json` (written beside it and renamed, so that a reader never sees half a file) and delete the work file.
3. If there is no work file: set the modification time of `index.json` to now. Nothing else changes. This tells the extension that a run which changed nothing has ended.

Without `--finish` the checker behaves as in 0.2 and ignores the work file. The extension never reads the work file.

**Starting an update.** `check.mjs <root> --start` copies a valid `index.json`, byte for byte, to the work file, leaves a work file that is already there untouched, and then checks as usual; the update is edited in that copy. It was added after two real updates of long lists (170 and 181 features) edited `index.json` in place: writing 66 KB again for nine new features is not worth it to a model, and a rule that forbade the edit did not change that.

Because `index.json` now changes once, at the end, the 0.2 rule "the request is over when `index.json` is valid and has changed" stays correct for a list of any size. Two things follow from it (my calls):

- **No lesson may be started from the extension while a list request is under way.** A lesson run writes its `lesson` value into `index.json`, which would end the list request early. Create lesson, Refresh and Write again then show: `Claude is updating the feature list. Ask for the lesson when it is done.` and start nothing.
- The reverse holds too (changed after the final review; it was allowed before): no list is created or updated and no feature added while a lesson is being written, because that lesson run's write into `index.json` would end the list request early. The extension then shows `Claude is writing a lesson. Change the feature list when it is done.` and starts nothing.

Extension: no change to the list view. Groups already start closed above 20 features. The list does not grow while Claude works; it changes once, when the run is finished.

### 2. Add a feature

**In the extension.** A button **Add a Feature** (icon `add`) in the title of the list, before Update Feature List, shown when the list is valid. It opens VS Code's input box:

- title: `Add a feature`
- prompt: `What is missing from the list? Claude Code looks for it in the code and adds it.`
- placeholder: `For example: integrations`
- The text is trimmed. It must be 1 to 80 characters of letters, digits, spaces and `- _ , . / +` only (letters of any language). Otherwise the box says: `Use letters, numbers and spaces, up to 80 characters.`

It then starts Claude with `/feature-trail add <text>` in a terminal named `Feature Trail: add feature`. The request is tracked under the list's key, so everything 0.2 does for an update applies: the message "Claude is updating the feature list. Look at the terminal. If Claude stopped, close the terminal.", no second request while one is under way, and the list redraws when `index.json` changes. The allowed characters are safe inside double quotes in bash, zsh, fish, PowerShell and cmd; the pure function that builds the command refuses any other text.

**In the skill.** A new row in the command table: `/feature-trail add <words>` adds to the list what the words describe. Rules:

- No `index.json`: write the whole list first, then carry on.
- Search the project for the words: folder and file names, routes, menu labels, button texts, service names.
- Add **every feature a user can do there** that is not yet listed, by the usual test ("With this project I can ..."). What nobody clicks but the reader asked about (for example a connection to an outside service) goes in `Behind the scenes`.
- Put each one in the area where the app's navigation has it. If none fits, make a new area named as the app names it, or by the reader's words. The 3-to-20 rule does not apply to an area made this way.
- Every feature added this way gets `"asked": true`. A feature that was already listed and matches the words also gets it.
- `add` changes `index.json` itself, without a work file, and changes nothing else in it: no other feature is removed, renamed or moved. It ends with `--finish` like every list command, also when it added nothing.
- Reply: what was added and in which area; what matched but was already there; and if nothing in the code matches, say so and add nothing.
- Write no lessons. End with how to get one.
- `add` followed by words is always this command. When the words after `/feature-trail`, taken whole, are also a listed feature's name, the reply ends with the command for that feature's lesson. `/feature-trail add` with nothing after it means a feature whose `id` or name is "add", as before. New ids must not be `all` or `add` (skill rule only; the checker keeps rejecting only `all`, so no existing list becomes invalid).

**In the format.** A feature may have `"asked": true`. It is optional, must be a boolean when present, and `version` stays 1. The extension reads the field and does not show it (my call: no badge until someone asks for one).

**An asked feature at an update.** It stays in the list, with its flag, even where the finding rules would not list it. The update looks for its code again: if the code moved, `start` is corrected; only if the code is gone from the project is the feature dropped, and the reply names it. The `--finish` warning above is the net under this rule: after such a warning the skill either puts the feature back or names it in the reply as gone.

### 3. Lessons that skip nothing important

Skill, "Choose the steps" (replaces "Choose 4 to 9 steps"):

- A lesson has **as many steps as the feature has important moments**: usually 5 to 15, at most 30.
- Each of these is a step of its own, in the order the code runs: what starts the feature; every check that can stop it (who may do this, is the input valid); every place data is read or saved; every call to another service or another part of the system; every message, email or notification sent; every change the user sees.
- Code that only passes things along is still left out. What happens when a check fails is still a sentence in that step's `explain`, not a step.
- If a feature has more than 30 such moments, join neighbouring steps that do one job, and say in the reply which were joined.
- **Before finishing, walk the path once more** and compare it with the steps. The reply ends with one line: either "Nothing important on this path was left out." or a list "Left out: ..." with the reason for each.
- Fewer than 4 steps still means something was skipped.

Library and checker: `MAX_STEPS` becomes 30. The warning "aim for 4 to 9" becomes a warning only below 4 steps ("fewer than 4 steps; a trigger, a save or a result is probably missing").

Extension: the diagram already wraps into rows. With 30 steps it must stay usable: the row of the current step is scrolled into view when the step changes, and the step text below stays reachable without scrolling past the whole diagram on every step (builder's choice how; it is checked in a real window with a 30-step lesson). A lesson of 13 to 30 steps is "cannot be shown" in 0.2 and earlier; the skill and the extension travel together and the 0.2 skill question keeps them in step (my call: no version bump).

The example lesson (`example-lesson.json`) stays as it is; it is a small feature.

**Write again.** A lesson written by 0.1 or 0.2 is good by the checker's rules and thin by the new ones, and 0.2 offers Refresh only for a lesson whose code changed. So the lesson page gets a quiet button at its end, **Write this lesson again**. It asks, in a modal question, `Claude Code will write this lesson again from the code. It replaces the lesson you have.` with the button `Write again`, and then does what Refresh does. It is not shown while the lesson is being written.

### 4. A fast model by default

A setting `featureTrail.model` (string, default `sonnet`): "The Claude model that writes lists and lessons. `sonnet` is fast. Leave it empty to use Claude Code's own default model." Every command the extension starts becomes `claude --model "<value>" "/feature-trail ..."`; with an empty value there is no `--model`. A value may hold letters, digits and `. - _ : / @ [ ]` (so `sonnet[1m]` and cloud-provider ids work), at most 100 characters. Any other value is not used: the request does not start and an error says `The setting featureTrail.model is not a model name.`

The command to copy that the page shows when Claude Code is not found carries the same `--model`.

Copy: in the no-lesson explanation "It takes a minute or two" becomes "It usually takes a few minutes". (my call; measured again on amindar-pms before release)

### 5. Only Feature Trail's command in its terminal

The terminal is created with `hideFromUser: true` and `isTransient: true`, then shown at once. The first keeps the Python add-ons from typing their activate line into it. The second keeps VS Code from bringing the tab back after a reload as an empty shell that looks like a stopped Claude.

### 6. Saying when Claude has exited

When the terminal has shell integration (waited for up to 3 seconds after creation), the command is started through it and the extension learns when it ends. Without it, the command is typed as in 0.2 and nothing else changes.

When the command ends and what was asked for has not been written:

- **A lesson:** the feature goes to the "stopped" state of 0.2, with this sentence instead of the terminal-closed one: `Claude stopped before the lesson was written. The terminal shows why.` The buttons are those of the stopped state (Create lesson, or Refresh for a broken file).
- **The list (create, update or add):** the list message goes away and a notification says `Claude stopped before the feature list was changed. The terminal shows why.`

When the command ends after the file was written, nothing is said. Because every list command ends with `--finish`, a run that rightly changed nothing has also "written" by then. Closing the terminal tab keeps its 0.2 behaviour and sentence. The end of the command is matched by its terminal and by a command line that is ours (the command itself, or one that starts with `claude` and has `/feature-trail` in it), so that a bare Enter or Ctrl+C at the prompt is not taken for Claude stopping. It is not matched by the execution object, because VS Code may report a different object when the command line it sees differs. `engines.vscode` becomes `^1.93.0`, the first version with this interface, and `@types/vscode` follows.

### 7. Version and documents

`package.json` version `0.3.0`. The README describes all of the above in its plain style, and says: Ctrl+F in the list finds a feature; the model setting; that a 0.2 list gains the missing features at the next Update Feature List.

## Checks before it is called done

- Automated tests for every pure part: the command builder (model, add text, refusals), the allowed characters, the `asked` field, the step limits, `--finish` in its three cases, the tracker's new "exited" path, the block on lessons during a list request.
- In a real window with a stand-in for Claude: the Add box and its refusal; the model in the command; a 30-step lesson; Write this lesson again; Claude exiting early for a lesson and for the list; a list run that changes nothing ending the "updating" message; that setting the modification time alone makes the extension notice.
- In a real window with the two Python add-ons installed and a project that has a `.venv`: no activate line in Feature Trail's terminal.
- The real skill on amindar-pms with Sonnet: the full list without a limit, through the work file; `add integrations`; one lesson for a large feature and one for an added feature, each timed, each checked against the code for a skipped important moment.

## Left to the builder

- How the lesson page keeps a 30-step diagram usable.
- The names of new functions and where the shell-integration code lives, within the rule that `src/claude.ts` and `src/writing.ts` do not import `vscode`.
- The exact wording of skill paragraphs, within the rules above and the skill's plain style.
