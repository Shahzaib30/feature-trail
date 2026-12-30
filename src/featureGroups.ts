import { BEHIND_THE_SCENES } from '../skill/feature-trail/lib.mjs';

/** A list with more features than this opens only its first group, so that the groups can be seen at once. */
const ALL_OPEN_UP_TO = 20;

/** The groups of a feature list in order of first appearance, with "Behind the scenes" last. */
export function groupNames(features: readonly { group: string }[]): string[] {
  const names = [...new Set(features.map(({ group }) => group))];
  const isBehind = (name: string) => name.toLowerCase() === BEHIND_THE_SCENES.toLowerCase();
  return names.sort((a, b) => Number(isBehind(a)) - Number(isBehind(b)));
}

/** The text beside the name of a group. */
export const groupDescription = (count: number): string => `${count} ${count === 1 ? 'feature' : 'features'}`;

/** Whether a group is open at first. `featureCount` is for the whole list. */
export const startsOpen = (groupIndex: number, featureCount: number): boolean =>
  featureCount <= ALL_OPEN_UP_TO || groupIndex === 0;
