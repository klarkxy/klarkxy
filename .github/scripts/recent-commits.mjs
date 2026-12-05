// 抓取本人在公开仓库里的最近提交，写进 README.md 的两个标记之间，并顺带刷新 Hero 与 Bento 卡片星标。
// 由 .github/workflows/profile.yml 每天跑一次；本地想试：
//   GITHUB_TOKEN=$(gh auth token) node .github/scripts/recent-commits.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { refreshCards } from './refresh-cards.mjs';

const OWNER = process.env.GITHUB_REPOSITORY_OWNER || 'klarkxy';
const TOKEN = process.env.GITHUB_TOKEN;
const FILE = process.argv[2] || 'README.md';
const COUNT = 5;      // 显示几条
const MAX_MSG = 60;   // 每条消息最多多少字符
const START = '<!-- RECENT:START -->';
const END = '<!-- RECENT:END -->';
const FENCE = String.fromCharCode(96, 96, 96);
const BT = String.fromCharCode(96);

if (!TOKEN) throw new Error('缺少 GITHUB_TOKEN');

async function api(path) {
  const res = await fetch('https://api.github.com' + path, {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: 'Bearer ' + TOKEN,
      'x-github-api-version': '2022-11-28',
      'user-agent': 'klarkxy-profile-recent-commits',
    },
  });
  if (!res.ok) throw new Error('GitHub API ' + res.status + '：' + path);
  return res.json();
}

// 只取本人名下、非私有的仓库，fork 也跳过：README 是公开页面，不把私有仓库名写进去
const repos = await api('/users/' + OWNER + '/repos?per_page=100&type=owner');
const owned = new Set(repos.filter((r) => !r.private && !r.fork).map((r) => r.name));

const search = await api(
  '/search/commits?q=' + encodeURIComponent('author:' + OWNER) +
  '&sort=committer-date&order=desc&per_page=50'
);

const commits = [];
for (const item of search.items) {
  const repo = item.repository.name;
  if (!owned.has(repo)) continue;
  const msg = item.commit.message.split('\n')[0].trim();
  if (/^merge (pull request|branch|remote-tracking)/i.test(msg)) continue;
  commits.push({ sha: item.sha.slice(0, 7), repo, msg });
  if (commits.length === COUNT) break;
}

const clean = (s) =>
  s.replaceAll(BT, "'").replaceAll('<!--', '<! --').replaceAll('-->', '-- >').replace(/\s+/g, ' ').trim();
const cut = (s, n) => {
  const chars = [...s];
  return chars.length > n ? chars.slice(0, n - 1).join('').trimEnd() + '…' : s;
};
const repoWidth = Math.max(0, ...commits.map((c) => c.repo.length));

const lines = commits.length
  ? commits.map((c) => c.sha + '  ' + c.repo.padEnd(repoWidth) + '  ' + cut(clean(c.msg), MAX_MSG))
  : ['（最近没有公开提交）'];

const block = [
  START,
  '<!-- 下面这段由 .github/workflows/profile.yml 每天自动更新，手动改会被覆盖 -->',
  FENCE + 'text',
  ...lines,
  FENCE,
  END,
].join('\n');

const readme = readFileSync(FILE, 'utf8');
const a = readme.indexOf(START);
const b = readme.indexOf(END);
if (a === -1 || b === -1 || b < a) throw new Error('README 里找不到 ' + START + ' / ' + END);

const next = readme.slice(0, a) + block + readme.slice(b + END.length);
if (next !== readme) {
  writeFileSync(FILE, next);
  console.log('已更新 ' + commits.length + ' 条提交');
} else {
  console.log('最近提交没有变化');
}

// 联动刷新 Hero KPI 与 6 张 Bento 卡片星标
await refreshCards({ owner: OWNER, token: TOKEN });
