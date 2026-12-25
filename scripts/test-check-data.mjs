// Regression test for the 2026-12-10 refresh failure: the last stable release
// rated "high" left the three-month window, the check read that as a broken
// classifier, and the job stopped before it could commit the new data.
import { checkData } from './check-data.mjs';

const labels = ['security', 'platform', 'relevant', 'quality'];
const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); };

function release(n, publishedAt, importance, filterLabels) {
  return { tag: `v${n}`, url: `https://github.com/example/example/releases/tag/v${n}`, publishedAt, prerelease: false, items: [], summary: { importance, filterLabels } };
}

// Three recent releases inside the window and three older ones outside it.
function sample({ recent, older }) {
  const releases = [
    ...[6, 5, 4].map(n => release(n, `2026-12-0${n}T00:00:00Z`, ...recent)),
    ...[3, 2, 1].map(n => release(n, `2026-05-0${n}T00:00:00Z`, ...older)),
  ];
  return { releaseCount: releases.length, latest: { tag: releases[0].tag }, defaults: { since: '2026-09-06T00:00:00Z' }, releases };
}

const quiet = checkData(sample({ recent: ['routine', []], older: ['high', labels] }));
check(quiet.failures.length === 0, `quiet window must not stop the refresh: ${quiet.failures.join('; ')}`);
check(quiet.notes.length === 5, `quiet window should be reported once per filter: ${quiet.notes.join('; ')}`);

const busy = checkData(sample({ recent: ['high', labels], older: ['routine', []] }));
check(busy.failures.length === 0, `busy window must not stop the refresh: ${busy.failures.join('; ')}`);

// A classifier that rates everything, or nothing, is still a failure.
const none = checkData(sample({ recent: ['routine', []], older: ['routine', []] }));
check(none.failures.length === 5, `never-matching classifier passed: ${none.failures.join('; ')}`);
const all = checkData(sample({ recent: ['high', labels], older: ['high', labels] }));
check(all.failures.length === 5, `always-matching classifier passed: ${all.failures.join('; ')}`);

// Broken data is still a failure.
const broken = sample({ recent: ['routine', []], older: ['high', labels] });
broken.releaseCount = 5;
check(checkData(broken).failures.includes('releaseCount mismatch'), 'releaseCount mismatch passed');

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('OK: data rules accept a quiet window and still reject a broken classifier');
