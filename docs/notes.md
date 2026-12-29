# Notes from the first real project

Feature Trail 0.1.0 was tried on devmarginlab (a Next.js site, 254 files) on 29 December 2026. These are follow-up notes. Nothing here was fixed.

## What was run

- `/feature-trail` in Claude Code (model Sonnet): a list of 15 features in 50 seconds. The checker printed `OK: 15 features, 0 lessons`. The reply named six things it left out to stay at 15.
- `/feature-trail contact`: an 8-step lesson with 4 common changes in 43 seconds. The checker printed `OK: 15 features, 1 lesson`.
- No project code was changed. Only `.featuretrail/` was added.
- The lesson was opened in VS Code and every step was clicked. All 8 steps opened the file and line the lesson names, each step got its tick, and the list showed the feature as finished.
- The lesson's facts were compared with the code and were right: the limit of 4 messages an hour, the 10-character minimum in two places, the hidden Website box, and the test that finds the button by its text.

## Not done

- The owner has not read the lesson yet. Whether the wording is clear to its real reader is still open.
- Claude Code was not allowed to read `.env` files in these runs, so the skill's own rule about secrets was not put to the test on this project.

## Things to look at later

1. **Long lessons in a narrow panel.** In a half-width window (943 pixels wide, 1020 high) the 8 steps stand in one column and fill three quarters of the panel. The current step's text starts near the bottom, and the Previous and Next buttons and the common changes are off the screen. The arrow keys still work without scrolling.
2. **New files show up as changes.** After the first run, Source Control shows `.featuretrail/` as untracked. The README says to commit or ignore the folder, but nothing says so at the moment the files appear.
3. **Left-out features are only in Claude's reply.** The list of what was left out is not kept anywhere the extension can show.
