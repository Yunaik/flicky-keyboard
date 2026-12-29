import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { DEMOS } from '../demos/functions';
import { END, START, videoOf, withTables } from '../demos/table';

const ROOT = join(import.meta.dirname, '..');
const DOCS = join(ROOT, 'docs');
const PAGES = ['README.md', 'CONTRIBUTING.md', 'SECURITY.md', ...readdirSync(DOCS).filter((name) => name.endsWith('.md')).map((name) => `docs/${name}`)];

test('the page of functions lists every function', () => {
  const page = readFileSync(join(DOCS, 'functions.md'), 'utf8');
  assert.equal(withTables(page), page, 'run npm run functions');
});

test('the tables replace only what is between their marks, and a page without them is refused', () => {
  const tables = withTables(`${START}${END}`);
  assert.equal(withTables(`before ${START} old ${END} after`), `before ${tables} after`);
  for (const page of ['', START, END, `${END}${START}`]) assert.throws(() => withTables(page), /no place/);
});

test('every function has a video, and every video a function', () => {
  const videos = readdirSync(join(DOCS, 'functions')).map((name) => `functions/${name}`);
  assert.deepEqual(videos.sort(), DEMOS.map(videoOf).sort());
  for (const video of videos) assert.ok(statSync(join(DOCS, video)).size > 5000, video);
});

for (const page of PAGES) {
  test(`${page}: every link to a file leads to one`, () => {
    const text = readFileSync(join(ROOT, page), 'utf8');
    const links = [...text.matchAll(/(?:\]\(|src="|href=")([^)"#\s]+)/g)].map(([, link]) => link).filter((link) => !link.startsWith('http'));
    assert.deepEqual(links.filter((link) => !existsSync(join(ROOT, page, '..', link))), []);
  });
}
