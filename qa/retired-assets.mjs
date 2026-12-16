import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const manifest=JSON.parse(fs.readFileSync(new URL('./retired-fixtures/sha256.json',import.meta.url)));
export const isRetired = key => Object.hasOwn(manifest,key);
export function fixture(key) {
  assert(isRetired(key));
  const file = new URL('./retired-fixtures/'+key, import.meta.url);
  assert(!fs.existsSync(new URL('../site/'+key,import.meta.url)),key+' must remain offline');
  assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),manifest[key]);
  return file;
}
