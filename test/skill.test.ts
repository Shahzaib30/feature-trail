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

  it('asks for areas and up to 80 features', () => {
    const skill = read('skill/feature-trail/SKILL.md');
    expect(skill).toContain('80');
    expect(skill).toMatch(/\bareas\b/);
    expect(skill).not.toContain('never write more than 20');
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
