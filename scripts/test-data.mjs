import { readFile } from 'node:fs/promises';
import { checkData } from './check-data.mjs';

const data = JSON.parse(await readFile('data/releases.json', 'utf8'));
const { failures, notes } = checkData(data);
for (const note of notes) console.log(`Note: ${note}`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`OK: ${data.releaseCount} releases, latest ${data.latest.tag}`);
