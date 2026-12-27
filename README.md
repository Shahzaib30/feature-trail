# Feature Trail

Feature Trail is an extension (an add-on) for VS Code, the code editor. It helps you find your way around your own project, even if you are new to programming.

It shows a list of your project's features, such as "Log in" or "Checkout". Each feature can have a lesson: a short walk through the code, one step at a time, that shows where the feature starts, what happens next, and where to make common changes.

The lessons are written by Claude Code, Anthropic's AI coding tool that runs in a terminal (a window where you type commands). Feature Trail shows them next to your code.

## What you need

- VS Code, version 1.90 or newer.
- Claude Code, installed and signed in.
- Node.js, a program that runs JavaScript. It is used to check that each lesson points at the right lines, and to build Feature Trail.

## Install

Feature Trail is installed from a .vsix file, which is a packaged VS Code extension. Open a terminal in the folder that has `feature-trail-0.1.0.vsix` and run:

```
code --install-extension feature-trail-0.1.0.vsix
```

If you have the source code of Feature Trail but no .vsix file, make one first. Run this in the source folder:

```
npm install && npm run build && npm run package
```

## Set up: two steps

Open your project folder in VS Code and click the Feature Trail icon in the bar at the side of the window.

1. **Install the Claude skill.** A skill is a set of instructions that teaches Claude Code a new task. Click **1. Install the Claude skill** and confirm. It is copied to `~/.claude/skills/feature-trail` (`~` means your home folder).
2. **Create the feature list.** Click **2. Create the feature list**. A terminal opens and Claude Code reads your project and writes the list.

When Claude Code is done, the features appear in the side bar.

## The three commands

Feature Trail's buttons can type the first list command and the one-feature command for you. To update the list or to use `all`, type the command yourself inside Claude Code, started in your project folder.

| Command | What it does |
| --- | --- |
| `/feature-trail` | Writes or updates the list of features. It writes no lessons. |
| `/feature-trail login` | Writes the lesson for one feature, or writes it again. Use the name of your feature in place of `login`. |
| `/feature-trail all` | Writes a lesson for every feature that has none, and rewrites lessons that the check finds a problem in. Lessons that are already good are skipped. |

## Reading a lesson

Click a feature in the list. If it has no lesson yet, **Start here** opens the line where the feature begins, and **Create lesson** asks Claude Code to write one.

In a lesson, click a box in the diagram, or use **Previous** and **Next** (or the left and right arrow keys). The line of code for that step is highlighted. **Common changes** shows which step to edit for typical small changes.

A tick in the list means you have read every step of that lesson. A warning sign means some of the code has changed since the lesson was written. Click **Refresh** inside the lesson to have Claude Code write it again.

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
