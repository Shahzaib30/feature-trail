# Feature Trail

Feature Trail is an extension (an add-on) for VS Code, the code editor. It helps you find your way around your own project, even if you are new to programming.

It shows a list of your project's features, such as "Log in" or "Checkout". Each feature can have a lesson: a short walk through the code, one step at a time, that shows where the feature starts, what happens next, and where to make common changes.

The lessons are written by Claude Code, Anthropic's AI coding tool that runs in a terminal (a window where you type commands). Feature Trail shows them next to your code.

## What you need

- VS Code, version 1.93 or newer.
- Claude Code, installed and signed in.
- Node.js, a program that runs JavaScript. It is used to check that each lesson points at the right lines, and to build Feature Trail.

## Install

Feature Trail is installed from a .vsix file, which is a packaged VS Code extension. Open a terminal in the folder that has `feature-trail-0.3.0.vsix` and run:

```
code --install-extension feature-trail-0.3.0.vsix
```

Or do it inside VS Code: open the Extensions view (the icon with the small squares in the bar at the side), click the **...** menu at its top, choose **Install from VSIX...** and pick the file.

If you have the source code of Feature Trail but no .vsix file, make one first. Run this in the source folder:

```
npm install && npm run build && npm run package
```

## Set up: two steps

Open your project folder in VS Code and click the Feature Trail icon in the bar at the side of the window.

Feature Trail stays off in a folder you have not told VS Code to trust. VS Code calls this Restricted Mode.

1. **Install the Claude skill.** A skill is a set of instructions that teaches Claude Code a new task. Click **1. Install the Claude skill** and confirm. It is copied to `~/.claude/skills/feature-trail` (`~` means your home folder).
2. **Create the feature list.** Click **2. Create the feature list**. A terminal opens and Claude Code reads your project and writes the list. On a large project this takes a few minutes.

This was measured on one project of about 2,500 files, with the `sonnet` setting. Updating a list of 80 features, which found 165, took about 4 minutes. **Add a Feature** with `integrations` took about a minute and added 5 features. Two lessons, of 23 and 12 steps, took a little over a minute each. Answering Claude Code's permission questions adds to these times.

Claude Code may ask for your permission in the terminal before it writes files or runs the check. Look at the terminal and answer, or it will keep waiting. The same can happen each time it writes a lesson.

When Claude Code is done, the features appear in the side bar.

If you used another version of Feature Trail before, your copy of the skill may not match this one. In that case, the next time you click **Create the feature list**, **Update Feature List**, **Add a Feature**, **Create lesson**, or the **Refresh** or **Write this lesson again** button inside a lesson, Feature Trail asks what to do:

- **Update** copies the skill that belongs to this version and carries on. This is the best choice, unless you changed the skill yourself: your changes would be replaced.
- **Use the old one** carries on with the skill you have.
- **Cancel** starts nothing.

If you type the commands yourself, nothing asks you. Update the skill first: open the Command Palette (the search box for VS Code commands, Ctrl+Shift+P, or Cmd+Shift+P on a Mac) and choose **Feature Trail: Install Claude Skill**. This does not start Claude Code.

## The list of features

The list has every feature a user can reach, however many that is. A large project is sorted into areas, such as "Clients" or "Billing". Click the name of an area to open or close it. The number beside it says how many features it has. When there are more than 20 features, only the first area starts open. A small project has just the groups `Features` and `Behind the scenes`. `Behind the scenes` is for things nobody clicks, such as settings.

Each feature shows an icon and a few words. They tell you its state:

| Words beside the name | What it means |
| --- | --- |
| no lesson yet (a dash) | Claude Code has not written a lesson for this feature. |
| being written… (a spinning circle) | You asked for the lesson and Claude Code is writing it now. |
| lesson ready (a book) | There is a lesson to read. |
| finished (a tick) | You have seen every step of the lesson. |
| code changed, or cannot be shown (a warning mark) | A line that Feature Trail points at is gone, or the lesson file is broken. |

Rest the mouse on a feature to read what it does.

To find a feature in a long list, click in the list and press Ctrl+F (Cmd+F on a Mac), then type part of its name. This is VS Code's own search for lists. Open the areas first: it may not find a feature inside a closed one.

A list made by an older version stays as it is until you click **Update Feature List**. A list made by version 0.2 stopped at a fixed number of features, so it can be missing some. The next **Update Feature List** adds them.

### Update the list

The **Update Feature List** button (the sparkle icon at the top of the list) has Claude Code read your project again, for example after you added a feature. It asks first. Claude Code then looks for all the features again, not only the new ones. If there are more than 15, it sorts them all into areas, also those from an old list. Lessons you already have are kept, and so are the features you asked for, as long as their code is still there. On a large project this takes a few minutes.

Claude Code works through the list one area at a time, in a second file called `index.next.json` (an update starts it as a copy of the list you have), and puts it in place at the end. So the list in the side bar does not grow while you wait: it changes once, when Claude Code is done. If the run is stopped halfway, the old list stays, and the next update carries on from what is already in that file.

While the list is being created or updated, or a feature is being added, you cannot ask for a lesson. Feature Trail says `Claude is updating the feature list. Ask for the lesson when it is done.` The other way round is the same: while Claude Code is writing a lesson, you cannot create or update the list or add a feature, and Feature Trail says `Claude is writing a lesson. Change the feature list when it is done.`

If Claude Code stops before the list is changed, Feature Trail says `Claude stopped before the feature list was changed. The terminal shows why.` Then you can click the button again. This message needs a VS Code feature called shell integration, which watches the commands in a terminal and is not there in every shell. Without it, or when Claude Code has stopped working but is still open, the list goes on waiting: close the terminal, then click the button again.

The **Reload** button beside it only reads the saved list and lessons again. It does not start Claude Code and costs nothing.

### Add a feature

Is something missing from the list? Click **Add a Feature** (the plus icon at the top of the list) and say in a few words what it is, for example `integrations`. Claude Code looks for it in the code, without reading the whole project again, and adds what it finds.

You can use letters, numbers, spaces and `- _ , . / +`, up to 80 characters. If nothing in the code matches your words, nothing is added, and Claude Code says so in the terminal.

## The four commands

Feature Trail can type three of these commands for you. **Create the feature list** and **Update Feature List** type `/feature-trail`. **Add a Feature** types `/feature-trail add` and your words. **Create lesson**, **Refresh** and **Write this lesson again**, which you find inside a feature, type the command for that one feature.

To update the list later, use the **Update Feature List** button. You can also open the Command Palette and choose **Feature Trail: Update Feature List**.

You can also type any of the commands yourself, and `/feature-trail all` has no button. Start Claude Code first: open a terminal in your project folder (in VS Code: the **Terminal** menu, then **New Terminal**), type `claude` and press Enter. Then type the command.

| Command | What it does |
| --- | --- |
| `/feature-trail` | Writes or updates the list of features. It writes no lessons. |
| `/feature-trail add integrations` | Adds to the list what your words describe. It writes no lessons. |
| `/feature-trail login` | Writes the lesson for one feature, or writes it again. Use the name of your feature in place of `login`. If the name starts with the word "add", click the feature in the list instead, because `add` followed by words adds to the list. |
| `/feature-trail all` | Writes a lesson for every feature that has none, and rewrites lessons that the check finds a problem in. Lessons that are already good are skipped. If there are more than 10 to write, it asks you before it starts. |

## Which model writes

A model is the version of Claude that does the writing. Feature Trail asks Claude Code to use `sonnet`, which is fast. To choose another one, open VS Code's settings (Ctrl+, or Cmd+, on a Mac), search for `featureTrail.model` and type its name.

To use Claude Code's own default model, the one it uses when you start it yourself, empty the box. It may be slower. If the box holds something that cannot be a model name, nothing starts and Feature Trail tells you.

The setting applies to what Feature Trail starts and to the command it gives you to copy. A command you type yourself in Claude Code uses the model that Claude Code is set to.

## Reading a lesson

Click a feature in the list. If it has no lesson yet, you see two buttons:

- **Create lesson** asks Claude Code to write one.
- **Open first line** opens the line of code where the feature begins. It shows that one line only. To walk through the other steps, you need a lesson.

If Feature Trail cannot find Claude Code on your computer, you see **Open first line** and a command to copy instead.

### After you click Create lesson

1. A terminal opens and Claude Code starts to work. It usually takes a few minutes. The terminal is named after the feature, for example `Feature Trail: login`. The ones for the list are named `Feature Trail: feature list` and `Feature Trail: add feature`. Feature Trail opens it so that the Python add-ons do not type their line into it. The terminal does not come back after VS Code is closed or reloaded.
2. Claude Code may ask for permission to save the file or to run the check. Look at the terminal and answer yes, or it will keep waiting.
3. The page changes by itself when the lesson is ready. It shows step 1 and opens its code. You do not need to click anything. If another tab is covering the page at that moment, the code is not opened: click **Open code** when you come back.

While you wait, the list says "being written…" beside the feature. If you ask for the same lesson again, Feature Trail tells you that Claude Code is already writing it.

If Claude Code stops without writing the lesson, for example because you quit it or it ran into an error, the page says `Claude stopped before the lesson was written. The terminal shows why.` You can then click **Create lesson** again. When you were writing a lesson again, the page keeps the old lesson and says above it `Claude stopped before the lesson was written again. The terminal shows why.`

Those messages appear when Claude Code exits (closes) and VS Code can tell, which needs shell integration. If Claude Code is still open and waiting, for example because you answered no, the list keeps saying "being written…". Close the terminal of that feature. A page without a lesson then says that the terminal was closed, and you can click **Create lesson** again.

### What a lesson holds

A lesson has as many steps as its feature has important moments, usually 5 to 15 and at most 30. Each of these gets its own step: what starts the feature, every check that can stop it, every place where data is read or saved, every call to another service or part of the system, every message that is sent and every change you see. Code that only passes things along is left out.

At the end Claude Code says in the terminal either that nothing important was left out, or what it left out and why.

### Inside a lesson

In a lesson, click a box in the diagram, or use **Previous** and **Next** (or the left and right arrow keys). The line of code for that step is highlighted. **Common changes** shows which step to edit for typical small changes.

In a lesson of 10 steps or more, the diagram scrolls in its own box, so the text of the step stays close to it.

**Write this lesson again**, at the end of the page, has Claude Code write the lesson anew from the code. It asks first, because it replaces the lesson you have. Use it for a lesson written by an older version, which may have skipped more. The button is not shown while the lesson is being written.

A warning mark means that a line the lesson points at is gone. Click **Refresh** inside the lesson to have Claude Code write it again. No warning does not mean the lesson is still right.

You can also see the warning mark in two other cases:

- A feature with no lesson, when the line where it starts is gone. Update the list to correct it.
- A lesson file that cannot be shown. Click the feature to see why.

## What it costs

- **Creating** a list or a lesson, adding a feature or writing a lesson again uses your Claude usage (your plan's limit, or your API bill). It always happens in a terminal you can see. `/feature-trail all` uses the most.
- **Opening and reading** a lesson costs nothing. It is read from files on your computer.

## Your code and privacy

The extension never sends your code anywhere. It makes no network requests (it does not connect to the internet).

Creating a list or a lesson, or adding a feature, is different: Claude Code does that work, so it reads your project files and sends what it reads to Anthropic, as in any other Claude Code session.

## The .featuretrail folder

The list and the lessons are saved in a folder named `.featuretrail` in your project. If you use Git (a tool that saves the history of your project), you choose:

- **Commit it** (save it in Git) to share the lessons with other people who work on the project.
- **Ignore it** to keep the lessons to yourself. Add the line `.featuretrail/` to the file named `.gitignore`.

Which steps you have read is not stored in this folder.

People who share the lessons need version 0.3: an older version cannot show a lesson of more than 12 steps.

## Limits of this version

- A lesson is one straight line of steps. It follows one example where everything goes right, and has no separate branches for errors.
- Only Claude Code can write lessons.
- If your VS Code window has several folders open (a "multi-root workspace"), only the first one is used.
- Lessons do not update by themselves when the code changes.
- Lessons are written by AI and can be wrong. The check confirms that each step points at a real line, not that the explanation is right.

## Licence

MIT. See `LICENSE.txt`.

## What changed in 0.3

- The list has every feature a user can reach, with no fixed number.
- A new **Add a Feature** button, for a feature that is missing from the list.
- A lesson has a step for every important moment of its feature, and a new **Write this lesson again** button.
- Lists and lessons are written by the `sonnet` model, which you can change.
- Feature Trail says when Claude Code stopped without writing what you asked for.

## What changed in 0.2

- Each feature in the list shows its state: no lesson yet, being written, lesson ready, finished, or a warning.
- **Create lesson** says what will happen, shows that Claude Code is writing, and shows the lesson when it is ready.
- A new **Update Feature List** button, which asks first.
- A large project is sorted into areas.
