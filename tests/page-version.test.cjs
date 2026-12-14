const test = require('node:test');
const assert = require('node:assert/strict');
const { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');

test('发布副本的每个 HTML 页面都能写入唯一的提交版本，包括跳转页', t => {
  const site = mkdtempSync(join(tmpdir(), 'brison-pages-'));
  t.after(() => rmSync(site, { recursive: true, force: true }));
  cpSync(join(__dirname, '../dist'), site, { recursive: true });
  const sha = '1234567890abcdef'.repeat(2) + '12345678';
  execFileSync(process.execPath, [join(__dirname, '../tools/stamp-page-version.cjs'), site, sha]);
  for (const path of readdirSync(site, { recursive: true }).filter(name => name.endsWith('.html'))) {
    const html = readFileSync(join(site, path), 'utf8');
    assert.equal(html.split(`data-page-version="${sha}"`).length, 2, path);
  }
});
