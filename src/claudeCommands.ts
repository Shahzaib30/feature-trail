// The commands that install the Claude skill and ask Claude Code to write lessons.
import { homedir } from 'node:os';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { claudeCommand, claudeFound, copySkill, isRepeat, skillInstalled, type ClaudeRequest } from './claude';
import { withoutLinks } from './plainText';

const TERMINAL_NAME = 'Feature Trail';

export function registerClaudeCommands(extensionUri: vscode.Uri, root: string | undefined): vscode.Disposable {
  const source = vscode.Uri.joinPath(extensionUri, 'skill', 'feature-trail').fsPath;
  const destination = join(homedir(), '.claude', 'skills', 'feature-trail');

  let lastRequest: ClaudeRequest | undefined;

  /** Asks first. Returns whether the skill was copied. */
  async function installSkill(): Promise<boolean> {
    const [question, confirm] = skillInstalled(destination)
      ? ['Update the Feature Trail skill in ~/.claude/skills/feature-trail?', 'Update']
      : ['Copy the Feature Trail skill to ~/.claude/skills/feature-trail?', 'Install'];
    if ((await vscode.window.showInformationMessage(question, { modal: true }, confirm)) !== confirm) return false;
    try {
      await copySkill(source, destination);
    } catch (error) {
      const reason = error instanceof Error ? error.message : error;
      void vscode.window.showErrorMessage(withoutLinks(`The skill could not be copied. ${reason}`));
      return false;
    }
    void vscode.window.showInformationMessage(`The Feature Trail skill is in ${destination}`);
    return true;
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
    if (!skillInstalled(destination) && !(await installSkill())) {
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
    const terminal = vscode.window.createTerminal({ name: TERMINAL_NAME, cwd: root });
    terminal.show();
    terminal.sendText(command, true);
  }

  return vscode.Disposable.from(
    vscode.commands.registerCommand('featureTrail.installSkill', installSkill),
    vscode.commands.registerCommand('featureTrail.createList', () => ask()),
    vscode.commands.registerCommand('featureTrail.createLesson', (featureId: unknown) =>
      // Without an id this would write the feature list, which is the other command.
      typeof featureId === 'string' ? ask(featureId) : undefined,
    ),
  );
}
