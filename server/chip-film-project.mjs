import {writeFile} from 'node:fs/promises';
import {chipFilmProject} from '../src/chip-film.mjs';
if(!process.argv[2])throw Error('Usage: node server/chip-film-project.mjs output.json');
await writeFile(process.argv[2],JSON.stringify(chipFilmProject(),null,2),{flag:'wx'});
