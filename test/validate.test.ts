import { describe, expect, it } from 'vitest';
import { validateIndex, validateLesson } from '../skill/feature-trail/lib.mjs';

function goodIndex(): any {
  return {
    version: 1,
    features: [
      {
        id: 'login',
        name: 'Login',
        summary: 'Lets a user sign in with email and password.',
        group: 'Features',
        start: { file: 'src/pages/Login.tsx', line: 24, snippet: 'async function onSubmit(' },
        lesson: 'lessons/login.json',
      },
    ],
  };
}

function goodLesson(): any {
  const step = (id: string, title: string, kind: string, file: string, line: number, snippet: string) => ({
    id, title, kind, file, line, snippet,
    explain: title + ' does its part of signing in.',
    example: 'email = user@example.com',
  });
  return {
    version: 1,
    id: 'login',
    name: 'Login',
    summary: 'Lets a user sign in with email and password.',
    example: 'A user signs in as user@example.com',
    steps: [
      {
        ...step('s1', 'Login button', 'screen', 'src/pages/Login.tsx', 24, 'async function onSubmit('),
        explain: 'Runs when the user presses Log in.',
      },
      step('s2', 'API route', 'entry', 'src/api/login.ts', 8, 'export async function POST('),
      step('s3', 'Check password', 'logic', 'src/auth/password.ts', 12, 'export function checkPassword('),
      step('s4', 'Session', 'data', 'src/auth/session.ts', 5, 'export function createSession('),
    ],
    changes: [{ want: 'Change the error message', stepId: 's3', note: 'Edit the text in the catch block.' }],
  };
}

function mutated(data: any, change: (d: any) => unknown, validate: typeof validateIndex | typeof validateLesson) {
  change(data);
  return validate(data);
}

function expectError(result: ReturnType<typeof validateIndex | typeof validateLesson>, field: string) {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.errors.filter((e) => e.startsWith(field + ':'))).not.toHaveLength(0);
}

describe('good files', () => {
  it('accepts the index example', () => {
    expect(validateIndex(goodIndex())).toEqual({ ok: true, value: goodIndex() });
  });

  it('accepts the lesson example', () => {
    expect(validateLesson(goodLesson())).toEqual({ ok: true, value: goodLesson() });
  });

  it('defaults group to Features and keeps lesson absent', () => {
    const data = goodIndex();
    delete data.features[0].group;
    delete data.features[0].lesson;
    const result = validateIndex(data);
    expect(result.ok && result.value.features[0].group).toBe('Features');
    expect(result.ok && 'lesson' in result.value.features[0]).toBe(false);
  });

  const groupOf = (group: string) => {
    const data = goodIndex();
    data.features[0].group = group;
    const result = validateIndex(data);
    return result.ok ? result.value.features[0].group : result.errors;
  };

  it('accepts any area name as the group', () => {
    expect(groupOf('Client portal')).toBe('Client portal');
  });

  it('stores the group without the spaces around it', () => {
    expect(groupOf('  Billing ')).toBe('Billing');
  });

  it('accepts a 40 character group, counted after trimming', () => {
    expect(groupOf(`  ${'x'.repeat(40)}  `)).toBe('x'.repeat(40));
  });

  it('ignores unknown extra fields', () => {
    const data = goodLesson();
    data.extra = 1;
    data.steps[0].next = 's2';
    expect(validateLesson(data)).toEqual({ ok: true, value: goodLesson() });
  });

  it.each([true, false])('keeps asked %s on a feature', (asked) => {
    const data = goodIndex();
    data.features[0].asked = asked;
    const result = validateIndex(data);
    expect(result.ok && result.value.features[0].asked).toBe(asked);
  });

  it('leaves asked absent when a feature has none', () => {
    const result = validateIndex(goodIndex());
    expect(result.ok && 'asked' in result.value.features[0]).toBe(false);
  });

  it('accepts 200 features in 30 areas', () => {
    const data = goodIndex();
    const { lesson, ...plain } = data.features[0];
    data.features = Array.from({ length: 200 }, (_, i) => ({ ...plain, id: 'f' + i, group: 'Area ' + (i % 30) }));
    const result = validateIndex(data);
    expect(result.ok && result.value.features).toHaveLength(200);
  });

  it('accepts 30 steps and a 120 character snippet', () => {
    const data = goodLesson();
    data.steps = Array.from({ length: 30 }, (_, i) => ({ ...data.steps[0], id: 's' + (i + 1) }));
    data.steps[0].snippet = 'x'.repeat(120);
    expect(validateLesson(data).ok).toBe(true);
  });
});

describe('bad index files', () => {
  const cases: [string, string, (f: any) => unknown][] = [
    ['unsafe id', 'features[0].id', (f) => (f.features[0].id = '"; rm -rf ~')],
    ['the reserved id all', 'features[0].id', (f) => Object.assign(f.features[0], { id: 'all', lesson: 'lessons/all.json' })],
    ['parent path', 'features[0].start.file', (f) => (f.features[0].start.file = '../x.ts')],
    ['absolute path', 'features[0].start.file', (f) => (f.features[0].start.file = '/etc/passwd')],
    ['drive letter path', 'features[0].start.file', (f) => (f.features[0].start.file = 'C:/a.ts')],
    ['backslash path', 'features[0].start.file', (f) => (f.features[0].start.file = 'src\\a.ts')],
    ['lesson outside folder', 'features[0].lesson', (f) => (f.features[0].lesson = '../../login.json')],
    ['a blank group', 'features[0].group', (f) => (f.features[0].group = '   ')],
    ['a 41 character group', 'features[0].group', (f) => (f.features[0].group = 'x'.repeat(41))],
    ['a group on two lines', 'features[0].group', (f) => (f.features[0].group = 'A\nB')],
    ['a group with a line separator', 'features[0].group', (f) => (f.features[0].group = 'A\u2028B')],
    ['a group with a paragraph separator', 'features[0].group', (f) => (f.features[0].group = 'A\u2029B')],
    ['a group that is a number', 'features[0].group', (f) => (f.features[0].group = 7)],
    ['duplicate id', 'features[1].id', (f) => f.features.push({ ...f.features[0] })],
    ['empty name', 'features[0].name', (f) => (f.features[0].name = '')],
    ['missing start', 'features[0].start', (f) => delete f.features[0].start],
    ['feature not an object', 'features[0]', (f) => (f.features[0] = null)],
    ['features not a list', 'features', (f) => (f.features = {})],
    ['wrong version', 'version', (f) => (f.version = '1')],
  ];
  it.each(cases)('rejects %s', (_, field, change) => {
    expectError(mutated(goodIndex(), change, validateIndex), field);
  });
});

describe('bad asked values', () => {
  it('says that asked must be true or false', () => {
    const data = goodIndex();
    data.features[0].asked = 'yes';
    expect(validateIndex(data)).toEqual({ ok: false, errors: ['features[0].asked: must be true or false'] });
  });
});

describe('bad lesson files', () => {
  const cases: [string, string, (l: any) => unknown][] = [
    ['unsafe id', 'id', (l) => (l.id = '../login')],
    ['the reserved id all', 'id', (l) => (l.id = 'all')],
    ['unknown kind', 'steps[0].kind', (l) => (l.steps[0].kind = 'route')],
    ['long snippet', 'steps[0].snippet', (l) => (l.steps[0].snippet = 'x'.repeat(121))],
    ['line zero', 'steps[0].line', (l) => (l.steps[0].line = 0)],
    ['fractional line', 'steps[0].line', (l) => (l.steps[0].line = 1.5)],
    ['no steps', 'steps', (l) => (l.steps = [])],
    ['duplicate step id', 'steps[1].id', (l) => (l.steps[1].id = 's1')],
    ['change pointing nowhere', 'changes[0].stepId', (l) => (l.changes[0].stepId = 'nope')],
    ['changes not a list', 'changes', (l) => delete l.changes],
  ];
  it.each(cases)('rejects %s', (_, field, change) => {
    expectError(mutated(goodLesson(), change, validateLesson), field);
  });

  it('says that a lesson of 31 steps is too long', () => {
    const data = goodLesson();
    data.steps = Array.from({ length: 31 }, (_, i) => ({ ...data.steps[0], id: 's' + (i + 1) }));
    data.changes = [];
    expect(validateLesson(data)).toEqual({ ok: false, errors: ['steps: must have 1 to 30 steps'] });
  });

  it('collects all errors', () => {
    const data = goodLesson();
    data.name = '';
    data.steps[2].line = -1;
    const result = validateLesson(data);
    expect(!result.ok && result.errors).toHaveLength(2);
  });
});

describe('whole file problems', () => {
  it.each([validateIndex, validateLesson])('marks a higher version as newer (%o)', (validate) => {
    expect(validate({ version: 2, features: [] })).toMatchObject({ ok: false, newer: true });
  });

  it.each([null, 'text', []])('rejects %o', (data) => {
    expect(validateIndex(data).ok).toBe(false);
    expect(validateLesson(data).ok).toBe(false);
  });
});
