import * as vscode from 'vscode';
import type { Group, ResolvedFeature, TrailModel } from './core/types';
import { groupDescription, groupNames, startsOpen } from './featureGroups';
import { FEATURE_LOOK, featureContext, featureState } from './featureItem';
import type { Progress } from './progress';
import { viewMessage } from './viewMessage';
import { viewTitle } from './viewTitle';
import { LIST_KEY, type Writing } from './writing';

type Node = Group | ResolvedFeature;

/** The Features list in the side bar. */
export class FeaturesView implements vscode.TreeDataProvider<Node>, vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private model: TrailModel = { state: 'none', features: [] };
  readonly tree = vscode.window.createTreeView<Node>('featureTrail.features', { treeDataProvider: this });

  constructor(
    private readonly progress: Progress,
    private readonly writing: Writing,
  ) {}

  show(model: TrailModel): void {
    this.model = model;
    // package.json picks the welcome text by this key. That text is fixed and VS Code hides it
    // when there is a message, so there is only a message when there is no welcome text, or when
    // Claude is writing the list and the welcome text would ask for what is under way.
    void vscode.commands.executeCommand('setContext', 'featureTrail.state', model.state);
    // Not the description: VS Code hides that when a container has only one view.
    this.tree.title = viewTitle(vscode.workspace.workspaceFolders?.length ?? 0);
    this.refresh();
  }

  /** Draws the list and its message again, for example after a step was finished or a request to Claude started. */
  refresh(): void {
    this.tree.message = viewMessage(this.model, this.writing.status(LIST_KEY));
    this.changed.fire();
  }

  getChildren(node?: Node): Node[] {
    if (node === undefined) return this.groups();
    return typeof node === 'string' ? this.inGroup(node) : [];
  }

  getTreeItem(node: Node): vscode.TreeItem {
    if (typeof node === 'string') return this.groupItem(node);
    const { feature, start, lesson, stale, lessonError } = node;
    const item = new vscode.TreeItem(feature.name);
    item.id = feature.id;
    item.tooltip = [feature.summary, stale && 'Some of this code has changed.', lessonError].filter(Boolean).join('\n');
    const finished = this.progress.isFinished(feature.id, lesson?.steps.length ?? 0);
    const { icon, text } = FEATURE_LOOK[featureState(node, finished, this.writing.status(feature.id))];
    item.iconPath = new vscode.ThemeIcon(icon);
    item.description = text;
    item.contextValue = featureContext(start);
    item.command = { command: 'featureTrail.openFeature', title: 'Open lesson', arguments: [feature.id] };
    return item;
  }

  dispose(): void {
    this.tree.dispose();
    this.changed.dispose();
  }

  private groups(): Group[] {
    return groupNames(this.model.features.map(({ feature }) => feature));
  }

  private groupItem(group: Group): vscode.TreeItem {
    const { Expanded, Collapsed } = vscode.TreeItemCollapsibleState;
    const open = startsOpen(this.groups().indexOf(group), this.model.features.length);
    const item = new vscode.TreeItem(group, open ? Expanded : Collapsed);
    item.id = `group:${group}`;
    item.description = groupDescription(this.inGroup(group).length);
    return item;
  }

  private inGroup(group: Group): ResolvedFeature[] {
    return this.model.features.filter(({ feature }) => feature.group === group);
  }
}
