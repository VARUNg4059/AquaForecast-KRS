import { writeFile } from 'node:fs/promises';
import { history } from '../../lib/model.mjs';

// The destination is fixed inside the demo folder. No credentials or database connection are used.
const records = history();
const fields = Object.keys(records[0]);
const csv=[fields.join(','), ...records.map(row=>fields.map(key=>row[key]).join(','))].join('\n')+'\n';
await writeFile(new URL('./monthly.csv',import.meta.url),csv);
console.log('Restored '+records.length+' synthetic monthly records in data/demo/monthly.csv');
