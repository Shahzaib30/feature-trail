/**
 * The editor columns, counted from 1, for the lesson panel and for code. The panel stays where the
 * reader has dragged it, and code never opens on top of it.
 */
export function columnsFor(panelColumn: number | undefined): { panel: number; code: number } {
  const panel = panelColumn ?? 2;
  return { panel, code: panel === 1 ? 2 : 1 };
}
