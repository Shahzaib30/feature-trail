/** The indexes of `count` items, split into rows of `perRow`. */
export function wrapRows(count: number, perRow: number): number[][] {
  return Array.from({ length: Math.ceil(count / perRow) }, (_, row) =>
    Array.from({ length: Math.min(perRow, count - row * perRow) }, (_, column) => row * perRow + column),
  );
}
