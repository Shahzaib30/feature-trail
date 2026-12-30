// The commands that install the Claude skill and ask Claude Code to write lessons.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import * as vscode from 'vscode';
import {
  addWords,
  claudeCommand,
  claudeFound,
  copySkill,
  fileStamp,
  isRepeat,
  modelFrom,
  skillCurrent,
  skillInstalled,
  terminalName,
  type Ask,
  type ClaudeRequest,
} from './claude';
import { withoutLinks } from './plainText';
import { runInTerminal } from './runInTerminal';
import { askKey, blockedByLesson, blockedByList, LIST_KEY, writtenFile, type Writing } from './writing';

/** Longer than the reload delay, so that a file written just before the exit has been seen. */
const END_DELAY = 1000;

export function registerClaudeCommands(
  extensionUri: vscode.Uri,
  root: string | undefined,
  writing: Writing,
  reload: () => Promise<unknown>,
): vscode.Disposable {
  const source = vscode.Uri.joinPath(extensionUri, 'skill', 'feature-trail').fsPath;
  const destination = join(homedir(), '.claude', 'skills', 'feature-trail');

  let lastRequest: ClaudeRequest | undefined;
  /** The newest request for each key, with its terminal and what follows the command in it. */
  const started = new Map<string, { terminal: vscode.Terminal; request: ClaudeRequest; run: vscode.Disposable }>();

  async function installSkill(): Promise<void> {
    if (skillCurrent(source, destination)) {
      void vscode.window.showInformationMessage('The Feature Trail skill is up to date.');
      return;
    }
    await offerSkill();
  }

  /**
   * Asks before it copies the skill. `keepOld` is the button that goes on with the skill that is there.
   * Returns whether to go on: a button was pressed and there is a skill to work with.
   */
  async function offerSkill(keepOld?: string): Promise<boolean> {
    const [question, confirm, ...others] = skillInstalled(destination)
      ? [
          'The Feature Trail skill in ~/.claude/skills/feature-trail does not match this version of Feature Trail. Update it?',
          'Update',
          ...(keepOld === undefined ? [] : [keepOld]),
        ]
      : ['Copy the Feature Trail skill to ~/.claude/skills/feature-trail?', 'Install'];
    const choice = await vscode.window.showInformationMessage(question, { modal: true }, confirm, ...others);
    if (choice === undefined) return false;
    if (choice === confirm) await copyWithMessage();
    return skillInstalled(destination);
  }

  async function copyWithMessage(): Promise<void> {
    try {
      await copySkill(source, destination);
    } catch (error) {
      const reason = error instanceof Error ? error.message : error;
      void vscode.window.showErrorMessage(withoutLinks(`The skill could not be copied. ${reason}`));
      return;
    }
    void vscode.window.showInformationMessage(`The Feature Trail skill is in ${destination}`);
  }

  /** Says so when Claude is at work on this already. A second Claude would write the same file. */
  function alreadyWriting(key: string): boolean {
    if (writing.status(key) !== 'writing') return false;
    void vscode.window.showInformationMessage('Claude is already writing this. Look at the terminal.');
    return true;
  }

  /** Says so when the request has to wait: for the list, or for a lesson. */
  function mustWait(wanted: Ask): boolean {
    const message = blockedByList(wanted, writing.status(LIST_KEY))
      ? 'Claude is updating the feature list. Ask for the lesson when it is done.'
      : blockedByLesson(wanted, writing.lessonWriting())
        ? 'Claude is writing a lesson. Change the feature list when it is done.'
        : undefined;
    if (message === undefined) return false;
    void vscode.window.showInformationMessage(message);
    return true;
  }

  /** The command of a request has ended. Says so if what was asked for is not there. */
  async function commandEnded(key: string, request: ClaudeRequest): Promise<void> {
    // The notification cannot be taken back, so a slow project is read before anything is judged.
    await reload();
    // A closed terminal or a newer request has taken over in the meantime.
    if (started.get(key)?.request !== request || writing.status(key) !== 'writing') return;
    // Asking again is meant, however soon it comes.
    if (lastRequest === request) lastRequest = undefined;
    writing.stop(key, 'exited');
    if (key === LIST_KEY) {
      void vscode.window.showInformationMessage(
        'Claude stopped before the feature list was changed. The terminal shows why.',
      );
    }
  }

  /** Without a folder there is nothing to ask Claude about. */
  const sayNoFolder = () => void vscode.window.showInformationMessage('Open a project folder first.');

  /** Runs Claude where the user can see it. Without Claude on the PATH, hands over the command instead. */
  async function ask(wanted: Ask): Promise<void> {
    if (root === undefined) return sayNoFolder();
    const key = askKey(wanted);
    if (alreadyWriting(key) || mustWait(wanted)) return;
    const model = modelFrom(vscode.workspace.getConfiguration('featureTrail').get('model'));
    if (model === undefined) {
      void vscode.window.showErrorMessage('The setting featureTrail.model is not a model name.');
      return;
    }
    const command = claudeCommand(wanted, model);
    const request: ClaudeRequest = { command, time: Date.now() };
    if (isRepeat(command, request.time, lastRequest)) return;
    lastRequest = request;
    if (!skillCurrent(source, destination) && !(await offerSkill('Use the old one'))) {
      // Nothing was started, so asking again at once is not a repeat.
      lastRequest = undefined;
      return;
    }
    if (!claudeFound()) {
      const message = `Claude Code was not found. Run this command in a terminal, in your project folder: ${command}`;
      if ((await vscode.window.showInformationMessage(message, 'Copy')) === 'Copy') {
        await vscode.env.clipboard.writeText(command);
      }
      return;
    }
    // Always a new one: in an old terminal Claude may still be running, or the shell may have left the project.
    // Python add-ons type into every new terminal, but leave one alone that was made hidden. And a
    // terminal that came back after a reload would be an empty shell that looks like a stopped Claude.
    const terminal = vscode.window.createTerminal({
      name: terminalName(wanted),
      cwd: root,
      hideFromUser: true,
      isTransient: true,
    });
    terminal.show();
    // Read before the command runs, so that it is the file as it was.
    writing.start(key, fileStamp(writtenFile(root, key)));
    started.get(key)?.run.dispose();
    const run = runInTerminal(terminal, command, () => setTimeout(() => commandEnded(key, request), END_DELAY));
    started.set(key, { terminal, request, run });
  }

  /** The list is written again from the project, so this asks first if there is one. */
  async function updateList(): Promise<void> {
    // Before the question, so that it is not answered for nothing.
    if (alreadyWriting(LIST_KEY) || mustWait({ kind: 'list' })) return;
    if (root !== undefined && existsSync(writtenFile(root, LIST_KEY))) {
      const question =
        'Claude Code will read the project again and update the feature list. Lessons already written are kept. On a large project this takes a few minutes.';
      if ((await vscode.window.showInformationMessage(question, { modal: true }, 'Update')) !== 'Update') return;
    }
    await ask({ kind: 'list' });
  }

  /** Asks which feature is missing from the list and has Claude Code look for it. */
  async function addFeature(): Promise<void> {
    // Before the box, so that nothing is typed into it for nothing.
    if (root === undefined) return sayNoFolder();
    if (alreadyWriting(LIST_KEY) || mustWait({ kind: 'add', words: '' })) return;
    const input = await vscode.window.showInputBox({
      title: 'Add a feature',
      prompt: 'What is missing from the list? Claude Code looks for it in the code and adds it.',
      placeHolder: 'For example: integrations',
      // Also called for the empty box as it opens, which is no mistake of the reader's.
      validateInput: (text) =>
        text.trim() !== '' && addWords(text) === undefined
          ? 'Use letters, numbers and spaces, up to 80 characters.'
          : undefined,
    });
    const words = input === undefined ? undefined : addWords(input);
    if (words !== undefined) await ask({ kind: 'add', words });
  }

  return vscode.Disposable.from(
    vscode.commands.registerCommand('featureTrail.installSkill', installSkill),
    vscode.commands.registerCommand('featureTrail.createList', () => ask({ kind: 'list' })),
    vscode.commands.registerCommand('featureTrail.updateList', updateList),
    vscode.commands.registerCommand('featureTrail.addFeature', addFeature),
    vscode.commands.registerCommand('featureTrail.createLesson', (featureId: unknown) =>
      // Without an id this would write the feature list, which is the other command.
      typeof featureId === 'string' ? ask({ kind: 'lesson', featureId }) : undefined,
    ),
    vscode.window.onDidCloseTerminal((closed) => {
      for (const [key, { terminal, request, run }] of started) {
        if (terminal !== closed) continue;
        started.delete(key);
        run.dispose();
        // Asking again after closing the terminal is meant, however soon it comes.
        if (lastRequest === request) lastRequest = undefined;
        writing.stop(key);
      }
    }),
    new vscode.Disposable(() => {
      for (const { run } of started.values()) run.dispose();
      // So that an end that is still being waited out says nothing.
      started.clear();
    }),
  );
}
