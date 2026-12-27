/** The read-only part of node:fs that the tests use, answered by the server in vitest.browser.config.ts. */
function ask(op: string, file: string): string {
  const request = new XMLHttpRequest();
  request.open('GET', `/__fs?op=${op}&file=${encodeURIComponent(file)}`, false);
  request.send();
  if (request.status !== 200) throw Object.assign(new Error(`ENOENT: ${file}`), { code: 'ENOENT' });
  return request.responseText;
}

type Entry = { name: string; isDirectory: () => boolean; isFile: () => boolean };

export const existsSync = (file: string): boolean => {
  try {
    ask('stat', file);
    return true;
  } catch {
    return false;
  }
};

export function statSync(file: string) {
  const { size, directory } = JSON.parse(ask('stat', file));
  return { size, isDirectory: () => directory, isFile: () => !directory };
}

/** The part of Buffer that the tests use. */
class Bytes extends Uint8Array {
  private view() {
    return new DataView(this.buffer, this.byteOffset, this.byteLength);
  }
  readUInt16BE = (at: number) => this.view().getUint16(at);
  readInt16BE = (at: number) => this.view().getInt16(at);
  readUInt32BE = (at: number) => this.view().getUint32(at);
  override toString = () => String.fromCharCode(...this);
}

export function readFileSync(file: string | URL, encoding?: unknown): any {
  const name = file instanceof URL ? file.pathname : file;
  if (encoding) return ask('read', name);
  return Bytes.from(ask('bytes', name), (c) => c.charCodeAt(0));
}

export function readdirSync(file: string, options?: { withFileTypes?: boolean }): any {
  const entries: [string, boolean][] = JSON.parse(ask('list', file));
  if (!options?.withFileTypes) return entries.map(([name]) => name);
  return entries.map(([name, directory]): Entry => ({ name, isDirectory: () => directory, isFile: () => !directory }));
}

export default { existsSync, statSync, readFileSync, readdirSync };
