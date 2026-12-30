# Feature Trail

Feature Trail is an extension (an add-on) for VS Code, the code editor. It helps you find your way around your own project, even if you are new to programming.

It shows a list of your project's features, such as "Log in" or "Checkout". Each feature can have a lesson: a short walk through the code, one step at a time, that shows where the feature starts, what happens next, and where to make common changes.

The lessons are written by Claude Code, Anthropic's AI coding tool that runs in a terminal (a window where you type commands). Feature Trail shows them next to your code.

## What you need

- VS Code, version 1.90 or newer.
- Claude Code, installed and signed in.
- Node.js, a program that runs JavaScript. It is used to check that each lesson points at the right lines, and to build Feature Trail.

## Install

Feature Trail is installed from a .vsix file, which is a packaged VS Code extension. Open a terminal in the folder that has `feature-trail-0.2.0.vsix` and run:

```
code --install-extension feature-trail-0.2.0.vsix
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
2. **Create the feature list.** Click **2. Create the feature list**. A terminal opens and Claude Code reads your project and writes the list.

Claude Code may ask for your permission in the terminal before it writes files or runs the check. Look at the terminal and answer, or it will keep waiting. The same can happen each time it writes a lesson.

When Claude Code is done, the features appear in the side bar.

If you used an older version of Feature Trail, your copy of the skill is old. The next time you click **Create the feature list**, **Update Feature List**, **Create lesson** or the **Refresh** button inside a lesson, Feature Trail asks to update it. Choose **Update**. If you type the commands yourself, click one of these first.

## The list of features

A large project is sorted into areas, such as "Clients" or "Billing". The list can hold up to 80 features. Click the name of an area to open or close it. The number beside it says how many features it has. When there are more than 20 features, only the first area starts open. A small project has just the groups `Features` and `Behind the scenes`. `Behind the scenes` is for things nobody clicks, such as settings.

Each feature shows an icon and a few words. They tell you its state:

| Words beside the name | What it means |
| --- | --- |
| no lesson yet (a dash) | Claude Code has not written a lesson for this feature. |
| being written… (a spinning circle) | You asked for the lesson and Claude Code is writing it now. |
| lesson ready (a book) | There is a lesson to read. |
| finished (a tick) | You have seen every step of the lesson. |
| code changed, or cannot be shown (a warning mark) | A line that Feature Trail points at is gone, or the lesson file is broken. |

Rest the mouse on a feature to read what it does.

A list made by an older version stays as it is until you click **Update Feature List**.

The **Update Feature List** button (the sparkle icon at the top of the list) has Claude Code read your project again, for example after you added a feature. It asks first. Lessons you already have are kept.

## The three commands

Feature Trail can type two of these commands for you. **Create the feature list** and **Update Feature List** type `/feature-trail`. **Create lesson** and **Refresh**, which you find inside a feature, type the command for that one feature.

To update the list later, use the **Update Feature List** button. You can also open the Command Palette (the search box for VS Code commands, Ctrl+Shift+P, or Cmd+Shift+P on a Mac) and choose **Feature Trail: Update Feature List**.

You can also type any of the commands yourself, and `/feature-trail all` has no button. Start Claude Code first: open a terminal in your project folder (in VS Code: the **Terminal** menu, then **New Terminal**), type `claude` and press Enter. Then type the command.

| Command | What it does |
| --- | --- |
| `/feature-trail` | Writes or updates the list of features. It writes no lessons. |
| `/feature-trail login` | Writes the lesson for one feature, or writes it again. Use the name of your feature in place of `login`. |
| `/feature-trail all` | Writes a lesson for every feature that has none, and rewrites lessons that the check finds a problem in. Lessons that are already good are skipped. If there are more than 10 to write, it asks you before it starts. |

## Reading a lesson

Click a feature in the list. If it has no lesson yet, you see two buttons:

- **Create lesson** asks Claude Code to write one.
- **Open first line** opens the line of code where the feature begins. It shows that one line only. To walk through the other steps, you need a lesson.

If Feature Trail cannot find Claude Code on your computer, you see **Open first line** and a command to copy instead.

### After you click Create lesson

1. A terminal opens and Claude Code starts to work. It takes about a minute.
2. Claude Code may ask for permission to save the file or to run the check. Look at the terminal and answer yes, or it will keep waiting.
3. The page changes by itself when the lesson is ready. It shows step 1 and opens its code. You do not need to click anything.

While you wait, the list says "being written…" beside the feature. If you close the terminal before the lesson is written, the page tells you, and you can click **Create lesson** again.

### Inside a lesson

In a lesson, click a box in the diagram, or use **Previous** and **Next** (or the left and right arrow keys). The line of code for that step is highlighted. **Common changes** shows which step to edit for typical small changes.

A warning mark means that a line the lesson points at is gone. Click **Refresh** inside the lesson to have Claude Code write it again. No warning does not mean the lesson is still right.

You can also see the warning mark in two other cases:

- A feature with no lesson, when the line where it starts is gone. Update the list to correct it.
- A lesson file that cannot be shown. Click the feature to see why.

## What it costs

- **Creating** a list or a lesson uses your Claude usage (your plan's limit, or your API bill). It always happens in a terminal you can see. `/feature-trail all` uses the most.
- **Opening and reading** a lesson costs nothing. It is read from files on your computer.

## Your code and privacy

The extension never sends your code anywhere. It makes no network requests (it does not connect to the internet).

Creating a list or a lesson is different: Claude Code does that work, so it reads your project files and sends what it reads to Anthropic, as in any other Claude Code session.

## The .featuretrail folder

The list and the lessons are saved in a folder named `.featuretrail` in your project. If you use Git (a tool that saves the history of your project), you choose:

- **Commit it** (save it in Git) to share the lessons with other people who work on the project.
- **Ignore it** to keep the lessons to yourself. Add the line `.featuretrail/` to the file named `.gitignore`.

Which steps you have read is not stored in this folder.

## Limits of this version

- A lesson is one straight line of steps. It follows one example where everything goes right, and has no separate branches for errors.
- Only Claude Code can write lessons.
- If your VS Code window has several folders open (a "multi-root workspace"), only the first one is used.
- Lessons do not update by themselves when the code changes.
- Lessons are written by AI and can be wrong. The check confirms that each step points at a real line, not that the explanation is right.

## Licence

MIT. See `LICENSE.txt`.

## What changed in 0.2

- Each feature in the list shows its state: no lesson yet, being written, lesson ready, finished, or a warning.
- **Create lesson** says what will happen, shows that Claude Code is writing, and shows the lesson when it is ready.
- A new **Update Feature List** button, which asks first.
- A large project is sorted into areas, with up to 80 features.
