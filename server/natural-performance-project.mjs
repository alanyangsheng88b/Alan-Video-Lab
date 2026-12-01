import {writeFile} from 'node:fs/promises';
import {naturalPerformanceProject} from '../src/natural-performance.mjs';
if(!process.argv[2])throw Error('Usage: node server/natural-performance-project.mjs output.json');
await writeFile(process.argv[2],JSON.stringify(naturalPerformanceProject(),null,2),{flag:'wx'});
