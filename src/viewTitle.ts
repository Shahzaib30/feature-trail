/** The title of the Features view. Only the first folder of a workspace is read, so it says so when there are more. */
export function viewTitle(folderCount: number): string {
  return folderCount > 1 ? 'Features (first folder only)' : 'Features';
}
