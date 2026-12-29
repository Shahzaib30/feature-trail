/**
 * VS Code turns `[label](command:...)` in a notification into a link that can run any command, and
 * file names and error messages may come from someone else's project. A space between the two parts
 * is enough to stop that, and keeps a path like app/[slug]/page.tsx as it is.
 */
export const withoutLinks = (text: string): string => text.replaceAll('](', '] (');
