/**
 * The app's screens as paths (Expo Router: folders in brackets and "index" are not part of the path), for the "?"
 * on every screen and Take Me There. Kept in step with app/ by a test.
 */
export function pathOfFile(file: string): string {
  const parts = file
    .replace(/^app\//, '')
    .replace(/\.tsx$/, '')
    .split('/')
    .filter((p) => !/^\(.+\)$/.test(p) && p !== 'index');
  return '/' + parts.join('/');
}

/** Whether a path the app is on ("/customers/0b1c…") is the screen pattern ("/customers/[id]"). */
export function matchesScreen(pattern: string, path: string): boolean {
  const re = new RegExp(
    '^' +
      pattern
        .split('/')
        .map((p) => (/^\[.+\]$/.test(p) ? '[^/]+' : p.replace(/[.*+?^${}()|\\]/g, '\\$&')))
        .join('/') +
      '/?$',
  );
  return re.test(path);
}
