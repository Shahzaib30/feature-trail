import type { TrailModel } from './core/types';
import type { WritingStatus } from './writing';

/**
 * The text above the Features list, for what the welcome texts in package.json do not cover.
 * `list` says whether Claude is writing the list.
 */
export function viewMessage(
  { state, error, features }: TrailModel,
  list: WritingStatus | undefined,
): string | undefined {
  if (list === 'writing') {
    if (state === 'ok') {
      return 'Claude is updating the feature list. Look at the terminal. If Claude stopped, close the terminal.';
    }
    if (state !== 'newer') {
      return 'Claude is writing the feature list. Look at the terminal. If Claude stopped, close the terminal.';
    }
  }
  if (state === 'invalid') return error;
  if (state === 'ok' && features.length === 0) return 'No features listed yet. Run /feature-trail in Claude Code.';
  return undefined;
}
