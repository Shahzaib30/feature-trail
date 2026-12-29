import type { TrailModel } from './core/types';

/** The text above the Features list, for what the welcome texts in package.json do not cover. */
export function viewMessage({ state, error, features }: TrailModel): string | undefined {
  if (state === 'invalid') return error;
  if (state === 'ok' && features.length === 0) return 'No features listed yet. Run /feature-trail in Claude Code.';
  return undefined;
}
