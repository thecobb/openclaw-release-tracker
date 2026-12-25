import { readFile } from 'node:fs/promises';
import { checkData } from './check-data.mjs';

const data = JSON.parse(await readFile('data/releases.json', 'utf8'));
const { failures, notes } = checkData(data);
// `::warning::` puts the note on the run page in GitHub Actions.
const prefix = process.env.GITHUB_ACTIONS ? '::warning::' : 'Note: ';
for (const note of notes) console.log(prefix + note);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`OK: ${data.releaseCount} releases, latest ${data.latest.tag}`);
