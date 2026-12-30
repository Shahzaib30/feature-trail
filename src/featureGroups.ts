import { BEHIND_THE_SCENES } from '../skill/feature-trail/lib.mjs';

/** The groups of a feature list in order of first appearance, with "Behind the scenes" last. */
export function groupNames(features: readonly { group: string }[]): string[] {
  const names = [...new Set(features.map(({ group }) => group))];
  const isBehind = (name: string) => name.toLowerCase() === BEHIND_THE_SCENES.toLowerCase();
  return names.sort((a, b) => Number(isBehind(a)) - Number(isBehind(b)));
}
