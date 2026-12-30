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
  type ClaudeRequest,
} from './claude';
import { withoutLinks } from './plainText';
import { LIST_KEY, writtenFile, type Writing } from './writing';

const TERMINAL_NAME = 'Feature Trail';

export function registerClaudeCommands(
  extensionUri: vscode.Uri,
  root: string | undefined,
  writing: Writing,
): vscode.Disposable {
  const source = vscode.Uri.joinPath(extensionUri, 'skill', 'feature-trail').fsPath;
  const destination = join(homedir(), '.claude', 'skills', 'feature-trail');

  let lastRequest: ClaudeRequest | undefined;
  /** The terminal of the newest request for each key. */
  const terminals = new Map<string, vscode.Terminal>();

  /** Asks first. */
  async function installSkill(): Promise<void> {
    if (skillCurrent(source, destination)) {
      void vscode.window.showInformationMessage('The Feature Trail skill is up to date.');
      return;
    }
    const [question, confirm] = skillInstalled(destination)
      ? [
          'The Feature Trail skill in ~/.claude/skills/feature-trail is older than this version of Feature Trail. Update it?',
          'Update',
        ]
      : ['Copy the Feature Trail skill to ~/.claude/skills/feature-trail?', 'Install'];
    if ((await vscode.window.showInformationMessage(question, { modal: true }, confirm)) !== confirm) return;
    try {
      await copySkill(source, destination);
    } catch (error) {
      const reason = error instanceof Error ? error.message : error;
      void vscode.window.showErrorMessage(withoutLinks(`The skill could not be copied. ${reason}`));
      return;
    }
    void vscode.window.showInformationMessage(`The Feature Trail skill is in ${destination}`);
  }

  /** Runs Claude where the user can see it. Without Claude on the PATH, hands over the command instead. */
  async function ask(featureId?: string): Promise<void> {
    if (root === undefined) {
      void vscode.window.showInformationMessage('Open a project folder first.');
      return;
    }
    const command = claudeCommand(featureId);
    const now = Date.now();
    if (isRepeat(command, now, lastRequest)) return;
    lastRequest = { command, time: now };
    if (!skillCurrent(source, destination)) {
      await installSkill();
      // An older skill still works, so only a missing one stops here.
      if (!skillInstalled(destination)) {
        // Nothing was started, so asking again at once is not a repeat.
        lastRequest = undefined;
        return;
      }
    }
    if (!claudeFound()) {
      const message = `Claude Code was not found. Run this command in a terminal, in your project folder: ${command}`;
      if ((await vscode.window.showInformationMessage(message, 'Copy')) === 'Copy') {
        await vscode.env.clipboard.writeText(command);
      }
      return;
    }
    // Always a new one: in an old terminal Claude may still be running, or the shell may have left the project.
    const terminal = vscode.window.createTerminal({ name: TERMINAL_NAME, cwd: root });
    terminal.show();
    const key = featureId ?? LIST_KEY;
    terminals.set(key, terminal);
    // Read before the command runs, so that it is the file as it was.
    writing.start(key, fileStamp(writtenFile(root, key)));
    terminal.sendText(command, true);
  }

  /** The list is written again from the project, so this asks first if there is one. */
  async function updateList(): Promise<void> {
    if (root !== undefined && existsSync(writtenFile(root, LIST_KEY))) {
      const question =
        'Claude Code will read the project again and update the feature list. Lessons already written are kept.';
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
      for (const [key, terminal] of terminals) {
        if (terminal !== closed) continue;
        terminals.delete(key);
        writing.stop(key);
      }
    }),
  );
}
