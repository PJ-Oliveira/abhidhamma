import { vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

export const dec = new TextDecoder();
export const enc = new TextEncoder();

export interface ZipItem {
  name: string;
  data: Uint8Array;
  text: string;
  flags: number;
  crc: number;
  localOffset: number;
}

const u16 = (b: Uint8Array, o: number) => b[o]! | (b[o + 1]! << 8);
const u32 = (b: Uint8Array, o: number) => (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0;

/** Independent minimal ZIP reader (stored entries only). Walks the central directory and cross-checks the local headers. */
export function unzip(bytes: Uint8Array): ZipItem[] {
  const eocd = bytes.length - 22;
  if (u32(bytes, eocd) !== 0x06054b50) throw new Error('EOCD signature not found at end of archive');
  const count = u16(bytes, eocd + 10);
  const cdSize = u32(bytes, eocd + 12);
  const cdStart = u32(bytes, eocd + 16);
  if (cdStart + cdSize !== eocd) throw new Error('central directory does not end at EOCD');
  const items: ZipItem[] = [];
  let p = cdStart;
  for (let i = 0; i < count; i++) {
    if (u32(bytes, p) !== 0x02014b50) throw new Error('bad central directory signature');
    const flags = u16(bytes, p + 8);
    const method = u16(bytes, p + 10);
    const crc = u32(bytes, p + 16);
    const csize = u32(bytes, p + 20);
    const usize = u32(bytes, p + 24);
    const nlen = u16(bytes, p + 28);
    const localOffset = u32(bytes, p + 42);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen));
    if (method !== 0) throw new Error('only stored entries supported');
    if (csize !== usize) throw new Error('stored entry sizes differ');
    // local header cross-check
    if (u32(bytes, localOffset) !== 0x04034b50) throw new Error('bad local header signature for ' + name);
    const lnlen = u16(bytes, localOffset + 26);
    const lxlen = u16(bytes, localOffset + 28);
    if (u16(bytes, localOffset + 6) !== flags) throw new Error('flags mismatch for ' + name);
    if (u32(bytes, localOffset + 14) !== crc) throw new Error('crc mismatch for ' + name);
    const start = localOffset + 30 + lnlen + lxlen;
    const data = bytes.slice(start, start + usize);
    items.push({ name, data, text: dec.decode(data), flags, crc, localOffset });
    p += 46 + nlen;
  }
  return items;
}

export function zipMap(bytes: Uint8Array): Record<string, ZipItem> {
  const m: Record<string, ZipItem> = {};
  for (const it of unzip(bytes)) m[it.name] = it;
  return m;
}

export function parseXml(xml: string, mime: DOMParserSupportedType = 'application/xhtml+xml'): Document {
  const doc = new DOMParser().parseFromString(xml, mime);
  const err = doc.getElementsByTagName('parsererror');
  if (err.length > 0) throw new Error('XML not well-formed: ' + err[0]!.textContent);
  return doc;
}

export const TTF = new Uint8Array([0x00, 0x01, 0x00, 0x00, 0x00, 0x0f, 0x41, 0x42]);
export const TTF_ITA = new Uint8Array([0x00, 0x01, 0x00, 0x00, 0x00, 0x0f, 0x43, 0x44, 0x45]);

export const ROOT = path.resolve(__dirname, '../..');
export const FIXTURE_HTML = fs.readFileSync(path.resolve(__dirname, '../setup/dom.html'), 'utf8');

/** Loads a pristine copy of src/export.ts (module-level caches for glossary and fonts reset) together with its own settings singleton. */
export async function freshExport() {
  vi.resetModules();
  const exp = await import('../../src/export.js');
  const { settings } = await import('../../src/state.js');
  return { exp, settings };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}
