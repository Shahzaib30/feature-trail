// The commands that install the Claude skill and ask Claude Code to write lessons.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import * as vscode from 'vscode';
import {
  claudeCommand,
  claudeFound,
  copySkill,
  fileStamp,
  isRepeat,
  skillCurrent,
  skillInstalled,
  terminalName,
  type ClaudeRequest,
} from './claude';
import { withoutLinks } from './plainText';
import { LIST_KEY, writtenFile, type Writing } from './writing';

export function registerClaudeCommands(
  extensionUri: vscode.Uri,
  root: string | undefined,
  writing: Writing,
): vscode.Disposable {
  const source = vscode.Uri.joinPath(extensionUri, 'skill', 'feature-trail').fsPath;
  const destination = join(homedir(), '.claude', 'skills', 'feature-trail');

  let lastRequest: ClaudeRequest | undefined;
  /** The newest request for each key, with its terminal. */
  const started = new Map<string, { terminal: vscode.Terminal; request: ClaudeRequest }>();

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

  /** Runs Claude where the user can see it. Without Claude on the PATH, hands over the command instead. */
  async function ask(featureId?: string): Promise<void> {
    if (root === undefined) {
      void vscode.window.showInformationMessage('Open a project folder first.');
      return;
    }
    const key = featureId ?? LIST_KEY;
    if (alreadyWriting(key)) return;
    const command = claudeCommand(featureId);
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
    const terminal = vscode.window.createTerminal({ name: terminalName(featureId), cwd: root });
    terminal.show();
    started.set(key, { terminal, request });
    // Read before the command runs, so that it is the file as it was.
    writing.start(key, fileStamp(writtenFile(root, key)));
    terminal.sendText(command, true);
  }

  /** The list is written again from the project, so this asks first if there is one. */
  async function updateList(): Promise<void> {
    if (alreadyWriting(LIST_KEY)) return;
    if (root !== undefined && existsSync(writtenFile(root, LIST_KEY))) {
      const question =
        'Claude Code will read the project again and update the feature list. Lessons already written are kept. On a large project this takes a few minutes.';
      if ((await vscode.window.showInformationMessage(question, { modal: true }, 'Update')) !== 'Update') return;
    }
    await ask();
  }

  return vscode.Disposable.from(
    vscode.commands.registerCommand('featureTrail.installSkill', installSkill),
    vscode.commands.registerCommand('featureTrail.createList', () => ask()),
    vscode.commands.registerCommand('featureTrail.updateList', updateList),
    vscode.commands.registerCommand('featureTrail.createLesson', (featureId: unknown) =>
      // Without an id this would write the feature list, which is the other command.
      typeof featureId === 'string' ? ask(featureId) : undefined,
    ),
    vscode.window.onDidCloseTerminal((closed) => {
      for (const [key, { terminal, request }] of started) {
        if (terminal !== closed) continue;
        started.delete(key);
        // Asking again after closing the terminal is meant, however soon it comes.
        if (lastRequest === request) lastRequest = undefined;
        writing.stop(key);
      }
    }),
  );
}
