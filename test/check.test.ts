import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCheck } from '../skill/feature-trail/check.mjs';

const sample = join(__dirname, '../sample');
const script = join(__dirname, '../skill/feature-trail/check.mjs');
let copy: string;

beforeEach(() => {
  copy = mkdtempSync(join(tmpdir(), 'feature-trail-'));
  cpSync(sample, copy, { recursive: true });
});

afterEach(() => rmSync(copy, { recursive: true, force: true }));

const lessonPath = () => join(copy, '.featuretrail/lessons/add-note.json');

function editLesson(change: (lesson: any) => void) {
  const lesson = JSON.parse(readFileSync(lessonPath(), 'utf8'));
  change(lesson);
  writeFileSync(lessonPath(), JSON.stringify(lesson));
}

describe('runCheck', () => {
  it('passes the sample project', () => {
    expect(runCheck(copy)).toEqual({ problems: [], warnings: [], summary: 'OK: 3 features, 1 lesson' });
  });

  it('reports a snippet that moved to another line', () => {
    const app = join(copy, 'public/app.js');
    writeFileSync(app, '\n' + readFileSync(app, 'utf8'));
    expect(runCheck(copy).problems[0]).toMatch(
      /lessons\/add-note\.json: step s1: snippet is not on line \d+ of public\/app\.js/,
    );
  });

  it('reports a source file that is gone', () => {
    rmSync(join(copy, 'store.js'));
    expect(runCheck(copy).problems.join()).toMatch(/store\.js does not exist/);
  });

  it('reports a file that is not JSON', () => {
    writeFileSync(join(copy, '.featuretrail/index.json'), '{');
    expect(runCheck(copy).problems[0]).toMatch(/index\.json: not valid JSON/);
  });

  it('skips a byte order mark at the start of a file', () => {
    for (const path of [join(copy, '.featuretrail/index.json'), lessonPath()]) {
      writeFileSync(path, '\u{FEFF}' + readFileSync(path, 'utf8'));
    }
    expect(runCheck(copy).summary).toBe('OK: 3 features, 1 lesson');
  });

  it('reports what the validator finds, naming the file', () => {
    editLesson((lesson) => (lesson.steps[0].kind = 'button'));
    expect(runCheck(copy).problems[0]).toMatch(/lessons\/add-note\.json: steps\[0\]\.kind: must be one of/);
  });

  it('warns about a short lesson', () => {
    editLesson((lesson) => {
      lesson.steps = lesson.steps.slice(0, 3);
      lesson.changes = [];
    });
    expect(runCheck(copy).warnings[0]).toMatch(/3 steps; aim for 4 to 9/);
  });

  function editFeatures(count: number, group: (i: number) => string) {
    const path = join(copy, '.featuretrail/index.json');
    const index = JSON.parse(readFileSync(path, 'utf8'));
    const { lesson, ...plain } = index.features[0];
    index.features = Array.from({ length: count }, (_, i) => ({ ...plain, id: 'f' + i, group: group(i) }));
    writeFileSync(path, JSON.stringify(index));
  }

  it('warns about more than 80 features', () => {
    editFeatures(81, () => 'Features');
    const { problems, warnings } = runCheck(copy);
    expect(problems).toEqual([]);
    expect(warnings).toEqual(['.featuretrail/index.json: 81 features; the limit is 80']);
  });

  it('warns about more than 12 areas', () => {
    editFeatures(13, (i) => 'Area ' + i);
    const { problems, warnings } = runCheck(copy);
    expect(problems).toEqual([]);
    expect(warnings).toEqual(['.featuretrail/index.json: 13 areas; aim for at most 12']);
  });

  it('does not warn at 80 features in 12 areas and Behind the scenes', () => {
    editFeatures(80, (i) => (i < 12 ? 'Area ' + i : 'Behind the scenes'));
    expect(runCheck(copy).warnings).toEqual([]);
  });

  it('reports a project without lesson files', () => {
    rmSync(join(copy, '.featuretrail'), { recursive: true });
    expect(runCheck(copy).problems[0]).toMatch(/\.featuretrail\/index\.json does not exist/);
  });

  it('reports a lesson file that is gone', () => {
    rmSync(lessonPath());
    expect(runCheck(copy).problems.join()).toMatch(/lessons\/add-note\.json does not exist/);
  });

  it('reports a lesson whose id differs from its feature', () => {
    editLesson((lesson) => (lesson.id = 'x'));
    expect(runCheck(copy).problems.join()).toMatch(/id "x" does not match feature "add-note"/);
  });
});

describe('files that cannot be read', () => {
  const store = () => join(copy, 'store.js');

  it('reports a file name that no system accepts', () => {
    editLesson((lesson) => (lesson.steps[3].file = 'store\0.js'));
    expect(runCheck(copy).problems).toEqual([
      '.featuretrail/lessons/add-note.json: step s4: store\0.js cannot be read',
    ]);
  });

  it('reports a folder in place of a source file', () => {
    rmSync(store());
    mkdirSync(store());
    expect(runCheck(copy).problems).toContain(
      '.featuretrail/lessons/add-note.json: step s4: store.js cannot be read',
    );
  });

  it('reports a source file over 5 MB, which the extension does not read', () => {
    writeFileSync(store(), readFileSync(store(), 'utf8') + ' '.repeat(6 * 1024 * 1024));
    expect(runCheck(copy).problems).toContain(
      '.featuretrail/lessons/add-note.json: step s4: store.js is larger than 5 MB',
    );
  });

  it.skipIf(process.getuid?.() === 0)('reports a source file without read permission', () => {
    chmodSync(store(), 0);
    expect(runCheck(copy).problems.join()).toMatch(/step s4: store\.js cannot be read/);
  });

  it('reports a folder in place of the list', () => {
    rmSync(join(copy, '.featuretrail/index.json'));
    mkdirSync(join(copy, '.featuretrail/index.json'));
    expect(runCheck(copy).problems).toEqual(['.featuretrail/index.json cannot be read']);
  });
});

describe('command line', () => {
  it('prints the summary for a good project', () => {
    expect(execFileSync('node', [script, copy], { encoding: 'utf8' })).toBe('OK: 3 features, 1 lesson\n');
  });

  it('checks the current folder when no root is given', () => {
    expect(execFileSync('node', [script], { cwd: copy, encoding: 'utf8' })).toBe('OK: 3 features, 1 lesson\n');
  });

  it('prints problems and exits 1', () => {
    rmSync(join(copy, 'store.js'));
    const result = spawnSync('node', [script, copy], { encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/\.featuretrail\/index\.json: .*store\.js does not exist/);
    expect(result.stdout).not.toMatch(/OK:/);
  });

  it('prints a problem line instead of failing on a file it cannot read', () => {
    editLesson((lesson) => (lesson.steps[3].file = 'store\0.js'));
    const result = spawnSync('node', [script, copy], { encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('.featuretrail/lessons/add-note.json: step s4: store\0.js cannot be read\n');
    expect(result.stderr).toBe('');
  });
});
