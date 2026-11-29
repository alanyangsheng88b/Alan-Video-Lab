import {writeFile} from 'node:fs/promises';
import {ganCinemaProject} from '../src/gan-cinema.mjs';
if(!process.argv[2])throw Error('Usage: node server/gan-cinema-project.mjs output.json');
await writeFile(process.argv[2],JSON.stringify(ganCinemaProject(),null,2),{flag:'wx'});
