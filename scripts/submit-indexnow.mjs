#!/usr/bin/env node
/**
 * Notify IndexNow about changed, published HTML pages.
 * Runs only from the production branch workflow; it never submits deleted files.
 */
import { execFileSync } from 'node:child_process';

const SITE_ROOT = 'https://zeusyxa-tech.github.io/geo-viet';
const HOST = 'zeusyxa-tech.github.io';
const KEY = '1fafe5e3047fae5502b4a3d3709aa581';
const KEY_LOCATION = `${SITE_ROOT}/${KEY}.txt`;
const ENDPOINT = 'https://api.indexnow.org/indexnow';

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function changedFiles() {
  const after = process.env.GITHUB_SHA || git(['rev-parse', 'HEAD']);
  let before = process.env.INDEXNOW_BEFORE || process.env.GITHUB_EVENT_BEFORE || '';
  if (!before || /^0+$/.test(before)) {
    try { before = git(['rev-parse', `${after}^1`]); }
    catch { before = ''; }
  }

  const output = before
    ? git(['diff', '--name-only', '--diff-filter=ACMRT', before, after, '--'])
    : git(['ls-tree', '-r', '--name-only', after]);
  return output.split(/\r?\n/).filter(Boolean);
}

function toUrl(path) {
  if (!/\.html?$/i.test(path)) return null;
  if (path === 'index.html') return `${SITE_ROOT}/`;
  if (path === 'en/index.html') return `${SITE_ROOT}/en/`;
  return `${SITE_ROOT}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

const urls = [...new Set(changedFiles().map(toUrl).filter(Boolean))];
if (urls.length === 0) {
  console.log('No changed HTML pages to submit to IndexNow.');
  process.exit(0);
}

const response = await fetch(ENDPOINT, {
  method: 'POST',
  headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({
    host: HOST,
    key: KEY,
    keyLocation: KEY_LOCATION,
    urlList: urls.slice(0, 10000)
  })
});

console.log(`IndexNow response: HTTP ${response.status}`);
console.log(`Submitted ${Math.min(urls.length, 10000)} changed HTML URL(s).`);
if (!response.ok) {
  const detail = await response.text();
  console.error(detail.slice(0, 2000));
  process.exit(1);
}
