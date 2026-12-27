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

  it('tells Claude to run the checker', () => {
    expect(read('skill/feature-trail/SKILL.md')).toContain('check.mjs');
  });
});
