// Regression test for the 2026-12-10 refresh failure: the last stable release
// rated "high" left the three-month window, the check read that as a broken
// classifier, and the job stopped before it could commit the new data. One
// quiet filter must not stop the refresh again, but a classifier that has
// stopped telling recent releases apart must, even while old releases still
// carry its ratings.
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkData } from './check-data.mjs';

const labels = ['security', 'platform', 'relevant', 'quality'];
const routine = ['routine', []];
const high = ['high', labels];
const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); };

function release(n, publishedAt, [importance, filterLabels]) {
  return { tag: `v${n}`, url: `https://github.com/example/example/releases/tag/v${n}`, publishedAt, prerelease: false, items: [], summary: { importance, filterLabels } };
}

// Three recent releases inside the window and three older ones outside it.
function sample({ recent, older }) {
  const releases = [
    ...[6, 5, 4].map((n, i) => release(n, `2026-12-0${n}T00:00:00Z`, recent[i])),
    ...[3, 2, 1].map((n, i) => release(n, `2026-05-0${n}T00:00:00Z`, older[i])),
  ];
  return { releaseCount: releases.length, latest: { tag: releases[0].tag }, defaults: { since: '2026-09-06T00:00:00Z' }, releases };
}

// The 2026-12-10 case: nothing rated high lately, but the chips still work.
const quietData = sample({ recent: [['medium', labels], routine, routine], older: [high, high, high] });
const quiet = checkData(quietData);
check(quiet.failures.length === 0, `one quiet filter must not stop the refresh: ${quiet.failures.join('; ')}`);
check(quiet.notes.length === 1 && quiet.notes[0].includes('importance filter matches 0/3'), `one quiet filter should give one note: ${quiet.notes.join('; ')}`);

// No filter tells recent releases apart: old ratings must not hide that.
for (const [name, recent] of [['nothing', routine], ['everything', high]]) {
  const older = recent === routine ? high : routine;
  const dead = checkData(sample({ recent: [recent, recent, recent], older: [older, older, older] }));
  check(dead.failures.length === 1 && dead.failures[0].includes('default window'), `window where the filters match ${name} passed: ${dead.failures.join('; ')}`);
}

// A classifier that rates everything, or nothing, in the whole history fails.
for (const [name, rating] of [['never', routine], ['always', high]]) {
  const dead = checkData(sample({ recent: [rating, rating, rating], older: [rating, rating, rating] }));
  check(dead.failures.filter(f => f.includes('across stable releases')).length === 5, `${name}-matching classifier passed: ${dead.failures.join('; ')}`);
}

// Broken data is still a failure.
const broken = { ...quietData, releaseCount: 5 };
check(checkData(broken).failures.includes('releaseCount mismatch'), 'releaseCount mismatch passed');

// On GitHub Actions a note is a warning on the run page, not only a log line.
const dir = await mkdtemp(join(tmpdir(), 'openclaw-check-'));
try {
  await mkdir(join(dir, 'data'));
  await writeFile(join(dir, 'data/releases.json'), JSON.stringify(quietData));
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('./test-data.mjs', import.meta.url))], { cwd: dir, encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: 'true' } });
  check(run.status === 0, `quiet window stopped test-data.mjs: ${run.stderr}`);
  check(/^::warning::importance filter matches 0\/3/m.test(run.stdout), `quiet filter gave no Actions warning: ${run.stdout}`);
} finally {
  await rm(dir, { recursive: true });
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('OK: data rules accept one quiet filter and reject a classifier that stopped working');
