import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { wrapRows } from '../src/core/layout';
import type { Kind, Located } from '../src/core/types';
import { renderLesson, type LessonView } from '../src/lessonHtml';

const opts = { nonce: 'abc123', cssUri: 'vsc://media/lesson.css', jsUri: 'vsc://media/lesson.js', cspSource: 'vsc://media' };

const KINDS: Kind[] = ['entry', 'screen', 'logic', 'data', 'external', 'output'];

interface Options extends Partial<Omit<LessonView, 'steps'>> {
  steps?: number;
  title?: string;
  explain?: string;
  status?: Record<number, Located['status']>;
}

function view({ steps = 5, title, explain, status = {}, ...rest }: Options = {}): LessonView {
  return {
    featureId: 'login',
    name: 'Login',
    summary: 'Lets a user sign in.',
    example: 'A user signs in as user@example.com',
    steps: Array.from({ length: steps }, (_, i) => ({
      title: title ?? `Title ${i + 1}`,
      kind: KINDS[i % KINDS.length],
      explain: explain ?? `Explanation ${i + 1}`,
      example: `Example ${i + 1}`,
      status: status[i] ?? 'exact',
    })),
    current: 0,
    done: [],
    changes: [{ want: 'Change the error message', stepIndex: 2, note: 'Edit the catch block.' }],
    stale: false,
    hasLesson: true,
    lessonNewer: false,
    startStatus: 'exact',
    claudeFound: true,
    command: 'claude "/feature-trail login"',
    ...rest,
  };
}

/** The opening tag of the first element with this attribute. */
const tag = (html: string, attribute: string) => html.match(new RegExp(`<[^>]*${attribute}[^>]*>`))?.[0];
/** The labels of the action buttons, in order. */
const buttons = (html: string) => [...html.matchAll(/<button[^>]*data-action[^>]*>([^<]*)</g)].map((match) => match[1]);
const stepClasses = (html: string) => [...html.matchAll(/class="(step[^"]*)"/g)].map((match) => match[1]);

const EXPLAINED =
  "Claude Code can write one. It opens a terminal, reads this feature's code and writes the steps. It usually takes a few minutes and may ask permission to save the file: answer yes.";
const CLOSED = 'The terminal was closed before the lesson was written.';
const EXITED = 'Claude stopped before the lesson was written. The terminal shows why.';
const STOPPED = '<p class="quiet">If Claude stopped without writing it, close the terminal. Create lesson comes back.</p>';
const STOPPED_BROKEN =
  '<p class="quiet">If Claude stopped without writing it, close the terminal. Refresh comes back.</p>';
const FIRST_LINE =
  '<p class="quiet">Open first line shows the one line where this feature begins. It is not a lesson.</p>';

describe('wrapRows', () => {
  it('puts the indexes in rows', () => {
    expect(wrapRows(5, 4)).toEqual([[0, 1, 2, 3], [4]]);
    expect(wrapRows(8, 4)).toEqual([[0, 1, 2, 3], [4, 5, 6, 7]]);
    expect(wrapRows(0, 4)).toEqual([]);
  });
});

describe('a lesson', () => {
  it('shows every step as a box and says which one is current', () => {
    const html = renderLesson(view({ steps: 5, current: 1 }), opts);
    expect(html).toContain('step 2 of 5');
    expect(html.match(/class="step[^"]*"/g)!.length).toBe(5);
    expect(html).toMatch(/class="step kind-screen current"[^>]*data-index="1"/);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
  });

  it('joins every pair of boxes with one arrow', () => {
    const arrows = (steps: number) => renderLesson(view({ steps }), opts).match(/class="(arrow|turn)"/g) ?? [];
    expect(arrows(1)).toEqual([]);
    expect(arrows(5)).toEqual([...Array(3).fill('class="arrow"'), 'class="turn"']);
    expect(arrows(9)).toHaveLength(8);
  });

  it('explains the current step only', () => {
    const html = renderLesson(view({ current: 1 }), opts);
    expect(html).toContain('Explanation 2');
    expect(html).toContain('Example 2');
    expect(html).not.toContain('Explanation 1');
    expect(html).not.toContain('Example 3');
  });

  it('ticks finished steps', () => {
    const html = renderLesson(view({ current: 1, done: [0, 1] }), opts);
    expect(stepClasses(html).slice(0, 3)).toEqual([
      'step kind-entry done',
      'step kind-screen current done',
      'step kind-logic',
    ]);
    expect(html.match(/class="tick"/g)).toHaveLength(2);
  });

  it('turns off Previous on the first step and Next on the last', () => {
    const at = (current: number) => {
      const html = renderLesson(view({ current }), opts);
      return ['prev', 'next'].map((action) => / disabled/.test(tag(html, `data-action="${action}"`)!));
    };
    expect(at(0)).toEqual([true, false]);
    expect(at(2)).toEqual([false, false]);
    expect(at(4)).toEqual([false, true]);
  });

  it('links each common change to its step', () => {
    const html = renderLesson(view(), opts);
    expect(html).toMatch(/<button[^>]*class="change"[^>]*data-index="2"[^>]*>.*Change the error message.*<\/button>/);
    expect(html).toContain('Edit the catch block.');
    expect(renderLesson(view({ changes: [] }), opts)).not.toContain('Common changes');
  });
});

describe('a long lesson', () => {
  it('shows a box for each of 30 steps and marks one of them', () => {
    const html = renderLesson(view({ steps: 30, current: 17 }), opts);
    expect(stepClasses(html)).toHaveLength(30);
    expect(stepClasses(html).filter((classes) => classes.split(' ').includes('current'))).toHaveLength(1);
    expect(stepClasses(html)[17]).toContain('current');
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
  });

  it('puts the diagram in a box of its own only above 9 steps', () => {
    const flow = (steps: number) => tag(renderLesson(view({ steps }), opts), 'aria-label="Steps"');
    expect(flow(9)).toContain('class="flow"');
    expect(flow(10)).toContain('class="flow long"');
  });
});

describe('Write this lesson again', () => {
  const LABEL = 'Write this lesson again';

  it.each<Options>([{}, { stale: true }, { writing: 'stopped' }, { writing: 'stopped', stoppedBy: 'exited' }])(
    'ends the lesson, after the common changes (%o)',
    (rest) => {
      const html = renderLesson(view(rest), opts);
      expect(buttons(html).at(-1)).toBe(LABEL);
      expect(tag(html, 'data-action="rewrite"')).toContain('class="button"');
      expect(html.indexOf('data-action="rewrite"')).toBeGreaterThan(html.indexOf('Common changes'));
    },
  );

  it('is there without common changes too', () => {
    expect(buttons(renderLesson(view({ changes: [] }), opts)).at(-1)).toBe(LABEL);
  });

  it('is not there while Claude writes the lesson', () => {
    expect(renderLesson(view({ writing: 'writing' }), opts)).not.toContain(LABEL);
  });

  it.each<Options>([{}, { claudeFound: false }, { lessonError: 'login.json: not valid JSON' }])(
    'is not there without a lesson (%o)',
    (rest) => {
      const html = renderLesson(view({ hasLesson: false, steps: 0, changes: [], ...rest }), opts);
      expect(html).not.toContain(LABEL);
    },
  );
});

describe('when code changed', () => {
  it('marks a missing step, disables Open code and offers Refresh', () => {
    const html = renderLesson(view({ current: 2, status: { 2: 'missing' }, stale: true }), opts);
    expect(html).toContain('code changed');
    expect(stepClasses(html)[2]).toBe('step kind-logic current missing');
    expect(html).toMatch(/data-action="open"[^>]*disabled/);
    expect(html).toMatch(/data-action="refresh"/);
  });

  it('keeps Open code on for the steps that are still there', () => {
    const html = renderLesson(view({ current: 0, status: { 2: 'missing' }, stale: true }), opts);
    expect(tag(html, 'data-action="open"')).not.toContain('disabled');
  });

  it('shows a moved step like any other', () => {
    const moved = renderLesson(view({ status: { 0: 'moved', 1: 'moved' } }), opts);
    expect(moved).toBe(renderLesson(view(), opts));
    expect(moved).not.toContain('code changed');
    expect(moved).not.toContain('data-action="refresh"');
  });

  it('gives the command to copy instead of Refresh when claude is not found', () => {
    const html = renderLesson(view({ status: { 2: 'missing' }, stale: true, claudeFound: false }), opts);
    expect(html).not.toContain('data-action="refresh"');
    expect(html).toContain('data-action="copy"');
    expect(html).toContain('claude &quot;/feature-trail login&quot;');
  });
});

describe('without a lesson', () => {
  const none = (rest: Options = {}) => renderLesson(view({ hasLesson: false, steps: 0, changes: [], ...rest }), opts);

  it('explains Create lesson and offers it first, and shows no diagram', () => {
    const html = none();
    expect(html).toContain('>No lesson yet</h2>');
    expect(html).toContain(`<p>${EXPLAINED}</p>`);
    expect(buttons(html)).toEqual(['Create lesson', 'Open first line']);
    expect(tag(html, 'data-action="create"')).toContain('primary');
    expect(tag(html, 'data-action="start"')).not.toContain('primary');
    expect(tag(html, 'data-action="start"')).not.toContain('disabled');
    expect(html).not.toContain('Start here');
    expect(html).not.toContain(STOPPED);
    expect(html).not.toContain('class="step');
    expect(html).not.toContain(CLOSED);
  });

  it('gives the command to copy instead of Create lesson when claude is not found', () => {
    const html = none({ claudeFound: false });
    expect(html).toContain('>No lesson yet</h2>');
    expect(html).not.toContain(EXPLAINED);
    expect(buttons(html)).toEqual(['Open first line', 'Copy']);
    expect(html).toContain('claude &quot;/feature-trail login&quot;');
  });

  it.each<Options>([
    {},
    { claudeFound: false },
    { writing: 'writing' },
    { writing: 'stopped' },
    { lessonError: 'login.json: not valid JSON' },
    { lessonError: 'login.json: not valid JSON', claudeFound: false },
    { lessonError: 'login.json: update Feature Trail', lessonNewer: true },
  ])('says under the button what Open first line does, unless that line is gone (%o)', (rest) => {
    const html = none(rest);
    expect(html.split(FIRST_LINE)).toHaveLength(2);
    expect(html.indexOf(FIRST_LINE)).toBeGreaterThan(html.indexOf('data-action="start"'));
    expect(none({ ...rest, startStatus: 'missing' })).not.toContain(FIRST_LINE);
  });

  it.each([undefined, 'writing', 'stopped'] as const)('disables Open first line when that line is gone (%s)', (writing) => {
    const html = none({ startStatus: 'missing', stale: true, writing });
    expect(tag(html, 'data-action="start"')).toContain('disabled');
    expect(html).toContain('The code changed: the line where this feature starts is no longer in the project.');
  });

  it.each([undefined, 'lessons/login.json: not valid JSON'])('says what to do while Claude writes it (error: %s)', (lessonError) => {
    const html = none({ writing: 'writing', lessonError });
    expect(html).toContain('>Claude is writing this lesson…</h2>');
    expect(html).toContain(
      '<p>Look at the terminal. If Claude asks permission to save the file or run the check, answer yes. This page changes to the lesson when it is ready.</p>',
    );
    expect(buttons(html)).toEqual(['Open first line']);
    expect(html).not.toContain('No lesson yet');
    expect(html).not.toContain('cannot be shown');
    expect(html).not.toContain('not valid JSON');
  });

  it.each([
    [undefined, STOPPED, STOPPED_BROKEN],
    ['lessons/login.json: not valid JSON', STOPPED_BROKEN, STOPPED],
  ])('names the button that comes back when the terminal is closed (error: %s)', (lessonError, sentence, other) => {
    const html = none({ writing: 'writing', lessonError });
    expect(html).toContain(sentence);
    expect(html).not.toContain(other);
    expect(html.indexOf(sentence)).toBeGreaterThan(html.indexOf('Look at the terminal.'));
    const label = sentence.match(/(\w[\w ]*) comes back/)![1];
    expect(buttons(none({ writing: 'stopped', lessonError }))).toContain(label);
  });

  it('says that the terminal was closed, above what it shows without a request', () => {
    const html = none({ writing: 'stopped' });
    expect(html).toContain(`<p>${CLOSED}</p>`);
    expect(html.indexOf(CLOSED)).toBeLessThan(html.indexOf('No lesson yet'));
    expect(html).toContain(EXPLAINED);
    expect(buttons(html)).toEqual(['Create lesson', 'Open first line']);
  });

  it.each([
    [undefined, 'Create lesson'],
    ['lessons/login.json: not valid JSON', 'Refresh'],
  ])('says that Claude stopped, when its command ended (error: %s)', (lessonError, label) => {
    const html = none({ writing: 'stopped', stoppedBy: 'exited', lessonError });
    expect(html).toContain(`<p>${EXITED}</p>`);
    expect(html).not.toContain(CLOSED);
    expect(html.indexOf(EXITED)).toBeLessThan(html.indexOf('class="controls"'));
    expect(buttons(html)).toEqual([label, 'Open first line']);
  });

  it('says that the terminal was closed when that was the reason', () => {
    const html = none({ writing: 'stopped', stoppedBy: 'closed' });
    expect(html).toContain(`<p>${CLOSED}</p>`);
    expect(html).not.toContain(EXITED);
  });
});

describe('a lesson that Claude writes again', () => {
  const NOTE =
    '<p>Claude is writing this lesson again. Look at the terminal. If Claude stopped, close the terminal.</p>';

  it.each([false, true])('says so, with the lesson and without Refresh (stale: %s)', (stale) => {
    const html = renderLesson(view({ writing: 'writing', stale }), opts);
    expect(html).toContain(NOTE);
    expect(html.indexOf(NOTE)).toBeLessThan(html.indexOf('class="flow"'));
    expect(html).toContain('step 1 of 5');
    expect(html).not.toContain(FIRST_LINE);
    expect(buttons(html)).not.toContain('Refresh');
    expect(html).not.toContain('Some of the code in this lesson has changed.');
  });

  it.each([false, true])('looks as it did when the terminal was closed (stale: %s)', (stale) => {
    const html = renderLesson(view({ writing: 'stopped', stale }), opts);
    expect(html).toBe(renderLesson(view({ stale }), opts));
    expect(html).not.toContain(NOTE);
    expect(renderLesson(view({ writing: 'stopped', stoppedBy: 'closed', stale }), opts)).toBe(html);
  });

  it.each([false, true])('says that Claude stopped, when its command ended (stale: %s)', (stale) => {
    const note = '<section class="note"><p>Claude stopped before the lesson was written again. The terminal shows why.</p></section>';
    const html = renderLesson(view({ writing: 'stopped', stoppedBy: 'exited', stale }), opts);
    expect(html.indexOf(note)).toBeGreaterThan(-1);
    expect(html.indexOf(note)).toBeLessThan(html.indexOf('class="flow"'));
    // Without the note it is the page there is without a request, banner and Refresh included.
    const without = renderLesson(view({ stale }), opts);
    expect(buttons(html)).toEqual(buttons(without));
    expect(html.includes('Some of the code in this lesson has changed.')).toBe(stale);
    expect(html).not.toContain(NOTE);
  });
});

describe('with a broken lesson file', () => {
  const lessonError = 'lessons/login.json: not valid JSON';

  it('shows the problem, offers Refresh and keeps Open first line', () => {
    const html = renderLesson(view({ hasLesson: false, steps: 0, lessonError }), opts);
    expect(html).toContain(`The lesson cannot be shown. ${lessonError}`);
    expect(html).not.toContain('No lesson yet');
    expect(tag(html, 'data-action="start"')).not.toContain('disabled');
    expect(buttons(html)).toEqual(['Refresh', 'Open first line']);
  });

  it('says first that the terminal was closed, when it was', () => {
    const html = renderLesson(view({ hasLesson: false, steps: 0, lessonError, writing: 'stopped' }), opts);
    expect(html).toContain(CLOSED);
    expect(html.indexOf(CLOSED)).toBeLessThan(html.indexOf('The lesson cannot be shown.'));
    expect(buttons(html)).toEqual(['Refresh', 'Open first line']);
  });

  it('gives the command to copy instead of Refresh when claude is not found', () => {
    const html = renderLesson(view({ hasLesson: false, steps: 0, lessonError, claudeFound: false }), opts);
    expect(html).toContain(lessonError);
    expect(html).not.toContain('No lesson yet');
    expect(buttons(html)).toEqual(['Open first line', 'Copy']);
  });

  it('escapes the problem', () => {
    const html = renderLesson(view({ hasLesson: false, steps: 0, lessonError: '<img src=x>' }), opts);
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x&gt;');
  });
});

describe('with a lesson in a newer format', () => {
  const lessonError = 'lessons/login.json: version: 2 is newer than this version of Feature Trail; update Feature Trail';

  it.each([true, false])('asks for an update and offers no way to write it again (claude found: %s)', (claudeFound) => {
    const html = renderLesson(view({ hasLesson: false, steps: 0, lessonError, lessonNewer: true, claudeFound }), opts);
    expect(html).toContain('update Feature Trail');
    expect(tag(html, 'data-action="start"')).not.toContain('disabled');
    expect(buttons(html)).toEqual(['Open first line']);
    expect(html).not.toContain('No lesson yet');
    expect(html).not.toContain('/feature-trail login');
  });
});

describe('safety', () => {
  it('escapes tags in step text', () => {
    const html = renderLesson(view({ title: '<script>alert(1)</script>', explain: '<img src=x onerror=1>' }), opts);
    expect(html).not.toContain('<script>alert(1)');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;');
  });

  it('escapes every text field, in and out of a lesson', () => {
    const evil = `<b a="1" b='2'>&`;
    const all = view({ name: evil, summary: evil, example: evil, title: evil, explain: evil, command: evil });
    all.steps[0].example = evil;
    all.changes = [{ want: evil, stepIndex: 0, note: evil }];
    for (const states of [{ stale: true }, { hasLesson: false }]) {
      const html = renderLesson({ ...all, claudeFound: false, ...states }, opts);
      expect(html).not.toContain('<b ');
      expect(html).not.toContain('a="1"');
      expect(html).not.toContain("b='2'");
      expect(html).toContain('&lt;b a=&quot;1&quot; b=&#39;2&#39;&gt;&amp;');
    }
  });

  it('allows only its own stylesheet and script', () => {
    const html = renderLesson(view(), opts);
    expect(html).toMatch(/Content-Security-Policy[^>]*default-src 'none'/);
    expect(html).toContain('style-src vsc://media;');
    expect(html).toContain("script-src 'nonce-abc123'");
    expect(html.match(/<script[^>]*>/g)).toEqual(['<script nonce="abc123" src="vsc://media/lesson.js">']);
    expect(html).toContain('<link rel="stylesheet" href="vsc://media/lesson.css">');
    expect(html).not.toMatch(/<[^>]* (style|on\w+)=/);
    expect(html).not.toContain('<style');
  });
});

describe('lesson.css', () => {
  const css = readFileSync(join(__dirname, '../media/lesson.css'), 'utf8');

  it('takes every colour from the theme', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|\b(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(/i);
    expect(css).not.toMatch(/url\(|@import|@font-face/);
  });

  it('keeps the spinner still for a reader who asked for less motion', () => {
    expect(css).toMatch(/\.writing::before {[^}]*var\(--vscode-progressBar-background\)[^}]*animation:/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) {\s*\.writing::before {\s*animation: none;/);
  });

  it('gives each kind its own chart colour', () => {
    const colours = KINDS.map((kind) => css.match(new RegExp(`\\.kind-${kind}\\b[^}]*var\\((--vscode-charts-\\w+)\\)`))?.[1]);
    expect(colours).not.toContain(undefined);
    expect(new Set(colours).size).toBe(KINDS.length);
  });
});
