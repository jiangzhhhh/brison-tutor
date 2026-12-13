const { readFileSync, readdirSync, writeFileSync } = require('node:fs');
const { join, relative } = require('node:path');

const [site, commit] = process.argv.slice(2);
if (!site || !/^[0-9a-f]{40}$/.test(commit ?? '')) {
  throw new Error('用法：node tools/stamp-page-version.cjs <发布目录副本> <完整提交 SHA>');
}

const placeholder = '<code data-page-version>本地预览</code>';
const version = commit.slice(0, 12);
const marker = `<code data-page-version="${commit}" title="${commit}">${version}</code>`;
const pages = readdirSync(site, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name.endsWith('.html'));
if (!pages.length) throw new Error('发布目录中没有 HTML 页面。');

for (const page of pages) {
  const path = join(page.parentPath, page.name);
  const html = readFileSync(path, 'utf8');
  const parts = html.split(placeholder);
  if (parts.length !== 2) throw new Error(`${relative(site, path)} 必须包含一个版本号占位。`);
  writeFileSync(path, parts.join(marker));
}

console.log(`已为 ${pages.length} 个页面写入版本 ${version}。`);
