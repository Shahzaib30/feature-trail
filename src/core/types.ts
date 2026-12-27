export type Kind = 'entry' | 'screen' | 'logic' | 'data' | 'external' | 'output';

export type Group = 'Features' | 'Behind the scenes';

export interface Anchor {
  file: string;
  line: number;
  snippet: string;
}

export interface Feature {
  id: string;
  name: string;
  summary: string;
  group: Group;
  start: Anchor;
  lesson?: string;
}

export interface TrailIndex {
  version: number;
  features: Feature[];
}

export interface Step extends Anchor {
  id: string;
  title: string;
  kind: Kind;
  explain: string;
  example: string;
}

export interface Change {
  want: string;
  stepId: string;
  note: string;
}

export interface Lesson {
  version: number;
  id: string;
  name: string;
  summary: string;
  example: string;
  steps: Step[];
  changes: Change[];
}
