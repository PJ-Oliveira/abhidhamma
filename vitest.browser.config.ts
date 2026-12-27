/**
 * Runs the unit and integration tests inside a real Chromium instead of jsdom (npm run test:chromium).
 * The tests are the same; only the few Node functions that they use to read project files are replaced.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const shim = (name: string) => path.join(ROOT, 'tests/setup/node-shims', `${name}.ts`);

const projectFiles = {
  name: 'project-files',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    const file = id.split('?')[0];
    const fresh = /[?&](fresh=\d+)/.exec(id)?.[1];
    if (file.startsWith(path.join(ROOT, 'src')) && fresh) {
      return { code: code.replace(/((?:from|import)\s*\(?\s*(['"])\.[^'"]+)\2/g, `$1?${fresh}$2`), map: null };
    }
    if (!file.startsWith(path.join(ROOT, 'tests'))) return null;
    // A browser keeps every module it has loaded, so after vi.resetModules() the tests import a new address of it.
    const out = code
      .replace(/\b__dirname\b/g, JSON.stringify(path.dirname(file)))
      .replace(/(?<!typeof )\bimport\((['"])\.\.\/\.\.\/src\/([\w/-]+)(?:\.js)?\1\)/g, 'import(/* @vite-ignore */ __fresh("/src/$2.ts"))');
    return out === code ? null : { code: out, map: null };
  },
  configureServer(server: any) {
    server.middlewares.use('/__fs', (request: any, response: any) => {
      const query = new URL(request.url, 'http://localhost').searchParams;
      const file = path.resolve(ROOT, query.get('file')!);
      if (path.relative(ROOT, file).startsWith('..') || !fs.existsSync(file)) {
        response.statusCode = 404;
        response.end();
        return;
      }
      const answers: Record<string, () => string> = {
        read: () => fs.readFileSync(file, 'utf8'),
        bytes: () => fs.readFileSync(file, 'latin1'),
        stat: () => JSON.stringify({ size: fs.statSync(file).size, directory: fs.statSync(file).isDirectory() }),
        list: () => JSON.stringify(fs.readdirSync(file, { withFileTypes: true }).map((e) => [e.name, e.isDirectory()])),
      };
      response.setHeader('content-type', 'text/plain; charset=utf-8');
      response.end(answers[query.get('op')!]());
    });
  },
};

export default defineConfig({
  plugins: [projectFiles],
  define: { __PROJECT_ROOT__: JSON.stringify(ROOT) },
  resolve: { alias: { 'node:fs': shim('fs'), fs: shim('fs'), 'node:path': shim('path'), path: shim('path') } },
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    exclude: [
      // Starts its own browser from Node.
      'tests/integration/responsiveness-ui.test.ts',
      // Command-line tools for Node.
      'tests/unit/node-scripts.test.ts',
    ],
    setupFiles: ['tests/setup/browser.ts'],
    testTimeout: 120000,
    fileParallelism: false, // the files share the storage of one origin
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright({ launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } }),
      instances: [{ browser: 'chromium', viewport: { width: 1024, height: 768 } }],
    },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/types.ts', 'src/abhidhamma-srs/types.ts'],
      reporter: ['text', 'json-summary'],
    },
  },
});
