#!/usr/bin/env node
/**
 * Assembles the public site into public/ for Vercel: the home page from site/ at
 * `/`, and the test harness at `/test-manual/`.
 *
 * The harness is NOT flattened to the web root. It loads
 * `../dist/a11ykit.esm.js` and fetches `../package.json`, and
 * tests/harness-sync.test.ts asserts that exact import path — rewriting the
 * paths here would mean editing a test whose whole job is to prove the page
 * tests the shipped artifact. So the output mirrors the repo's shape and
 * the harness stays at `/test-manual/`. Published READMEs link to it there.
 *
 * vercel.json adds the trailing slash, because without it the harness's link to
 * `./announce-burst.html` would resolve to a missing page.
 *
 * Usage: node scripts/build-site.mjs
 */
import { cp, mkdir, copyFile, readFile, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)));
const OUT = join(ROOT, 'public');

const REPO = 'https://github.com/patrickfox/a11ykit';
const RIG_SOURCE = `${REPO}/blob/master/test-manual/announce-init.html`;

// The initialization rig is a research instrument, not a test: it deliberately
// does not import the library, and the bug it investigates is fixed and
// shipped. Publishing it invites runs whose results no longer map to anything.
// Set to true to deploy it anyway.
const INCLUDE_RESEARCH_RIG = false;

// The ESM bundle is the only one the harness loads. The sourcemap comes along
// so a stack trace from a tester's console points at real code.
const BUNDLE_FILES = ['dist/a11ykit.esm.js', 'dist/a11ykit.esm.js.map'];

/**
 * Replaces exactly one occurrence, or fails the build.
 *
 * These transforms are anchored on prose that lives in the harness for its own
 * reasons, so an edit there would silently stop them matching and quietly ship
 * a page telling the public to run `npm run build:only`. Failing loudly is the
 * only way this stays correct without a test watching a test page.
 */
const replaceOnce = (src, find, replacement, label, file = 'test-manual/index.html') => {
  const count = src.split(find).length - 1;
  if (count !== 1) {
    console.error(`
  build-site: the "${label}" transform matched ${count} times, expected 1.

  ${file} changed in a way this script did not expect. Update
  the anchor text in scripts/build-site.mjs to match, then rebuild.
`);
    process.exit(1);
  }
  return src.replace(find, replacement);
};

if (!existsSync(join(ROOT, 'dist/a11ykit.esm.js'))) {
  console.error(`
  dist/a11ykit.esm.js is missing.

  The site serves the built bundle, not src/. Run:

    npm run build:only
`);
  process.exit(1);
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

for (const rel of BUNDLE_FILES) {
  const dest = join(OUT, rel);
  await mkdir(dirname(dest), { recursive: true });
  await copyFile(join(ROOT, rel), dest);
}

// The page reads `.version` and nothing else. Publishing the real manifest
// would put scripts, devDependencies and the author's address on a static host
// for no reason, so emit only the two fields that are actually consumed.
const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));
await writeFile(
  join(OUT, 'package.json'),
  `${JSON.stringify({ name: pkg.name, version: pkg.version }, null, 2)}\n`
);

await cp(join(ROOT, 'site'), OUT, { recursive: true });
const home = await readFile(join(ROOT, 'site/index.html'), 'utf8');
await writeFile(
  join(OUT, 'index.html'),
  replaceOnce(home, '{{VERSION}}', pkg.version, 'home page version', 'site/index.html')
);

let harness = await readFile(join(ROOT, 'test-manual/index.html'), 'utf8');

// "run npm run build:only first" is advice for someone who has cloned the
// repo. On a deployed build the bundle is already there, and the instruction
// reads as a prerequisite the visitor has failed to meet.
harness = replaceOnce(
  harness,
  `    Manual verification of behavior the jsdom suite cannot observe. Loads
    <code>../dist/a11ykit.esm.js</code> — the artifact that ships, so run
    <code>npm run build:only</code> first.`,
  `    Manual verification of behavior the jsdom suite cannot observe. Runs against
    <code>a11ykit.esm.js</code> version ${pkg.version} — the artifact that ships,
    not a build made for this page.`,
  'header subtitle'
);

if (!INCLUDE_RESEARCH_RIG) {
  harness = replaceOnce(
    harness,
    `  The <a href="./announce-init.html">live region initialization rig</a> isolates that one
  question — why the first <code>announce()</code> is silent, and which fix works on your
  screen reader. Use it instead of this page for that.`,
    `  The <a href="${RIG_SOURCE}" rel="noopener">live region initialization rig</a> isolates
  that one question — why the first <code>announce()</code> is silent. It is a research
  instrument rather than a test, so it is not deployed here: clone the repo and run
  <code>npm run test:manual</code> to use it.`,
    'research rig link'
  );
}

await mkdir(join(OUT, 'test-manual'), { recursive: true });
await writeFile(join(OUT, 'test-manual/index.html'), harness);

// The burst rig is published, unlike the initialization rig: the question it
// asks — how to deliver announcements that land close together — is still
// open, and results from pairings nobody here owns are what it needs. Like the
// harness it is self-contained, so it goes out unchanged.
await copyFile(
  join(ROOT, 'test-manual/announce-burst.html'),
  join(OUT, 'test-manual/announce-burst.html')
);

if (INCLUDE_RESEARCH_RIG) {
  await copyFile(
    join(ROOT, 'test-manual/announce-init.html'),
    join(OUT, 'test-manual/announce-init.html')
  );
}

console.log(`
  Site assembled into public/

    public/index.html               home page, served at /
    public/test-manual/index.html   served at /test-manual/
    public/dist/a11ykit.esm.js      a11ykit ${pkg.version}
    public/package.json             version field only
    public/test-manual/announce-burst.html
${INCLUDE_RESEARCH_RIG ? '    public/test-manual/announce-init.html\n' : ''}`);
