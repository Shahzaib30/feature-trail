# Feature Trail file format

Two kinds of file, both plain JSON with no comments, in `.featuretrail/` at the project root. Every field is required unless marked optional, and no text may be empty. `example-lesson.json` is a complete lesson.

## `index.json`: the feature list

```json
{
  "version": 1,
  "features": [
    {
      "id": "add-note",
      "name": "Add a note",
      "summary": "Type a note, press Add, and it is saved and shown in the list.",
      "group": "Features",
      "start": {
        "file": "public/app.js",
        "line": 18,
        "snippet": "form.addEventListener('submit'"
      },
      "lesson": "lessons/add-note.json"
    }
  ]
}
```

| Field | Value |
| --- | --- |
| `version` | Always `1`. |
| `id` | Lowercase letters, digits and hyphens, starting with a letter or digit, at most 64 characters, used once. Make it from the name. Never change it later. Do not give a new feature the id `all` or `add`, which are commands. |
| `name` | What the user would call the feature, in 1 to 4 words. |
| `summary` | One sentence saying what it does for the user. |
| `group` | The area the feature belongs to, 1 to 40 characters, such as `Clients`. Use `Features` in a small project. `Behind the scenes`, spelled exactly so, is for what nobody clicks. |
| `start` | The first line: `file`, `line` and `snippet`, as described below. |
| `lesson` | Optional. Exactly `lessons/<id>.json`. Leave it out until that file exists, and add it when you write the lesson. |
| `asked` | Optional. `true` for a feature the user asked for with `/feature-trail add`. An update keeps such a feature as long as its code exists. |

### `index.next.json`: the work file

A list is built in `.featuretrail/index.next.json`, which has the same format, and the extension never reads it. An update begins with `check.mjs` with `--start`, which copies a valid `index.json` to the work file and then checks the list. It leaves a work file that is already there as it is, and cannot be used together with `--finish`.

`check.mjs` with `--finish` does this:

- **The work file is there and valid:** each feature gets its `lesson` value if `lessons/<id>.json` exists, and loses it if not. The list then replaces `index.json`, and the work file is removed. A warning names every feature of the old list that the new one does not have.
- **The work file breaks a rule above:** its problems are printed and nothing changes.
- **There is no work file:** the content of `index.json` stays as it is. Only its modification time is set, which tells the extension that the run has ended.

Then `index.json` and its lessons are checked, unless putting the list in place failed.

## `lessons/<id>.json`: one lesson

| Field | Value |
| --- | --- |
| `version` | Always `1`. |
| `id`, `name`, `summary` | The same as the feature's in `index.json`. |
| `example` | One sentence introducing the made-up case the lesson follows. |
| `steps` | A list of steps in the order the code runs, at most 30. |
| `changes` | A list of 2 to 4 common changes. |

Each step:

| Field | Value |
| --- | --- |
| `id` | `s1`, `s2` and so on, each used once. |
| `title` | 2 to 5 words for the diagram box. |
| `kind` | One of the six kinds below. |
| `file`, `line`, `snippet` | Where the step happens, as described below. |
| `explain` | One to three short sentences: what this step does for the user. |
| `example` | What the made-up case looks like at this step, with real-looking values. |

Each change:

| Field | Value |
| --- | --- |
| `want` | What the reader wants, starting with a verb: "Change the message for an empty note". |
| `stepId` | The `id` of the step to edit. |
| `note` | Exactly what to edit there. |

## Pointing at code: `file`, `line`, `snippet`

- `file` is relative to the project root, with forward slashes on every system. It cannot start with `/` or a drive letter, or contain `..`.
- `line` is the line number in the file, counting from 1.
- `snippet` is the text of that one line without its indentation, or the beginning of it, at most 120 characters. It must start where the line's text starts; a piece from the middle does not match. Copy it exactly, and escape `"` and `\` as JSON requires.
- A line matches when it starts with the snippet, after its leading spaces. Make the snippet long enough that no other line in the file starts with it. When code moves, the extension finds the line again by its snippet, so `}`, `try {` or `return;` would lead to the wrong place.

## Step kinds

The diagram colours each box by its kind. Pick the one that says what the step mainly does.

| Kind | Use it for |
| --- | --- |
| `entry` | Where the feature is triggered from outside the code: a web route, a command, a plugin hook, a tool handler, a scheduled job. |
| `screen` | Something the user sees or presses: a page, a form, a button. |
| `logic` | A decision, check or calculation. |
| `data` | Reading or saving: a database, a file, browser storage. |
| `external` | A call to a service outside the project: payments, email, an AI model. |
| `output` | The result the user gets: an updated page, a printed line, a finished file. |

## What the checker says

Problems are printed as `<file>: <problem>`. SKILL.md says which ones to fix and which to leave and report. This table says how to fix them.

| Message | What to do |
| --- | --- |
| `snippet is not on line 12 of store.js (found on line 14)` | Open the file. If line 14 is the code you mean, correct `line`; otherwise choose a snippet that appears once. |
| `snippet is not on line 12 of store.js` | The text is nowhere in the file. Read the file and copy the line again. If the code is not there, your trace is wrong from this step on; trace it again and rewrite the step, including its text. |
| `store.js does not exist` | Correct the path. If the file is really gone, trace the code again and rewrite the step, including its text. |
| `store.js cannot be read` or `store.js is larger than 5 MB` | The extension cannot open it either. Correct the path if it is wrong; otherwise point the step at a different file. |
| `not valid JSON` | Usually an unescaped `"` or a comma after the last item. |
| `steps[2].kind: must be one of ...` | The named field breaks a rule above. Counting starts at 0, so `steps[2]` is the third step. |
| `.featuretrail/index.json: would be larger than 5 MB` | The list was not put in place. Shorten the summaries and snippets in the work file. |
| `.featuretrail/index.next.json cannot be written` | `--start` could not make the copy, or a folder or a link is at that path. Tell the user. |
| `use --start or --finish, not both` | Run the one you mean. |
| `.featuretrail/index.json cannot be written` or `.featuretrail/index.json: cannot be updated` | The system does not let the checker change the file. You cannot fix this; tell the user. |

A line starting with `warning:` does not fail the check and can appear beside `OK:`.

| Warning | What to do |
| --- | --- |
| `<lesson file>: 3 steps; a trigger, a save or a result is probably missing` | The lesson has fewer than 4 steps. If you wrote it in this run, look at the step choice again. |
| `asked feature <id> is not in the new list` | Put the feature back if its code is still there; otherwise name it in your reply. SKILL.md describes how. |
| `feature <id> of the old list is not in the new list` | Put the feature back, or name it in your reply with the reason: its code is gone, or it is not a feature. |
| `.featuretrail/index.next.json could not be removed; delete it` | The new list is in place. Ask the user to delete this file, and until then do not run `--finish` again: it would put this file over the list once more. |
