// @vitest-environment node
/** The command-line tools for Node. */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ROOT = path.resolve(__dirname, '../..');
const argv = process.argv;
let printed: string[];

/** Runs a script as the command line would: what it prints, and its exit code (null when it just ends). */
async function run(script: string, ...args: string[]): Promise<{ code: number | null; out: string }> {
  printed = [];
  process.argv = ['node', script, ...args];
  vi.resetModules();
  let code: number | null = null;
  vi.spyOn(process, 'exit').mockImplementation(((n: number) => {
    code = n;
    throw new Error('exit');
  }) as never);
  await import(/* @vite-ignore */ path.join(ROOT, script)).catch((err: Error) => {
    if (err.message !== 'exit') throw err;
  });
  return { code, out: printed.join('\n') };
}

beforeEach(() => {
  for (const stream of ['log', 'error'] as const) {
    vi.spyOn(console, stream).mockImplementation((...parts: unknown[]) => void printed.push(parts.join(' ')));
  }
});
afterEach(() => {
  process.argv = argv;
  vi.restoreAllMocks();
});

describe('e2e_coverage.mjs', () => {
  let folder: string;
  const FILE = 'js/logger.js';
  const text = fs.readFileSync(path.join(ROOT, FILE), 'utf8');
  const save = (name: string, entries: object[]) => fs.writeFileSync(path.join(folder, 'raw', name), JSON.stringify(entries));
  const entry = (ranges: number[][], more: object = {}) => ({
    url: `http://localhost:8790/${FILE}?v=1`,
    text,
    ranges: ranges.map(([start, end]) => ({ start, end })),
    ...more,
  });
  const row = () => {
    const summary = JSON.parse(fs.readFileSync(path.join(folder, 'summary.json'), 'utf8'));
    return summary.files.find((f: { file: string }) => f.file === FILE);
  };

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-coverage-'));
    fs.mkdirSync(path.join(folder, 'raw'));
  });
  afterEach(() => fs.rmSync(folder, { recursive: true }));

  it('explains what to do when there is nothing to report', async () => {
    const { code, out } = await run('scripts/e2e_coverage.mjs', path.join(folder, 'nothing'));
    expect(code).toBe(2);
    expect(out).toContain('Run the E2E suite with E2E_COVERAGE_DIR');
    const summaryBefore = fs.existsSync(path.join(ROOT, 'coverage-e2e/raw'));
    if (!summaryBefore) expect((await run('scripts/e2e_coverage.mjs')).out).toContain('coverage-e2e/raw');
  });

  it('adds up the pages, and leaves out runs of an older build', async () => {
    const half = Math.floor(text.length / 2);
    save('old.json', [entry([[0, text.length]], { text: `${text}// older` })]);
    save('ignored.txt', []);
    const none = await run('scripts/e2e_coverage.mjs', path.join(folder, 'raw'));
    expect(none.code).toBeNull();
    expect(row()).toMatchObject({ covered: 0, loaded: false });
    expect(none.out).toMatch(/js\/logger\.js .*\(never loaded\)/);

    save('a.json', [entry([[0, half]])]);
    await run('scripts/e2e_coverage.mjs', path.join(folder, 'raw'));
    const part = row();
    expect(part.loaded).toBe(true);
    expect(part.covered).toBeGreaterThan(0);
    expect(part.covered).toBeLessThan(part.lines);

    save('b.json', [entry([[half - 10, text.length], [half, half + 5]])]);
    await run('scripts/e2e_coverage.mjs', path.join(folder, 'raw'));
    expect(row().covered).toBe(row().lines);
  });

  it('fails below the required percentage only', async () => {
    save('a.json', [entry([[0, text.length]]), entry([[0, 5]], { url: 'http://localhost:8790/js/not-on-disk.js' })]);
    const raw = path.join(folder, 'raw');
    expect((await run('scripts/e2e_coverage.mjs', raw, '--fail-under=100')).code).toBe(1);
    expect((await run('scripts/e2e_coverage.mjs', raw, '--fail-under=0')).code).toBeNull();
  });
});

describe('simulate_srs_load.mjs', () => {
  it('30 days with good memory unlock every chapter without days of more than an hour', async () => {
    const { out } = await run('scripts/simulate_srs_load.mjs');
    const deck = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/srs/abhidhamma_cards.json'), 'utf8'));
    expect(out).toContain(`total cartas: ${deck.cards.length}`);
    expect(out.match(/^cap /gm)).toHaveLength(deck.chapters.length);
    expect(out).not.toContain('(bloqueado)');
    expect(Number(/pico min\/dia: (\d+)/.exec(out)![1])).toBeLessThanOrEqual(60);
  });

  it('days, memory and seconds for each card can be chosen; forgetting everything keeps chapters locked', async () => {
    const { out } = await run('scripts/simulate_srs_load.mjs', '3', '0', '10');
    expect(out.split('\n').filter((line) => /^\s+\d+\s/.test(line))).toHaveLength(2); // days 1 and 3
    expect(out).toContain('(bloqueado)');
  });
});
