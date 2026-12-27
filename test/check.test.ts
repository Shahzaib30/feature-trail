import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
});
