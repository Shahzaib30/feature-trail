import * as vscode from 'vscode';
import { fileStamp } from './claude';
import { registerClaudeCommands } from './claudeCommands';
import { loadTrail } from './core/load';
import type { ResolvedFeature, TrailModel } from './core/types';
import { featureIdOf } from './featureItem';
import { FeaturesView } from './featuresView';
import { LessonPanel } from './lessonPanel';
import { Progress } from './progress';
import { isWritten, writtenFile, Writing } from './writing';

const RELOAD_DELAY = 300;

export function activate(context: vscode.ExtensionContext): void {
  // VS Code restarts extensions when the first folder changes, so it can be read once.
  const folder = vscode.workspace.workspaceFolders?.[0];
  const root = folder?.uri.fsPath;
  const progress = new Progress(context.workspaceState);
  // True while a load settles the requests. The view and the panel still hold the old model then, and
  // drawing it without the request would show "No lesson yet" just before the new lesson.
  let applying = false;
  // Only runs after a request, when the view and the panel exist.
  const writing = new Writing(() => {
    if (applying) return;
    view.refresh();
    panel.redraw();
  });
  const stampNow = (key: string) => (root === undefined ? undefined : fileStamp(writtenFile(root, key)));
  const view = new FeaturesView(progress, writing);
  const media = vscode.Uri.joinPath(context.extensionUri, 'media');
  const panel = new LessonPanel(root, media, progress, writing, {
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
      // Before drawing, so that both show the settled state. They draw right after this, from the new model.
      applying = true;
      try {
        writing.settle((key, stamp) => isWritten(key, stamp, model, stampNow));
      } finally {
        applying = false;
      }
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
    registerClaudeCommands(context.extensionUri, root, writing, reload),
    { dispose: () => clearTimeout(timer) },
    vscode.commands.registerCommand('featureTrail.refresh', reload),
    vscode.commands.registerCommand('featureTrail.openFeature', withFeature((resolved) => panel.show(resolved))),
    vscode.commands.registerCommand('featureTrail.startHere', withFeature((resolved) => panel.openStart(resolved))),
    vscode.workspace.onDidSaveTextDocument(reloadSoon),
    vscode.workspace.onDidDeleteFiles(reloadSoon),
    vscode.workspace.onDidRenameFiles(reloadSoon),
    vscode.workspace.onDidChangeWorkspaceFolders(reloadSoon),
    // The command the page gives to copy names the model.
    vscode.workspace.onDidChangeConfiguration((change) => {
      if (change.affectsConfiguration('featureTrail.model')) panel.redraw();
    }),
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
