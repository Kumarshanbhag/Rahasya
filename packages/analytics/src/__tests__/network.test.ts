import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

// The app's promise: analytics is its only use of the network. So outside this package, no source file may call
// fetch, XMLHttpRequest or WebSocket, import Mixpanel, or (in the app's own Android code) open a connection.
const ROOT = join(__dirname, '../../../..');
const SOURCES = ['apps/app/src', 'apps/app/modules', 'packages'];
const SKIP = new Set(['node_modules', 'dist', 'build', '.turbo', 'analytics']);
const NETWORK = /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|mixpanel-react-native|java\.net\.|HttpURLConnection|okhttp/i;

function* files(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (/\.(tsx?|jsx?|kt|java)$/.test(entry.name)) yield path;
  }
}

it('only the analytics package touches the network', () => {
  const offenders = SOURCES.flatMap((dir) => [...files(join(ROOT, dir))])
    .filter((path) => NETWORK.test(readFileSync(path, 'utf8')))
    .map((path) => relative(ROOT, path));
  expect(offenders).toEqual([]);
});

it('would notice a file that did', () => {
  expect(NETWORK.test("await fetch('https://example.com')")).toBe(true);
  expect(NETWORK.test("import { Mixpanel } from 'mixpanel-react-native'")).toBe(true);
});
