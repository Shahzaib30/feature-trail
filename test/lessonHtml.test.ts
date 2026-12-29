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
const stepClasses = (html: string) => [...html.matchAll(/class="(step[^"]*)"/g)].map((match) => match[1]);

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
  it('offers Start here and Create lesson, and no diagram', () => {
    const html = renderLesson(view({ hasLesson: false, steps: 0, changes: [] }), opts);
    expect(html).toMatch(/data-action="start"/);
    expect(html).toMatch(/data-action="create"/);
    expect(html).not.toContain('class="step');
    expect(html).not.toContain('data-action="open"');
    expect(tag(html, 'data-action="start"')).not.toContain('disabled');
  });

  it('gives the command to copy instead of Create lesson when claude is not found', () => {
    const html = renderLesson(view({ hasLesson: false, claudeFound: false }), opts);
    expect(html).toMatch(/data-action="copy"/);
    expect(html).not.toContain('data-action="create"');
    expect(html).toContain('claude &quot;/feature-trail login&quot;');
  });

  it('disables Start here when that line is gone', () => {
    const html = renderLesson(view({ hasLesson: false, startStatus: 'missing', stale: true }), opts);
    expect(tag(html, 'data-action="start"')).toContain('disabled');
    expect(html).toContain('code changed');
  });
});

describe('with a broken lesson file', () => {
  const lessonError = 'lessons/login.json: not valid JSON';

  it('shows the problem, keeps Start here and offers Refresh', () => {
    const html = renderLesson(view({ hasLesson: false, steps: 0, lessonError }), opts);
    expect(html).toContain(lessonError);
    expect(html).not.toContain('no lesson for');
    expect(tag(html, 'data-action="start"')).not.toContain('disabled');
    expect(html).toContain('data-action="refresh"');
    expect(html).not.toContain('data-action="create"');
  });

  it('gives the command to copy instead of Refresh when claude is not found', () => {
    const html = renderLesson(view({ hasLesson: false, steps: 0, lessonError, claudeFound: false }), opts);
    expect(html).toContain(lessonError);
    expect(html).not.toContain('no lesson for');
    expect(html).toContain('data-action="copy"');
    expect(html).not.toContain('data-action="refresh"');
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
    for (const action of ['refresh', 'create', 'copy']) expect(html).not.toContain(`data-action="${action}"`);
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

  it('gives each kind its own chart colour', () => {
    const colours = KINDS.map((kind) => css.match(new RegExp(`\\.kind-${kind}\\b[^}]*var\\((--vscode-charts-\\w+)\\)`))?.[1]);
    expect(colours).not.toContain(undefined);
    expect(new Set(colours).size).toBe(KINDS.length);
  });
});
