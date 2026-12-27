import { realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';

/**
 * Finds a file of the project. Links are followed first, so one that leads out of the folder
 * counts as outside. The path returned is the one inside the folder, not the link's target.
 */
export async function findInside(
  root: string,
  file: string,
): Promise<{ path: string } | { problem: 'outside' | 'missing' }> {
  const path = join(root, file);
  let fromRoot: string;
  try {
    fromRoot = relative(await realpath(root), await realpath(path));
  } catch {
    return { problem: 'missing' };
  }
  // On Windows the way to another drive is an absolute path.
  const outside = fromRoot === '..' || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot);
  return outside ? { problem: 'outside' } : { path };
}
