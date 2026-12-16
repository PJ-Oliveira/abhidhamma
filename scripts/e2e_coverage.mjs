#!/usr/bin/env node
/**
 * Browser-side coverage report for the E2E suite.
 *
 * How it works
 *   1. Run the E2E suite with E2E_COVERAGE_DIR set, e.g.
 *        E2E_COVERAGE_DIR=coverage-e2e/raw npm run test:e2e
 *      tests/e2e/helpers.ts then saves, for every page it opens, the V8 coverage of the site's own scripts
 *      (the compiled files under js/) as one JSON file in that directory.
 *   2. Run this script:
 *        node scripts/e2e_coverage.mjs [rawDir=coverage-e2e/raw] [--fail-under=N]
 *
 * What it measures
 *   Line coverage of the compiled JavaScript the browser actually executed. A line counts when it carries code
 *   (not blank, not a comment, not only braces/brackets) and its first code character lies inside a range that
 *   V8 reports as executed in at least one test page. Ranges from different pages are merged (union), so a line
 *   run by any test is covered.
 *
 * Limits
 *   - It is line coverage over js/*.js, not over src/*.ts, and not branch coverage.
 *   - Files that no page ever loaded are listed with 0 lines run (they still count against the total).
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const failUnder = Number((args.find((a) => a.startsWith('--fail-under=')) ?? '').split('=')[1] ?? NaN);
const rawDir = path.resolve(ROOT, args.find((a) => !a.startsWith('--')) ?? 'coverage-e2e/raw');
const outDir = path.dirname(rawDir);

if (!fs.existsSync(rawDir)) {
  console.error(`No raw coverage in ${rawDir}. Run the E2E suite with E2E_COVERAGE_DIR=${rawDir} first.`);
  process.exit(2);
}

/** Merges sorted [start,end) ranges. */
function union(ranges) {
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const out = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.start <= last.end) last.end = Math.max(last.end, r.end);
    else out.push({ start: r.start, end: r.end });
  }
  return out;
}

const byFile = new Map(); // relative path -> { text, ranges[] }
for (const f of fs.readdirSync(rawDir).filter((n) => n.endsWith('.json'))) {
  for (const entry of JSON.parse(fs.readFileSync(path.join(rawDir, f), 'utf8'))) {
    const rel = decodeURIComponent(new URL(entry.url).pathname.replace(/^\//, ''));
    // Offsets only make sense against the exact text they were measured on: skip runs of an older build.
    const onDisk = path.join(ROOT, rel);
    if (fs.existsSync(onDisk) && fs.readFileSync(onDisk, 'utf8') !== entry.text) continue;
    const cur = byFile.get(rel) ?? { text: entry.text, ranges: [] };
    // Same URL can be served with a different cache-busting query: it is the same file, so the text is the same.
    cur.ranges.push(...entry.ranges);
    byFile.set(rel, cur);
  }
}

// Every compiled file on disk is part of the denominator, loaded by a test or not.
const jsFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.js')) jsFiles.push(path.relative(ROOT, p));
  }
})(path.join(ROOT, 'js'));

/** Splits a source text into lines that carry code, with the offset of their first code character. */
function codeLines(text) {
  const lines = [];
  let offset = 0;
  let inBlockComment = false;
  for (const raw of text.split('\n')) {
    const lead = raw.length - raw.trimStart().length;
    let t = raw.trim();
    let isCode = t.length > 0;
    if (inBlockComment) {
      isCode = false;
      if (t.includes('*/')) inBlockComment = false;
    } else if (t.startsWith('/*')) {
      isCode = false;
      if (!t.includes('*/')) inBlockComment = true;
    } else if (t.startsWith('//') || t.startsWith('*')) {
      isCode = false;
    } else if (/^[\]\[(){},;\s]*$/.test(t)) {
      isCode = false; // closing braces and brackets only
    }
    if (isCode) lines.push(offset + lead);
    offset += raw.length + 1;
  }
  return lines;
}

const rows = [];
let totalLines = 0;
let totalCovered = 0;
for (const rel of jsFiles.sort()) {
  const hit = byFile.get(rel);
  const text = hit?.text ?? fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const lines = codeLines(text);
  const ranges = hit ? union(hit.ranges) : [];
  let covered = 0;
  for (const start of lines) {
    // Binary search would be overkill: files are small and ranges are merged.
    if (ranges.some((r) => start >= r.start && start < r.end)) covered++;
  }
  rows.push({ file: rel, lines: lines.length, covered, loaded: !!hit });
  totalLines += lines.length;
  totalCovered += covered;
}

const pct = (a, b) => (b === 0 ? 100 : (a / b) * 100);
const width = Math.max(...rows.map((r) => r.file.length), 10);
console.log(`${'File'.padEnd(width)}  Lines  Run   %`);
for (const r of rows) {
  console.log(`${r.file.padEnd(width)}  ${String(r.lines).padStart(5)}  ${String(r.covered).padStart(4)}  ${pct(r.covered, r.lines).toFixed(1).padStart(5)}${r.loaded ? '' : '  (never loaded)'}`);
}
const total = pct(totalCovered, totalLines);
console.log(`${'TOTAL'.padEnd(width)}  ${String(totalLines).padStart(5)}  ${String(totalCovered).padStart(4)}  ${total.toFixed(1).padStart(5)}`);

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(
  path.join(outDir, 'summary.json'),
  JSON.stringify({ totalLines, totalCovered, percent: Number(total.toFixed(2)), files: rows }, null, 1) + '\n',
);

if (!Number.isNaN(failUnder) && total < failUnder) {
  console.error(`E2E line coverage ${total.toFixed(2)}% is below the required ${failUnder}%.`);
  process.exit(1);
}
