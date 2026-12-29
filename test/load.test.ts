import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadTrail } from '../src/core/load';

const sample = join(__dirname, '../sample');
let copy: string;

beforeEach(() => {
  copy = mkdtempSync(join(tmpdir(), 'feature-trail-'));
  cpSync(sample, copy, { recursive: true });
});

afterEach(() => rmSync(copy, { recursive: true, force: true }));

const INDEX = '.featuretrail/index.json';
const LESSON = '.featuretrail/lessons/add-note.json';

const read = (path: string) => readFileSync(join(copy, path), 'utf8');
const put = (path: string, text: string) => writeFileSync(join(copy, path), text);

function editJson(path: string, change: (data: any) => void) {
  const data = JSON.parse(read(path));
  change(data);
  put(path, JSON.stringify(data));
}

describe('loadTrail', () => {
  it('loads the sample project', async () => {
    const m = await loadTrail(copy);
    expect(m.state).toBe('ok');
    expect(m.error).toBeUndefined();
    expect(m.features.map((f) => f.feature.id)).toEqual(['add-note', 'list-notes', 'notes-file']);
    expect(m.features[0].start).toEqual({ status: 'exact', currentLine: 18 });
    expect(m.features[0].lesson!.lesson.id).toBe('add-note');
    expect(m.features[0].lesson!.steps).toHaveLength(5);
    expect(m.features[0].lesson!.steps.every((s) => s.status === 'exact' && s.currentLine === s.line)).toBe(true);
    expect(m.features[1].lesson).toBeUndefined();
    expect(m.features[1].lessonError).toBeUndefined();
    expect(m.features.some((f) => f.stale)).toBe(false);
  });

  it('follows a snippet that moved', async () => {
    put('public/app.js', '\n' + read('public/app.js'));
    const [addNote] = (await loadTrail(copy)).features;
    const s1 = addNote.lesson!.steps[0];
    expect(s1.status).toBe('moved');
    expect(s1.currentLine).toBe(s1.line + 1);
    expect(addNote.start).toEqual({ status: 'moved', currentLine: 19 });
    expect(addNote.stale).toBe(false);
  });

  it('marks steps and starts whose file is gone as missing', async () => {
    rmSync(join(copy, 'store.js'));
    const [addNote, listNotes, notesFile] = (await loadTrail(copy)).features;
    const s4 = addNote.lesson!.steps[3];
    expect(s4.status).toBe('missing');
    expect(s4.currentLine).toBeUndefined();
    expect(addNote.stale).toBe(true);
    expect(listNotes.stale).toBe(false);
    expect(notesFile.start).toEqual({ status: 'missing' });
    expect(notesFile.stale).toBe(true);
  });

  it('does not call a lesson stale because only its start line is gone', async () => {
    editJson(INDEX, (index) => (index.features[0].start.snippet = 'no such code'));
    const [addNote] = (await loadTrail(copy)).features;
    expect(addNote.start.status).toBe('missing');
    expect(addNote.stale).toBe(false);
  });

  it('reports a broken index and recovers once it is fixed', async () => {
    const good = read(INDEX);
    put(INDEX, '{');
    expect(await loadTrail(copy)).toEqual({
      state: 'invalid',
      error: '.featuretrail/index.json: not valid JSON',
      features: [],
    });
    put(INDEX, good);
    expect((await loadTrail(copy)).state).toBe('ok');
  });

  it('reports the first thing wrong with an index', async () => {
    editJson(INDEX, (index) => (index.features[0].name = ''));
    expect((await loadTrail(copy)).error).toBe(
      '.featuretrail/index.json: features[0].name: must be a non-empty string',
    );
  });

  it('keeps the other features when one lesson is broken', async () => {
    put(LESSON, '{');
    const m = await loadTrail(copy);
    expect(m.state).toBe('ok');
    expect(m.features[0].lesson).toBeUndefined();
    expect(m.features[0].lessonError).toBe('.featuretrail/lessons/add-note.json: not valid JSON');
    expect(m.features).toHaveLength(3);
    expect(m.features[1].start.status).toBe('exact');
  });

  it('reports the first thing wrong with a lesson', async () => {
    editJson(LESSON, (lesson) => (lesson.steps[0].kind = 'button'));
    expect((await loadTrail(copy)).features[0].lessonError).toMatch(
      /^\.featuretrail\/lessons\/add-note\.json: steps\[0\]\.kind: must be one of/,
    );
  });

  it('reports a lesson whose id differs from its feature', async () => {
    editJson(LESSON, (lesson) => (lesson.id = 'x'));
    const [addNote] = (await loadTrail(copy)).features;
    expect(addNote.lesson).toBeUndefined();
    expect(addNote.lessonError).toBe(
      '.featuretrail/lessons/add-note.json: id "x" does not match feature "add-note"',
    );
  });

  it('names a lesson file that does not exist', async () => {
    rmSync(join(copy, LESSON));
    const [addNote] = (await loadTrail(copy)).features;
    expect(addNote.lessonError).toBe('.featuretrail/lessons/add-note.json: does not exist');
    expect(addNote.stale).toBe(false);
  });

  it('asks for an update when a lesson is newer', async () => {
    editJson(LESSON, (lesson) => (lesson.version = 2));
    const m = await loadTrail(copy);
    expect(m.state).toBe('ok');
    expect(m.features[0].lessonError).toMatch(/add-note\.json: .*update Feature Trail/);
    expect(m.features[0].lessonNewer).toBe(true);
  });

  it('does not call a lesson newer when something else is wrong with it', async () => {
    put(LESSON, '{');
    expect((await loadTrail(copy)).features[0].lessonNewer).toBeFalsy();
  });

  it('skips a byte order mark at the start of a file', async () => {
    put(INDEX, '\u{FEFF}' + read(INDEX));
    put(LESSON, '\u{FEFF}' + read(LESSON));
    const m = await loadTrail(copy);
    expect(m.state).toBe('ok');
    expect(m.features[0].lessonError).toBeUndefined();
    expect(m.features[0].lesson!.steps).toHaveLength(5);
  });

  it('reports a newer index', async () => {
    editJson(INDEX, (index) => (index.version = 2));
    const m = await loadTrail(copy);
    expect(m.state).toBe('newer');
    expect(m.error).toMatch(/index\.json: .*update Feature Trail/);
    expect(m.features).toEqual([]);
  });

  it('has nothing to show without .featuretrail', async () => {
    rmSync(join(copy, '.featuretrail'), { recursive: true });
    expect(await loadTrail(copy)).toEqual({ state: 'none', features: [] });
  });

  it('does not read a source file over 5 MB', async () => {
    put('store.js', read('store.js') + ' '.repeat(6 * 1024 * 1024));
    const m = await loadTrail(copy);
    expect(m.features[0].lesson!.steps[3].status).toBe('missing');
    expect(m.features[2].start.status).toBe('missing');
  });

  it('does not read a lesson file over 5 MB', async () => {
    put(LESSON, read(LESSON) + ' '.repeat(6 * 1024 * 1024));
    expect((await loadTrail(copy)).features[0].lessonError).toBe(
      '.featuretrail/lessons/add-note.json: larger than 5 MB',
    );
  });

  it('reports an index that cannot be read', async () => {
    rmSync(join(copy, INDEX));
    mkdirSync(join(copy, INDEX));
    expect(await loadTrail(copy)).toEqual({
      state: 'invalid',
      error: '.featuretrail/index.json: cannot be read',
      features: [],
    });
  });

  it.skipIf(process.getuid?.() === 0)('marks a source file without read permission as missing', async () => {
    chmodSync(join(copy, 'store.js'), 0);
    expect((await loadTrail(copy)).features[2].start.status).toBe('missing');
  });
});
