// Rules for data/releases.json, kept apart from test-data.mjs so they can be
// tested on made-up data. `failures` stop the refresh; `notes` are only printed.
export function checkData(data) {
  const failures = [];
  const notes = [];
  if (!data.releaseCount || data.releaseCount < 3) failures.push('expected at least 3 releases');
  if (!data.latest?.tag) failures.push('missing latest release');
  if (!Array.isArray(data.releases) || data.releases.length !== data.releaseCount) failures.push('releaseCount mismatch');
  for (const rel of data.releases.slice(0, 10)) {
    if (!rel.tag || !rel.url || !rel.publishedAt) failures.push(`release missing basics: ${rel.tag}`);
    if (!rel.summary || !rel.items) failures.push(`release missing summary/items: ${rel.tag}`);
    if (!Array.isArray(rel.summary.filterLabels)) failures.push(`release missing filterLabels: ${rel.tag}`);
  }

  const since = new Date(data.defaults.since);
  const defaultStable = data.releases.filter(r => !r.prerelease && new Date(r.publishedAt) >= since);
  if (defaultStable.length < 3) failures.push('expected at least 3 stable releases in default window');

  // Each filter is judged on the whole history, because one filter can go quiet
  // in the window while the others work. That is only a note, but not proof of
  // quiet months: the ratings use fixed item counts and keywords, so they also
  // drift when upstream changes how it writes notes. Old releases keep their
  // ratings, so the history alone cannot show that the classifier has stopped
  // working on new ones. If no filter tells recent releases apart, that fails.
  const stable = data.releases.filter(r => !r.prerelease);
  const filters = [
    ['importance filter', r => r.summary.importance === 'high'],
    ...['security', 'platform', 'relevant', 'quality'].map(label => [`${label} chip`, r => r.summary.filterLabels.includes(label)]),
  ];
  let selectiveInWindow = 0;
  for (const [name, matches] of filters) {
    const count = stable.filter(matches).length;
    if (count === 0 || count === stable.length) failures.push(`${name} is not selective across stable releases (${count}/${stable.length})`);
    const recent = defaultStable.filter(matches).length;
    if (recent === 0 || recent === defaultStable.length) notes.push(`${name} matches ${recent}/${defaultStable.length} stable releases in the default window; its rules may no longer fit upstream's notes`);
    else selectiveInWindow++;
  }
  if (selectiveInWindow === 0) failures.push(`no filter tells the ${defaultStable.length} stable releases in the default window apart; the classifier may have stopped working on recent notes`);
  return { failures, notes };
}
