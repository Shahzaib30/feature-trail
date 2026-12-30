// Validation for the files in .featuretrail/. Shared by the extension and the skill's checker,
// so it must stay plain JavaScript with no dependencies.

/**
 * @typedef {import('../../src/core/types').Anchor} Anchor
 * @typedef {import('../../src/core/types').Feature} Feature
 * @typedef {import('../../src/core/types').TrailIndex} TrailIndex
 * @typedef {import('../../src/core/types').Step} Step
 * @typedef {import('../../src/core/types').Change} Change
 * @typedef {import('../../src/core/types').Lesson} Lesson
 */

/**
 * @template T
 * @typedef {{ ok: true, value: T } | { ok: false, errors: string[], newer?: true }} Result
 */

export const SUPPORTED_VERSION = 1;

/** @type {readonly import('../../src/core/types').Kind[]} */
export const KINDS = ['entry', 'screen', 'logic', 'data', 'external', 'output'];

/** The group of a feature that names none. */
export const DEFAULT_GROUP = 'Features';

/** The one group with a fixed name, for what nobody clicks. */
export const BEHIND_THE_SCENES = 'Behind the scenes';

export const MAX_GROUP = 40;

export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

// "/feature-trail all" means every feature, so no single feature can be called that.
const RESERVED_ID = 'all';

/** Larger files are not read, by the checker or by the extension. */
export const MAX_BYTES = 5 * 1024 * 1024;

const MAX_SNIPPET = 120;
export const MAX_STEPS = 30;

/**
 * `JSON.parse`, except that a byte order mark at the start is skipped. Some Windows editors add one.
 * @param {string} text
 * @returns {unknown}
 */
export function parseJson(text) {
  return JSON.parse(text.startsWith('\u{FEFF}') ? text.slice(1) : text);
}

/**
 * @param {unknown} data
 * @returns {Result<TrailIndex>}
 */
export function validateIndex(data) {
  return validateFile(data, (file, errors) => {
    const ids = new Set();
    const features = list(file.features, 'features', errors).map((item, i) =>
      feature(item, `features[${i}]`, ids, errors),
    );
    return { version: SUPPORTED_VERSION, features };
  });
}

/**
 * @param {unknown} data
 * @returns {Result<Lesson>}
 */
export function validateLesson(data) {
  return validateFile(data, (file, errors) => {
    const items = list(file.steps, 'steps', errors);
    if (Array.isArray(file.steps) && (items.length < 1 || items.length > MAX_STEPS)) {
      errors.push(`steps: must have 1 to ${MAX_STEPS} steps`);
    }
    const stepIds = new Set();
    const steps = items.map((item, i) => step(item, `steps[${i}]`, stepIds, errors));
    const changes = list(file.changes, 'changes', errors).map((item, i) =>
      change(item, `changes[${i}]`, stepIds, errors),
    );
    return {
      version: SUPPORTED_VERSION,
      id: safeId(file.id, 'id', errors),
      name: text(file.name, 'name', errors),
      summary: text(file.summary, 'summary', errors),
      example: text(file.example, 'example', errors),
      steps,
      changes,
    };
  });
}

/**
 * Finds where a snippet is now. A line matches when it starts with the snippet, ignoring
 * indentation. Of several matches the one nearest `line` wins, then the earlier one.
 * @param {string} text
 * @param {number} line 1-based line where the snippet was last seen
 * @param {string} snippet
 * @returns {{ status: 'exact' | 'moved', line: number } | { status: 'missing', line?: undefined }}
 */
export function locateSnippet(text, line, snippet) {
  const wanted = snippet.trim();
  let found;
  for (const [index, content] of text.split(/\r?\n/).entries()) {
    const number = index + 1;
    if (!content.trim().startsWith(wanted)) continue;
    if (found === undefined || Math.abs(number - line) < Math.abs(found - line)) found = number;
  }
  if (found === undefined) return { status: 'missing' };
  return { status: found === line ? 'exact' : 'moved', line: found };
}

/**
 * Checks what both file types share, then collects every error from `read`.
 * @template T
 * @param {unknown} data
 * @param {(file: Record<string, unknown>, errors: string[]) => T} read
 * @returns {Result<T>}
 */
function validateFile(data, read) {
  if (!isObject(data)) return { ok: false, errors: ['file: must be a JSON object'] };
  const { version } = data;
  if (typeof version === 'number' && version > SUPPORTED_VERSION) {
    // A newer format may differ anywhere, so other errors would only mislead.
    return { ok: false, errors: [`version: ${version} is newer than this version of Feature Trail`], newer: true };
  }
  /** @type {string[]} */
  const errors = [];
  if (version !== SUPPORTED_VERSION) errors.push(`version: must be ${SUPPORTED_VERSION}`);
  const value = read(data, errors);
  return errors.length ? { ok: false, errors } : { ok: true, value };
}

/**
 * @param {unknown} data
 * @param {string} path
 * @param {Set<string>} ids
 * @param {string[]} errors
 * @returns {Feature}
 */
function feature(data, path, ids, errors) {
  const source = object(data, path, errors);
  const id = safeId(source.id, `${path}.id`, errors);
  unique(id, ids, `${path}.id`, errors);
  /** @type {Feature} */
  const result = {
    id,
    name: text(source.name, `${path}.name`, errors),
    summary: text(source.summary, `${path}.summary`, errors),
    group: source.group === undefined ? DEFAULT_GROUP : area(source.group, `${path}.group`, errors),
    start: anchor(object(source.start, `${path}.start`, errors), `${path}.start`, errors),
  };
  if (source.lesson !== undefined) {
    result.lesson = text(source.lesson, `${path}.lesson`, errors);
    if (result.lesson !== `lessons/${id}.json`) errors.push(`${path}.lesson: must be lessons/<id>.json`);
  }
  if (source.asked !== undefined) {
    if (typeof source.asked === 'boolean') result.asked = source.asked;
    else errors.push(`${path}.asked: must be true or false`);
  }
  return result;
}

/**
 * @param {unknown} data
 * @param {string} path
 * @param {Set<string>} ids
 * @param {string[]} errors
 * @returns {Step}
 */
function step(data, path, ids, errors) {
  const source = object(data, path, errors);
  const id = text(source.id, `${path}.id`, errors);
  unique(id, ids, `${path}.id`, errors);
  return {
    id,
    title: text(source.title, `${path}.title`, errors),
    kind: oneOf(source.kind, KINDS, `${path}.kind`, errors),
    ...anchor(source, path, errors),
    explain: text(source.explain, `${path}.explain`, errors),
    example: text(source.example, `${path}.example`, errors),
  };
}

/**
 * @param {unknown} data
 * @param {string} path
 * @param {Set<string>} stepIds
 * @param {string[]} errors
 * @returns {Change}
 */
function change(data, path, stepIds, errors) {
  const source = object(data, path, errors);
  const stepId = text(source.stepId, `${path}.stepId`, errors);
  if (!stepIds.has(stepId)) errors.push(`${path}.stepId: no step has this id`);
  return {
    want: text(source.want, `${path}.want`, errors),
    stepId,
    note: text(source.note, `${path}.note`, errors),
  };
}

/**
 * @param {Record<string, unknown>} source
 * @param {string} path
 * @param {string[]} errors
 * @returns {Anchor}
 */
function anchor(source, path, errors) {
  const file = text(source.file, `${path}.file`, errors);
  // These paths get opened, so they must not be able to leave the workspace.
  if (file.includes('\\') || file.startsWith('/') || /^[a-z]:/i.test(file) || file.split('/').includes('..')) {
    errors.push(`${path}.file: must be a path inside the workspace, using forward slashes`);
  }
  const { line } = source;
  if (!Number.isInteger(line) || Number(line) < 1) errors.push(`${path}.line: must be a whole number from 1`);
  const snippet = text(source.snippet, `${path}.snippet`, errors);
  if (snippet.length > MAX_SNIPPET) errors.push(`${path}.snippet: must be at most ${MAX_SNIPPET} characters`);
  return { file, line: Number(line), snippet };
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @param {string} path
 * @param {string[]} errors
 * @returns {Record<string, unknown>}
 */
function object(value, path, errors) {
  if (isObject(value)) return value;
  errors.push(`${path}: must be an object`);
  return {};
}

/**
 * @param {unknown} value
 * @param {string} path
 * @param {string[]} errors
 * @returns {unknown[]}
 */
function list(value, path, errors) {
  if (Array.isArray(value)) return value;
  errors.push(`${path}: must be a list`);
  return [];
}

/**
 * @param {unknown} value
 * @param {string} path
 * @param {string[]} errors
 * @returns {string}
 */
function text(value, path, errors) {
  if (typeof value === 'string' && value.trim() !== '') return value;
  errors.push(`${path}: must be a non-empty string`);
  return '';
}

/**
 * @param {unknown} value
 * @param {string} path
 * @param {string[]} errors
 * @returns {string} the area name without the spaces around it
 */
function area(value, path, errors) {
  const name = typeof value === 'string' ? value.trim() : '';
  // Line breaks and other control characters, which a list heading cannot show. \p{Zl} and \p{Zp} are the
  // line and paragraph separators, which \p{Cc} does not cover.
  if (name !== '' && name.length <= MAX_GROUP && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(name)) return name;
  errors.push(`${path}: must be an area name of 1 to ${MAX_GROUP} characters on one line`);
  return DEFAULT_GROUP;
}

/**
 * @param {unknown} value
 * @param {string} path
 * @param {string[]} errors
 * @returns {string}
 */
function safeId(value, path, errors) {
  if (value === RESERVED_ID) {
    errors.push(`${path}: "${RESERVED_ID}" is reserved for the /feature-trail all command`);
    return value;
  }
  if (typeof value === 'string' && ID_PATTERN.test(value)) return value;
  errors.push(`${path}: use lowercase letters, digits and hyphens, at most 64 characters`);
  return '';
}

/**
 * @template {string} T
 * @param {unknown} value
 * @param {readonly T[]} allowed
 * @param {string} path
 * @param {string[]} errors
 * @returns {T}
 */
function oneOf(value, allowed, path, errors) {
  const found = allowed.find((item) => item === value);
  if (found === undefined) errors.push(`${path}: must be one of ${allowed.join(', ')}`);
  return found ?? allowed[0];
}

/**
 * @param {string} id
 * @param {Set<string>} seen
 * @param {string} path
 * @param {string[]} errors
 */
function unique(id, seen, path, errors) {
  // An empty id has already been reported as invalid.
  if (id && seen.has(id)) errors.push(`${path}: "${id}" is used twice`);
  seen.add(id);
}
