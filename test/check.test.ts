import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  lstatSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { finishList, runCheck, startList } from '../skill/feature-trail/check.mjs';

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

  function setSteps(count: number) {
    editLesson((lesson) => {
      lesson.steps = Array.from({ length: count }, (_, i) => ({ ...lesson.steps[0], id: 's' + (i + 1) }));
      lesson.changes = [];
    });
  }

  it('warns about a lesson of fewer than 4 steps', () => {
    setSteps(3);
    expect(runCheck(copy).warnings).toEqual([
      '.featuretrail/lessons/add-note.json: 3 steps; a trigger, a save or a result is probably missing',
    ]);
  });

  it.each([4, 10, 30])('does not warn about a lesson of %i steps', (count) => {
    setSteps(count);
    expect(runCheck(copy)).toMatchObject({ problems: [], warnings: [] });
  });

  function editFeatures(count: number, group: (i: number) => string) {
    const path = join(copy, '.featuretrail/index.json');
    const index = JSON.parse(readFileSync(path, 'utf8'));
    const { lesson, ...plain } = index.features[0];
    index.features = Array.from({ length: count }, (_, i) => ({ ...plain, id: 'f' + i, group: group(i) }));
    writeFileSync(path, JSON.stringify(index));
  }

  it('does not warn about 81 features in 13 areas', () => {
    editFeatures(81, (i) => 'Area ' + (i % 13));
    expect(runCheck(copy)).toMatchObject({ problems: [], warnings: [] });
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

const folder = () => join(copy, '.featuretrail');
const indexFile = () => join(copy, '.featuretrail/index.json');
const workFile = () => join(copy, '.featuretrail/index.next.json');
const readIndex = () => JSON.parse(readFileSync(indexFile(), 'utf8'));

/** Writes the work file: the sample list after `change`. */
function writeWork(change: (index: any) => void = () => {}) {
  const index = readIndex();
  change(index);
  writeFileSync(workFile(), JSON.stringify(index));
}

/** Marks the first two features of the old list as asked and drops the second from the new one. */
function dropAskedFeature() {
  const old = readIndex();
  old.features[0].asked = true;
  old.features[1].asked = true;
  writeFileSync(indexFile(), JSON.stringify(old));
  writeWork((index) => index.features.splice(1, 1));
  return old.features[1].id as string;
}

describe('finishList', () => {
  it.each([
    ['is not JSON', '{', ['.featuretrail/index.next.json: not valid JSON']],
    [
      'breaks a rule',
      '{"version":1,"features":{}}',
      ['.featuretrail/index.next.json: features: must be a list'],
    ],
  ])('changes nothing when the work file %s', (_, text, problems) => {
    const before = readFileSync(indexFile());
    writeFileSync(workFile(), text);
    expect(finishList(copy)).toEqual({ problems, warnings: [] });
    expect(readFileSync(indexFile())).toEqual(before);
    expect(readFileSync(workFile(), 'utf8')).toBe(text);
  });

  it('puts the work file in place and leaves nothing beside it', () => {
    writeWork((index) => index.features.reverse());
    const ids = readIndex().features.map((feature: any) => feature.id).reverse();
    expect(finishList(copy)).toEqual({ problems: [], warnings: [] });
    expect(readIndex().features.map((feature: any) => feature.id)).toEqual(ids);
    expect(readdirSync(folder()).sort()).toEqual(['index.json', 'lessons']);
  });

  it('writes indented JSON with a final newline', () => {
    writeWork();
    const data = JSON.parse(readFileSync(workFile(), 'utf8'));
    finishList(copy);
    expect(readFileSync(indexFile(), 'utf8')).toBe(JSON.stringify(data, null, 2) + '\n');
  });

  it('takes the lesson values from the files on disk', () => {
    let other = '';
    writeWork((index) => {
      for (const feature of index.features) delete feature.lesson;
      const feature = index.features.find((item: any) => item.id !== 'add-note');
      other = feature.id;
      feature.lesson = `lessons/${other}.json`;
    });
    finishList(copy);
    const features = readIndex().features;
    expect(features.find((item: any) => item.id === 'add-note').lesson).toBe('lessons/add-note.json');
    expect('lesson' in features.find((item: any) => item.id === other)).toBe(false);
  });

  it('keeps fields the validator does not know', () => {
    writeWork((index) => (index.features[0].note = 'x'));
    finishList(copy);
    expect(readIndex().features[0].note).toBe('x');
  });

  it('warns about an asked feature that is not in the new list', () => {
    const dropped = dropAskedFeature();
    expect(finishList(copy)).toEqual({
      problems: [],
      warnings: [`asked feature ${dropped} is not in the new list`],
    });
    expect(existsSync(workFile())).toBe(false);
  });

  it('warns about every feature of the old list that is not in the new list, in the old order', () => {
    const index = readIndex();
    const { lesson, ...plain } = index.features[0];
    index.features = [{ ...plain, id: 'a' }, { ...plain, id: 'b', asked: true }, { ...plain, id: 'c' }];
    writeFileSync(indexFile(), JSON.stringify(index));
    writeWork((list) => list.features.splice(1));
    expect(finishList(copy)).toEqual({
      problems: [],
      warnings: ['asked feature b is not in the new list', 'feature c of the old list is not in the new list'],
    });
  });

  it.each([
    ['missing', () => rmSync(indexFile())],
    ['invalid', () => writeFileSync(indexFile(), '{')],
  ])('says nothing about an old list that is %s', (_, spoil) => {
    writeWork();
    spoil();
    expect(finishList(copy)).toEqual({ problems: [], warnings: [] });
    expect(readIndex().features).toHaveLength(3);
  });

  it('only sets the time of the list when there is no work file', () => {
    const before = readFileSync(indexFile());
    utimesSync(indexFile(), new Date(0), new Date(0));
    const now = new Date('2030-01-02T03:04:05Z');
    expect(finishList(copy, now)).toEqual({ problems: [], warnings: [] });
    expect(readFileSync(indexFile())).toEqual(before);
    expect(statSync(indexFile()).mtime).toEqual(now);
  });

  it('creates nothing when there is no list and no work file', () => {
    rmSync(folder(), { recursive: true });
    expect(finishList(copy)).toEqual({ problems: [], warnings: [] });
    expect(existsSync(folder())).toBe(false);
  });

  const temporaryFile = () => join(copy, '.featuretrail/index.json.tmp');

  it.skipIf(process.platform === 'win32')('does not write through a link at the temporary path', () => {
    const outside = join(copy, 'store.js');
    const before = readFileSync(outside);
    writeWork((index) => index.features.reverse());
    symlinkSync(outside, temporaryFile());
    finishList(copy);
    expect(readFileSync(outside)).toEqual(before);
    expect(lstatSync(indexFile()).isFile()).toBe(true);
    expect(readIndex().features[2].id).toBe('add-note');
  });

  it('finishes when a folder is at the temporary path', () => {
    writeWork();
    mkdirSync(join(temporaryFile(), 'inside'), { recursive: true });
    expect(finishList(copy)).toEqual({ problems: [], warnings: [] });
    expect(readdirSync(folder()).sort()).toEqual(['index.json', 'lessons']);
  });

  it('does not put in place a list that would be larger than 5 MB', () => {
    const before = readFileSync(indexFile());
    const index = readIndex();
    const { lesson, ...plain } = index.features[0];
    // Compact, this is under the limit; indented, it is over it.
    const size = JSON.stringify({ ...plain, id: 'f00000' }).length + 1;
    index.features = Array.from({ length: Math.floor((5 * 1024 * 1024 - 100) / size) }, (_, i) => ({
      ...plain,
      id: 'f' + String(i).padStart(5, '0'),
    }));
    const text = JSON.stringify(index);
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(5 * 1024 * 1024);
    writeFileSync(workFile(), text);
    expect(finishList(copy)).toEqual({
      problems: ['.featuretrail/index.json: would be larger than 5 MB'],
      warnings: [],
    });
    expect(readFileSync(indexFile())).toEqual(before);
    expect(readFileSync(workFile(), 'utf8')).toBe(text);
    expect(existsSync(temporaryFile())).toBe(false);
  });

  it('reports a list it cannot replace and leaves no temporary file', () => {
    writeWork();
    rmSync(indexFile());
    mkdirSync(indexFile());
    expect(finishList(copy).problems).toEqual(['.featuretrail/index.json cannot be written']);
    expect(readdirSync(folder()).sort()).toEqual(['index.json', 'index.next.json', 'lessons']);
  });
});

describe('startList', () => {
  const nothing = { problems: [], note: '' };
  const started = {
    problems: [],
    note: 'Started: .featuretrail/index.next.json is a copy of the list. Edit it, then run --finish.',
  };
  const unfinished = {
    problems: [],
    note: 'Unfinished: .featuretrail/index.next.json is already there. Complete it, then run --finish.',
  };
  const cannot = { problems: ['.featuretrail/index.next.json cannot be written'], note: '' };

  it('copies the list to the work file byte for byte and leaves the list alone', () => {
    // A mark at the start and Windows line ends, which reading and writing as data would lose.
    const bytes = Buffer.from('\ufeff' + JSON.stringify(readIndex(), null, 4).replaceAll('\n', '\r\n'));
    writeFileSync(indexFile(), bytes);
    utimesSync(indexFile(), new Date(0), new Date(0));
    expect(startList(copy)).toEqual(started);
    expect(readFileSync(workFile())).toEqual(bytes);
    expect(readFileSync(indexFile())).toEqual(bytes);
    expect(statSync(indexFile()).mtime).toEqual(new Date(0));
  });

  it('leaves a work file that is already there as it is', () => {
    writeFileSync(workFile(), '{');
    expect(startList(copy)).toEqual(unfinished);
    expect(readFileSync(workFile(), 'utf8')).toBe('{');
  });

  it('copies nothing when there is no list', () => {
    rmSync(folder(), { recursive: true });
    expect(startList(copy)).toEqual(nothing);
    expect(existsSync(folder())).toBe(false);
  });

  it.each(['{', '{"version":1,"features":{}}'])('copies nothing when the list is invalid (%s)', (text) => {
    writeFileSync(indexFile(), text);
    expect(startList(copy)).toEqual(nothing);
    expect(existsSync(workFile())).toBe(false);
    expect(readFileSync(indexFile(), 'utf8')).toBe(text);
  });

  it('reports a folder at the path of the work file', () => {
    mkdirSync(workFile());
    expect(startList(copy)).toEqual(cannot);
    expect(readdirSync(workFile())).toEqual([]);
  });

  it.skipIf(process.platform === 'win32').each(['store.js', 'not-there'])(
    'does not write through a link to %s',
    (name) => {
      const outside = join(copy, name);
      const before = existsSync(outside) ? readFileSync(outside) : undefined;
      symlinkSync(outside, workFile());
      expect(startList(copy)).toEqual(cannot);
      expect(lstatSync(workFile()).isSymbolicLink()).toBe(true);
      expect(existsSync(outside) ? readFileSync(outside) : undefined).toEqual(before);
    },
  );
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

  const run = (...args: string[]) => spawnSync('node', [script, ...args], { encoding: 'utf8' });

  it('puts the list in place and checks it with --finish', () => {
    writeWork((index) => index.features.splice(1, 1));
    const result = run(copy, '--finish');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('OK: 2 features, 1 lesson\n');
    expect(existsSync(workFile())).toBe(false);
  });

  it('takes --finish before the root', () => {
    writeWork((index) => index.features.splice(1, 1));
    expect(run('--finish', copy).stdout).toBe('OK: 2 features, 1 lesson\n');
  });

  it('finishes the current folder when only --finish is given', () => {
    writeWork((index) => index.features.splice(1, 1));
    const result = spawnSync('node', [script, '--finish'], { cwd: copy, encoding: 'utf8' });
    expect(result.stdout).toBe('OK: 2 features, 1 lesson\n');
  });

  it('exits 1 without OK when the work file is invalid', () => {
    writeFileSync(workFile(), '{');
    const result = run(copy, '--finish');
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('.featuretrail/index.next.json: not valid JSON\n');
  });

  it('prints finishing warnings to stderr', () => {
    const dropped = dropAskedFeature();
    const result = run(copy, '--finish');
    expect(result.status).toBe(0);
    expect(result.stderr).toBe(`warning: asked feature ${dropped} is not in the new list\n`);
  });

  it('ignores a work file without --finish', () => {
    writeFileSync(workFile(), '{');
    const result = run(copy);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('OK: 3 features, 1 lesson\n');
    expect(existsSync(workFile())).toBe(true);
  });

  it('starts the work file, names what is out of date and prints the summary', () => {
    const result = run('--start', copy);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(
      'Started: .featuretrail/index.next.json is a copy of the list. Edit it, then run --finish.\nOK: 3 features, 1 lesson\n',
    );
    expect(readFileSync(workFile())).toEqual(readFileSync(indexFile()));
  });

  it('checks the list with --start although there is a work file already', () => {
    writeFileSync(workFile(), '{');
    rmSync(join(copy, 'store.js'));
    const result = run(copy, '--start');
    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/^Unfinished: .*\n\.featuretrail\//);
    expect(result.stdout).toMatch(/\.featuretrail\/index\.json: .*store\.js does not exist/);
    expect(readFileSync(workFile(), 'utf8')).toBe('{');
  });

  it('prints only what the check says with --start when there is no list', () => {
    rmSync(folder(), { recursive: true });
    const result = run(copy, '--start');
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('.featuretrail/index.json does not exist\n');
  });

  it('changes nothing with both --start and --finish', () => {
    writeWork((index) => index.features.splice(1, 1));
    const list = readFileSync(indexFile());
    const work = readFileSync(workFile());
    utimesSync(indexFile(), new Date(0), new Date(0));
    const result = run(copy, '--start', '--finish');
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('use --start or --finish, not both\n');
    expect(readFileSync(indexFile())).toEqual(list);
    expect(readFileSync(workFile())).toEqual(work);
    expect(statSync(indexFile()).mtime).toEqual(new Date(0));
  });
});
