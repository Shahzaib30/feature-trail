import * as vscode from 'vscode';
import { GROUPS } from '../skill/feature-trail/lib.mjs';
import type { Group, ResolvedFeature, TrailModel } from './core/types';
import { featureContext, featureIcon } from './featureItem';
import type { Progress } from './progress';
import { viewMessage } from './viewMessage';
import { viewTitle } from './viewTitle';

type Node = Group | ResolvedFeature;

/** The Features list in the side bar. */
export class FeaturesView implements vscode.TreeDataProvider<Node>, vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private features: ResolvedFeature[] = [];
  readonly tree = vscode.window.createTreeView<Node>('featureTrail.features', { treeDataProvider: this });

  constructor(private readonly progress: Progress) {}

  show(model: TrailModel): void {
    this.features = model.features;
    // package.json picks the welcome text by this key. That text is fixed and VS Code hides it
    // when there is a message, so there is only a message when there is no welcome text.
    void vscode.commands.executeCommand('setContext', 'featureTrail.state', model.state);
    this.tree.message = viewMessage(model);
    // Not the description: VS Code hides that when a container has only one view.
    this.tree.title = viewTitle(vscode.workspace.workspaceFolders?.length ?? 0);
    this.refresh();
  }

  /** Draws the list again, for example after a step was finished. */
  refresh(): void {
    this.changed.fire();
  }

  getChildren(node?: Node): Node[] {
    if (node === undefined) return GROUPS.filter((group) => this.inGroup(group).length > 0);
    return typeof node === 'string' ? this.inGroup(node) : [];
  }

  getTreeItem(node: Node): vscode.TreeItem {
    if (typeof node === 'string') return new vscode.TreeItem(node, vscode.TreeItemCollapsibleState.Expanded);
    const { feature, start, lesson, stale, lessonError } = node;
    const item = new vscode.TreeItem(feature.name);
    item.id = feature.id;
    item.description = feature.summary;
    item.tooltip = [feature.summary, stale && 'Some of this code has changed.', lessonError].filter(Boolean).join('\n');
    const finished = this.progress.isFinished(feature.id, lesson?.steps.length ?? 0);
    item.iconPath = new vscode.ThemeIcon(featureIcon(node, finished));
    item.contextValue = featureContext(start);
    item.command = { command: 'featureTrail.openFeature', title: 'Open lesson', arguments: [feature.id] };
    return item;
  }

  dispose(): void {
    this.tree.dispose();
    this.changed.dispose();
  }

  private inGroup(group: Group): ResolvedFeature[] {
    return this.features.filter(({ feature }) => feature.group === group);
  }
}
