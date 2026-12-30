// Draws the lesson panel as one HTML document. Lesson files come from the project, so none of
// their text is trusted: everything goes through `esc` on its way into the page.
import { wrapRows } from './core/layout';
import type { Kind, Located } from './core/types';
import type { StopReason, WritingStatus } from './writing';

export interface StepView {
  title: string;
  kind: Kind;
  explain: string;
  example: string;
  status: Located['status'];
}

export interface ChangeView {
  want: string;
  stepIndex: number;
  note: string;
}

export interface LessonView {
  featureId: string;
  name: string;
  summary: string;
  example?: string;
  steps: StepView[];
  /** Index of the step being read. */
  current: number;
  /** Indexes of the finished steps. */
  done: number[];
  changes: ChangeView[];
  stale: boolean;
  hasLesson: boolean;
  /** Why the lesson file could not be used. Only set when `hasLesson` is false. */
  lessonError?: string;
  /** The lesson file is in a newer format, so only a newer version of Feature Trail can show it. */
  lessonNewer: boolean;
  startStatus: Located['status'];
  claudeFound: boolean;
  /** What to type to create or refresh this lesson. */
  command: string;
  /** What became of the request to Claude to write this lesson, if there was one. */
  writing?: WritingStatus;
  /** Why that request stopped, when `writing` is 'stopped'. */
  stoppedBy?: StopReason;
}

export interface RenderOptions {
  nonce: string;
  cssUri: string;
  jsUri: string;
  cspSource: string;
}

type Action = 'open' | 'prev' | 'next' | 'refresh' | 'create' | 'start' | 'copy' | 'rewrite';

/** lesson.css lays a row out in this many columns. */
const STEPS_PER_ROW = 4;

/** A lesson with more steps than this has its diagram in a box of its own, so that the text stays near. */
const LONG_LESSON = 9;

export function renderLesson(view: LessonView, opts: RenderOptions): string {
  const csp = `default-src 'none'; style-src ${esc(opts.cspSource)}; script-src 'nonce-${esc(opts.nonce)}'`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(view.name)}</title>
<link rel="stylesheet" href="${esc(opts.cssUri)}">
</head>
<body>
<main>
${header(view)}
${view.hasLesson ? lesson(view) : noLesson(view)}
</main>
<script nonce="${esc(opts.nonce)}" src="${esc(opts.jsUri)}"></script>
</body>
</html>`;
}

function header(view: LessonView): string {
  const progress = `<p class="progress">step ${view.current + 1} of ${view.steps.length}</p>`;
  return `<header>
<div class="heading"><h1>${esc(view.name)}</h1>${view.hasLesson ? progress : ''}</div>
<p>${esc(view.summary)}</p>
${view.example ? `<p class="quiet">The example: ${esc(view.example)}</p>` : ''}
</header>`;
}

function lesson(view: LessonView): string {
  return [notice(view), diagram(view), currentStep(view), commonChanges(view), writeAgain(view)].join('\n');
}

/** What to know before reading the steps. While Claude is at work there is nothing to refresh. */
function notice(view: LessonView): string {
  if (view.writing === 'writing') {
    return '<section class="note"><p>Claude is writing this lesson again. Look at the terminal. If Claude stopped, close the terminal.</p></section>';
  }
  const exited =
    view.writing === 'stopped' && view.stoppedBy === 'exited'
      ? '<section class="note"><p>Claude stopped before the lesson was written again. The terminal shows why.</p></section>'
      : '';
  return exited + (view.stale ? banner(view) : '');
}

function banner(view: LessonView): string {
  const [advice, control] = view.claudeFound
    ? ['Refresh asks Claude to update it, in a terminal you can see.', button('refresh', 'Refresh')]
    : ['To update it, run this command in a terminal, in your project folder.', commandToCopy(view.command)];
  return `<section class="banner">
<p><strong>Some of the code in this lesson has changed.</strong> ${advice}</p>
${control}
</section>`;
}

function diagram(view: LessonView): string {
  const rows = wrapRows(view.steps.length, STEPS_PER_ROW).map(
    (row) => `<div class="row">${row.map((index) => box(view, index)).join('<span class="arrow"></span>')}</div>`,
  );
  const long = view.steps.length > LONG_LESSON ? ' long' : '';
  return `<nav class="flow${long}" aria-label="Steps">
${rows.join('\n<div class="turn"><span class="head"></span></div>\n')}
</nav>`;
}

function box(view: LessonView, index: number): string {
  const { title, kind, status } = view.steps[index];
  const current = index === view.current;
  const done = view.done.includes(index);
  const missing = status === 'missing';
  const classes = ['step', `kind-${esc(kind)}`, current && 'current', done && 'done', missing && 'missing'];
  const label = missing ? 'code changed' : current ? 'you are here' : esc(kind);
  return [
    `<button class="${classes.filter(Boolean).join(' ')}" data-index="${index}"${current ? ' aria-current="step"' : ''}>`,
    `<span class="number">${index + 1}</span> <span class="title">${esc(title)}</span> <span class="label">${label}</span>`,
    done ? ' <span class="tick" role="img" aria-label="finished"></span>' : '',
    '</button>',
  ].join('');
}

function currentStep(view: LessonView): string {
  const { title, explain, example, status } = view.steps[view.current];
  const missing = status === 'missing';
  return `<section>
<h2>${esc(title)}</h2>
${missing ? '<p class="warning">The line this step explains is no longer in the project, so it cannot be opened.</p>' : ''}
<p>${esc(explain)}</p>
<p class="example"><span class="quiet">Example here</span> ${esc(example)}</p>
<div class="controls">
${button('open', 'Open code', { primary: true, disabled: missing })}
${button('prev', 'Previous', { disabled: view.current === 0 })}
${button('next', 'Next', { disabled: view.current === view.steps.length - 1 })}
</div>
</section>`;
}

function commonChanges({ changes }: LessonView): string {
  if (changes.length === 0) return '';
  const items = changes.map(
    ({ want, stepIndex, note }) => `<li>
<button class="change" data-index="${stepIndex}"><span class="want">${esc(want)}</span> <span class="quiet">step ${stepIndex + 1}</span></button>
<p class="quiet">${esc(note)}</p>
</li>`,
  );
  return `<section>
<h2>Common changes</h2>
<ul>
${items.join('\n')}
</ul>
</section>`;
}

/** A lesson can be thin and still pass the check, so it can be asked for again at any time. */
function writeAgain({ writing }: LessonView): string {
  if (writing === 'writing') return '';
  return `<section><div class="controls">${button('rewrite', 'Write this lesson again')}</div></section>`;
}

function noLesson(view: LessonView): string {
  const startMissing = view.startStatus === 'missing';
  const warning = startMissing
    ? '<p class="warning">The code changed: the line where this feature starts is no longer in the project.</p>'
    : '';
  const start = (primary: boolean) => button('start', 'Open first line', { primary, disabled: startMissing });
  const startNote = startMissing
    ? ''
    : '<p class="quiet">Open first line shows the one line where this feature begins. It is not a lesson.</p>';

  const broken = view.lessonError !== undefined;
  if (view.writing === 'writing') {
    return `<section>
<h2 class="writing">Claude is writing this lesson…</h2>
<p>Look at the terminal. If Claude asks permission to save the file or run the check, answer yes. This page changes to the lesson when it is ready.</p>
<p class="quiet">If Claude stopped without writing it, close the terminal. ${broken ? 'Refresh' : 'Create lesson'} comes back.</p>
${warning}
<div class="controls">${start(true)}</div>
${startNote}
</section>`;
  }

  const problem = broken ? `<p class="warning">The lesson cannot be shown. ${esc(view.lessonError ?? '')}</p>` : '';
  if (view.lessonNewer) {
    // Writing the lesson again would replace it with one in the old format.
    return `<section>
${problem}
${warning}
<div class="controls">${start(true)}</div>
${startNote}
</section>`;
  }

  const heading = broken ? '' : '<h2>No lesson yet</h2>';
  if (view.claudeFound) {
    const why =
      view.stoppedBy === 'exited'
        ? 'Claude stopped before the lesson was written. The terminal shows why.'
        : 'The terminal was closed before the lesson was written.';
    const stopped = view.writing === 'stopped' ? `<section><p>${why}</p></section>` : '';
    const [advice, control] = broken
      ? [
          'Refresh asks Claude to write it again, in a terminal you can see.',
          button('refresh', 'Refresh', { primary: true }),
        ]
      : [
          "Claude Code can write one. It opens a terminal, reads this feature's code and writes the steps. It usually takes a few minutes and may ask permission to save the file: answer yes.",
          button('create', 'Create lesson', { primary: true }),
        ];
    return `${stopped}
<section>
${heading}
${problem}
<p>${advice}</p>
${warning}
<div class="controls">
${control}
${start(false)}
</div>
${startNote}
</section>`;
  }
  const [commandHeading, advice] = broken
    ? ['Write the lesson again', 'To replace the lesson file']
    : ['Create the lesson', 'There is no lesson for this feature yet. To create one'];
  return `<section>
${heading}
${warning}
<div class="controls">${start(true)}</div>
${startNote}
</section>
<section>
<h2>${commandHeading}</h2>
${problem}
<p>${advice}, run this command in a terminal, in your project folder. It needs Claude Code.</p>
${commandToCopy(view.command)}
</section>`;
}

function commandToCopy(command: string): string {
  return `<div class="command"><code>${esc(command)}</code>${button('copy', 'Copy')}</div>`;
}

function button(action: Action, label: string, { primary = false, disabled = false } = {}): string {
  const classes = primary ? 'button primary' : 'button';
  return `<button class="${classes}" data-action="${action}"${disabled ? ' disabled' : ''}>${label}</button>`;
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Makes text safe both between tags and inside a quoted attribute. */
function esc(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ENTITIES[character]);
}
