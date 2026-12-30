import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KINDS, validateLesson } from '../skill/feature-trail/lib.mjs';

const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');

describe('the Claude skill', () => {
  it('has an example lesson that is valid', () => {
    expect(validateLesson(JSON.parse(read('skill/feature-trail/example-lesson.json'))).ok).toBe(true);
  });

  it('uses the sample lesson as its example', () => {
    expect(read('skill/feature-trail/example-lesson.json')).toBe(read('sample/.featuretrail/lessons/add-note.json'));
  });

  it('starts with the frontmatter Claude Code needs', () => {
    expect(read('skill/feature-trail/SKILL.md')).toMatch(/^---\nname: feature-trail\ndescription: /);
  });

  it('describes every step kind', () => {
    const format = read('skill/feature-trail/format.md');
    for (const kind of KINDS) expect(format).toContain('`' + kind + '`');
  });

  it('asks for the whole list, without a limit on features or areas', () => {
    const skill = read('skill/feature-trail/SKILL.md');
    expect(skill).toMatch(/\bareas\b/);
    for (const old of ['up to 80', 'at most 12 areas', 'If 80 is not enough']) expect(skill).not.toContain(old);
    const format = read('skill/feature-trail/format.md');
    for (const old of ['more than 80', 'more than 12 areas']) expect(format).not.toContain(old);
  });

  it('builds the list in the work file and puts it in place with --finish', () => {
    for (const file of ['SKILL.md', 'format.md']) {
      const text = read(`skill/feature-trail/${file}`);
      expect(text).toContain('index.next.json');
      expect(text).toContain('--finish');
    }
  });

  it('starts an update from a copy of the list with --start', () => {
    for (const file of ['SKILL.md', 'format.md']) {
      expect(read(`skill/feature-trail/${file}`)).toContain('--start');
    }
  });

  it('adds what the user asks for and marks it', () => {
    const skill = read('skill/feature-trail/SKILL.md');
    expect(skill).toContain('/feature-trail add');
    expect(skill).toContain('"asked": true');
    expect(read('skill/feature-trail/format.md')).toContain('asked');
  });

  it('asks for a step for every important moment, at most 30', () => {
    for (const file of ['SKILL.md', 'format.md']) {
      const text = read(`skill/feature-trail/${file}`);
      expect(text).toContain('at most 30');
      expect(text).not.toContain('4 to 9');
    }
  });

  it('ends a lesson by saying what was left out', () => {
    const skill = read('skill/feature-trail/SKILL.md');
    expect(skill).toContain('Nothing important on this path was left out.');
    expect(skill).toContain('Left out:');
  });

  it('finds the features again when it updates a list', () => {
    const skill = read('skill/feature-trail/SKILL.md');
    expect(skill).toContain('as if there were no list');
    expect(skill).not.toContain('may move');
  });

  it('calls a feature\'s starting point the first line', () => {
    for (const file of ['SKILL.md', 'format.md']) {
      expect(read(`skill/feature-trail/${file}`)).not.toContain('Start here');
    }
  });

  it('tells Claude to run the checker', () => {
    expect(read('skill/feature-trail/SKILL.md')).toContain('check.mjs');
  });
});
