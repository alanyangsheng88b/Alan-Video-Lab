import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
const raw = process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || '';
const commit = /^[a-f0-9]{40}$/i.test(raw) ? raw.toLowerCase() : null;
const info = { name: pkg.name, version: pkg.version, commit, builtAt: new Date().toISOString() };
writeFileSync(new URL('dist/build-info.json', root), JSON.stringify(info, null, 2) + '\n');
console.log('Build provenance:', JSON.stringify(info));
