/** The part of node:path that the tests use. */
export const normalize = (file: string): string => {
  const out: string[] = [];
  for (const part of file.split('/')) {
    if (part === '..') out.pop();
    else if (part && part !== '.') out.push(part);
  }
  return (file.startsWith('/') ? '/' : '') + out.join('/');
};
export const join = (...parts: string[]): string => normalize(parts.filter(Boolean).join('/'));
export const resolve = (...parts: string[]): string =>
  normalize(parts.reduce((all, part) => (part.startsWith('/') ? part : `${all}/${part}`), process.cwd()));
export const dirname = (file: string): string => file.slice(0, file.lastIndexOf('/')) || '/';
export const basename = (file: string, ext = ''): string => {
  const name = file.slice(file.lastIndexOf('/') + 1);
  return ext && name.endsWith(ext) ? name.slice(0, -ext.length) : name;
};
export const extname = (file: string): string => /.(\.[^./]*)$/.exec(basename(file))?.[1] ?? '';
export const posix = { normalize, join, resolve, dirname, basename, extname };
export default { ...posix, posix };
