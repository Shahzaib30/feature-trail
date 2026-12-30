// Starts a command in a terminal and, where VS Code can tell, says when it has ended.
import * as vscode from 'vscode';
import { isOurEnd } from './claude';

/** How long a new terminal gets to report its shell integration. */
const INTEGRATION_WAIT = 3000;

/**
 * Runs `command` once. `onEnd` is called when it has ended, and never for a shell without integration.
 * Disposing stops the waiting and the listening, so a command that has not started yet never does.
 */
export function runInTerminal(terminal: vscode.Terminal, command: string, onEnd: () => void): vscode.Disposable {
  let waiting: vscode.Disposable | undefined;
  let listening: vscode.Disposable | undefined;
  let timer: NodeJS.Timeout | undefined;
  const stopWaiting = () => {
    clearTimeout(timer);
    waiting?.dispose();
  };

  function run(integration: vscode.TerminalShellIntegration | undefined): void {
    // Nothing that was waited for may start the command a second time.
    stopWaiting();
    if (terminal.exitStatus !== undefined) return;
    if (integration === undefined) {
      terminal.sendText(command, true);
      return;
    }
    // Listening first, so that a command that ends at once is not missed. The terminal and the command
    // line are compared, not the execution: VS Code may report another one when the line it sees differs.
    listening = vscode.window.onDidEndTerminalShellExecution((ended) => {
      if (ended.terminal !== terminal || !isOurEnd(ended.execution.commandLine.value, command)) return;
      listening?.dispose();
      onEnd();
    });
    integration.executeCommand(command);
  }

  if (terminal.shellIntegration) {
    run(terminal.shellIntegration);
  } else {
    waiting = vscode.window.onDidChangeTerminalShellIntegration((changed) => {
      if (changed.terminal === terminal) run(changed.shellIntegration);
    });
    timer = setTimeout(() => run(terminal.shellIntegration), INTEGRATION_WAIT);
  }

  return new vscode.Disposable(() => {
    stopWaiting();
    listening?.dispose();
  });
}
