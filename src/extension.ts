import * as vscode from 'vscode';
import { registerClaudeCommands } from './claudeCommands';
import { loadTrail } from './core/load';
import type { ResolvedFeature, TrailModel } from './core/types';
import { featureIdOf } from './featureItem';
import { FeaturesView } from './featuresView';
import { LessonPanel } from './lessonPanel';
import { Progress } from './progress';

const RELOAD_DELAY = 300;

export function activate(context: vscode.ExtensionContext): void {
  // VS Code restarts extensions when the first folder changes, so it can be read once.
  const folder = vscode.workspace.workspaceFolders?.[0];
  const root = folder?.uri.fsPath;
  const progress = new Progress(context.workspaceState);
  const view = new FeaturesView(progress);
  const panel = new LessonPanel(root, vscode.Uri.joinPath(context.extensionUri, 'media'), progress, {
    onProgress: () => view.refresh(),
    onCodeGone: () => void reload(),
    onVisible: () => reloadSoon(),
  });

  let loads = 0;
  async function reload(): Promise<TrailModel> {
    const load = ++loads;
    const model: TrailModel = root === undefined ? { state: 'none', features: [] } : await loadTrail(root);
    // A slow load must not replace the result of a newer one.
    if (load === loads) {
      view.show(model);
      panel.update(model);
    }
    return model;
  }

  let timer: NodeJS.Timeout | undefined;
  const reloadSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(reload, RELOAD_DELAY);
  };

  /** Reads the project first, so that a lesson never opens with old line numbers. */
  const withFeature = (use: (resolved: ResolvedFeature) => unknown) => async (target: unknown) => {
    const featureId = featureIdOf(target);
    const { features } = await reload();
    const resolved = features.find(({ feature }) => feature.id === featureId);
    if (resolved) await use(resolved);
  };

  context.subscriptions.push(
    view,
    panel,
    registerClaudeCommands(context.extensionUri, root),
    { dispose: () => clearTimeout(timer) },
    vscode.commands.registerCommand('featureTrail.refresh', reload),
    vscode.commands.registerCommand('featureTrail.openFeature', withFeature((resolved) => panel.show(resolved))),
    vscode.commands.registerCommand('featureTrail.startHere', withFeature((resolved) => panel.openStart(resolved))),
    vscode.workspace.onDidSaveTextDocument(reloadSoon),
    vscode.workspace.onDidDeleteFiles(reloadSoon),
    vscode.workspace.onDidRenameFiles(reloadSoon),
    vscode.workspace.onDidChangeWorkspaceFolders(reloadSoon),
    // Code is often changed outside VS Code, for example by Claude Code in a terminal.
    vscode.window.onDidChangeWindowState(({ focused }) => focused && reloadSoon()),
    view.tree.onDidChangeVisibility(({ visible }) => visible && reloadSoon()),
  );

  if (folder) {
    // The folder is named on its own too: deleting it is reported only for the folder itself.
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(folder, '{.featuretrail,.featuretrail/**}'),
    );
    watcher.onDidCreate(reloadSoon);
    watcher.onDidChange(reloadSoon);
    watcher.onDidDelete(reloadSoon);
    context.subscriptions.push(watcher);
  }

  void reload();
}
