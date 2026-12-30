import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { locateSnippet } from '../skill/feature-trail/lib.mjs';
import { claudeCommand, claudeFound, modelFrom } from './claude';
import { columnsFor } from './columns';
import { findInside } from './core/inside';
import type { Anchor, Located, ResolvedFeature, TrailModel } from './core/types';
import { renderLesson } from './lessonHtml';
import { clampStep, lessonArrived, toLessonView } from './lessonView';
import { withoutLinks } from './plainText';
import type { Progress } from './progress';
import type { Writing } from './writing';

/** What media/lesson.js sends. */
type Message =
  | { type: 'select'; index: number }
  | { type: 'open' | 'prev' | 'next' | 'refresh' | 'create' | 'start' | 'copy' | 'rewrite' };

interface Events {
  /** A step was finished. */
  onProgress(): void;
  /** Code turned out to be gone since the project was last read. */
  onCodeGone(): void;
  /** The panel is in view again after being hidden, so what it shows may be old. */
  onVisible(): void;
}

/** The lesson beside the editor, and the code line it points at. There is only ever one. */
export class LessonPanel implements vscode.Disposable {
  private panel?: vscode.WebviewPanel;
  private shown?: ResolvedFeature;
  private current = 0;
  /** The view last drawn, as JSON. */
  private drawn?: string;
  private highlight?: vscode.TextEditorDecorationType;
  /** Counts the requests to open code, so that a slow one cannot win over a newer one. */
  private openings = 0;

  constructor(
    private readonly root: string | undefined,
    private readonly media: vscode.Uri,
    private readonly progress: Progress,
    private readonly writing: Pick<Writing, 'status' | 'stoppedBy'>,
    private readonly events: Events,
  ) {}

  /** Opens a feature at its first step, or brings it back at the current step if it is open already. */
  async show(resolved: ResolvedFeature): Promise<void> {
    if (!this.panel) await makeRoomBeside();
    const alreadyOpen = this.shown?.feature.id === resolved.feature.id;
    this.shown = resolved;
    if (this.panel) this.panel.reveal(columnsFor(this.panel.viewColumn).panel);
    else this.panel = this.createPanel();
    if (alreadyOpen) this.render();
    else this.select(0);
  }

  /**
   * Draws the open feature again from a new model. Keeps what is there if the feature is not in it.
   * A lesson that was not there before opens at its first step, with the code if the panel is in view.
   */
  update(model: TrailModel): void {
    const resolved = model.features.find(({ feature }) => feature.id === this.shown?.feature.id);
    if (!resolved) return;
    const arrived = lessonArrived(this.shown, resolved, this.panel?.visible ?? false);
    this.shown = resolved;
    if (arrived) this.select(0);
    else this.render();
  }

  /** Draws again what is shown, after something beside the model changed. */
  redraw(): void {
    this.render();
  }

  async openStart({ feature, start }: ResolvedFeature): Promise<void> {
    await this.openCode({ ...feature.start, ...start });
  }

  dispose(): void {
    this.panel?.dispose();
  }

  private createPanel(): vscode.WebviewPanel {
    const panel = vscode.window.createWebviewPanel('featureTrail.lesson', '', columnsFor(undefined).panel, {
      enableScripts: true,
      localResourceRoots: [this.media],
    });
    panel.webview.onDidReceiveMessage((message: Message) => this.receive(message));
    // The event also comes when only the focus changes.
    let visible = true;
    panel.onDidChangeViewState(() => {
      if (panel.visible && !visible) this.events.onVisible();
      visible = panel.visible;
    });
    panel.onDidDispose(() => {
      this.panel = undefined;
      this.shown = undefined;
      this.drawn = undefined;
      this.openings++;
      this.clearHighlight();
    });
    return panel;
  }

  private receive(message: Message): void {
    if (!this.shown) return;
    const steps = this.shown.lesson?.steps ?? [];
    const { id } = this.shown.feature;
    switch (message.type) {
      case 'select':
        if (steps[message.index]) this.select(message.index);
        break;
      case 'prev':
        if (steps[this.current - 1]) this.select(this.current - 1);
        break;
      case 'next':
        if (steps[this.current + 1]) this.select(this.current + 1);
        break;
      case 'open':
        void this.openCode(steps[this.current]);
        break;
      case 'start':
        void this.openStart(this.shown);
        break;
      case 'create':
      case 'refresh':
        void writeLesson(id);
        break;
      case 'rewrite':
        void rewriteLesson(id);
        break;
      case 'copy':
        void vscode.env.clipboard.writeText(lessonCommand(id));
        break;
    }
  }

  private select(index: number): void {
    this.current = index;
    this.render();
    void this.openCode(this.shown?.lesson?.steps[index]);
  }

  private render(): void {
    if (!this.panel || !this.shown) return;
    const { feature, lesson } = this.shown;
    if (lesson) {
      // A lesson that was written again may have fewer steps.
      this.current = clampStep(this.current, lesson.steps.length);
      if (!this.progress.done(feature.id).includes(this.current)) {
        this.progress.markDone(feature.id, this.current);
        this.events.onProgress();
      }
    }
    const view = toLessonView(this.shown, {
      current: this.current,
      done: this.progress.done(feature.id),
      claudeFound: claudeFound(),
      command: lessonCommand(feature.id),
      writing: this.writing.status(feature.id),
      stoppedBy: this.writing.stoppedBy(feature.id),
    });
    // Every saved file leads here, and drawing the same page again would only make it flicker.
    const drawn = JSON.stringify(view);
    if (drawn === this.drawn) return;
    this.drawn = drawn;

    const { webview } = this.panel;
    const mediaUri = (name: string) => webview.asWebviewUri(vscode.Uri.joinPath(this.media, name)).toString();
    this.panel.title = feature.name;
    webview.html = renderLesson(view, {
      nonce: randomBytes(16).toString('hex'),
      cssUri: mediaUri('lesson.css'),
      jsUri: mediaUri('lesson.js'),
      cspSource: webview.cspSource,
    });
  }

  /** Shows a line beside the panel and leaves the focus where it is. */
  private async openCode(anchor?: Anchor & Located): Promise<void> {
    const opening = ++this.openings;
    this.clearHighlight();
    if (this.root === undefined || anchor?.currentLine === undefined) return;
    const { file, snippet, currentLine } = anchor;
    try {
      const found = await findInside(this.root, file);
      if (opening !== this.openings) return;
      if ('problem' in found) {
        if (found.problem === 'missing') return this.codeGone(file);
        inform(`${file} is a link to a file outside this project, so it was not opened.`);
        return;
      }
      const document = await vscode.workspace.openTextDocument(vscode.Uri.file(found.path));
      if (opening !== this.openings) return;
      // The file may have changed since the project was read, or have edits that are not saved.
      const { line } = locateSnippet(document.getText(), currentLine, snippet);
      if (line === undefined) return this.codeGone(file);

      const start = new vscode.Position(line - 1, 0);
      const range = new vscode.Range(start, start);
      const editor = await vscode.window.showTextDocument(document, {
        viewColumn: columnsFor(this.panel?.viewColumn).code,
        preserveFocus: true,
        selection: range,
      });
      // Without a panel nothing would take the highlight away again.
      if (opening !== this.openings || !this.panel) return;
      editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
      this.highlight = vscode.window.createTextEditorDecorationType({
        isWholeLine: true,
        backgroundColor: new vscode.ThemeColor('editor.findMatchHighlightBackground'),
      });
      editor.setDecorations(this.highlight, [range]);
    } catch (error) {
      inform(`${file} could not be opened. ${error instanceof Error ? error.message : error}`);
    }
  }

  private codeGone(file: string): void {
    inform(`The code changed: this line is no longer in ${file}.`);
    this.events.onCodeGone();
  }

  /** Disposing the decoration type removes it from every editor, also one that was closed and opened again. */
  private clearHighlight(): void {
    this.highlight?.dispose();
    this.highlight = undefined;
  }
}

/**
 * VS Code ignores the column of a new webview panel while the window has only one, empty editor
 * group. The panel would land in the first group, so in that case the second one is made here.
 */
async function makeRoomBeside(): Promise<void> {
  const groups = vscode.window.tabGroups.all;
  if (groups.length !== 1 || groups[0].tabs.length > 0) return;
  await vscode.commands.executeCommand('vscode.setEditorLayout', { orientation: 0, groups: [{}, {}] });
}

const writeLesson = (featureId: string) => vscode.commands.executeCommand('featureTrail.createLesson', featureId);

/** The lesson there is gets replaced, so this asks first. */
async function rewriteLesson(featureId: string): Promise<void> {
  const question = 'Claude Code will write this lesson again from the code. It replaces the lesson you have.';
  const choice = await vscode.window.showInformationMessage(question, { modal: true }, 'Write again');
  if (choice === 'Write again') await writeLesson(featureId);
}

/** The command a reader without Claude Code is given to run. */
function lessonCommand(featureId: string): string {
  const model = modelFrom(vscode.workspace.getConfiguration('featureTrail').get('model'));
  return claudeCommand({ kind: 'lesson', featureId }, model ?? '');
}

const inform = (message: string) => void vscode.window.showInformationMessage(withoutLinks(message));
