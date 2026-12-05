// 抓取精选项目与账号的实时星标/活跃仓数，更新 assets/cards/*.svg 与 assets/hero.svg。
// 由 .github/scripts/recent-commits.mjs 在每日 profile.yml 工作流中联动执行；也可单独运行：
//   GITHUB_TOKEN=$(gh auth token) node .github/scripts/refresh-cards.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CARDS = [
  { repo: 'Fei-Craft/DS-Bot', file: 'assets/cards/ds-bot.svg', coMaintained: true },
  { repo: 'Fei-Craft/real-api-pricing', file: 'assets/cards/real-api-pricing.svg', coMaintained: true },
  { repo: 'Fei-Craft/Agent-Bridge', file: 'assets/cards/agent-bridge.svg', coMaintained: true },
  { repo: 'klarkxy/dsh-plugins', file: 'assets/cards/dsh-plugins.svg' },
  { repo: 'klarkxy/ds-dot', file: 'assets/cards/ds-dot.svg' },
  { repo: 'klarkxy/margo', file: 'assets/cards/margo.svg', allowNewLabel: true },
];

const IGNORED_REPOS = new Set(['klarkxy', 'klarkxy.github.io', 'dot-test']);

function formatStars(n, allowNewLabel = false) {
  if (allowNewLabel && n === 0) return 'New';
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(n);
}

function formatTotalStars(n) {
  if (n >= 1000) return (Math.floor(n / 100) / 10).toFixed(1).replace(/\.0$/, '') + 'k+';
  return String(n);
}

function replaceOnce(text, regex, replacement, label) {
  if (!regex.test(text)) throw new Error('未匹配到目标占位：' + label);
  return text.replace(regex, replacement);
}

export async function refreshCards({
  owner = process.env.GITHUB_REPOSITORY_OWNER || 'klarkxy',
  token = process.env.GITHUB_TOKEN,
} = {}) {
  async function api(path) {
    const headers = {
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'klarkxy-profile-refresh-cards',
    };
    if (token) headers.authorization = 'Bearer ' + token;
    const res = await fetch('https://api.github.com' + path, { headers });
    if (!res.ok) throw new Error('GitHub API ' + res.status + '：' + path);
    return res.json();
  }

  let coMaintainedStars = 0;
  let changedCount = 0;

  for (const card of CARDS) {
    const data = await api('/repos/' + card.repo);
    const stars = Number(data.stargazers_count || 0);
    if (card.coMaintained) coMaintainedStars += stars;

    const prev = readFileSync(card.file, 'utf8');
    const next = replaceOnce(
      prev,
      /(>★ )[^<]*(<\/text>)/,
      `$1${formatStars(stars, card.allowNewLabel)}$2`,
      card.file
    );
    if (next !== prev) {
      writeFileSync(card.file, next);
      changedCount++;
    }
  }

  // 统计本人公开、非 fork、非归档的实际活跃项目数
  const repos = await api('/users/' + owner + '/repos?per_page=100&type=owner');
  const activeCount = repos.filter(
    (r) => !r.private && !r.fork && !r.archived && !IGNORED_REPOS.has(r.name.toLowerCase())
  ).length;

  const heroPath = 'assets/hero.svg';
  const prevHero = readFileSync(heroPath, 'utf8');
  let nextHero = replaceOnce(
    prevHero,
    /(fill="#e06c9f"[^>]*>★ )[^<]*(<\/text>)/,
    `$1${formatTotalStars(coMaintainedStars)}$2`,
    'hero.svg co-maintained stars'
  );
  nextHero = replaceOnce(
    nextHero,
    /(fill="#3fb950"[^>]*>)\d+( Active<\/text>)/,
    `$1${activeCount}$2`,
    'hero.svg active repos'
  );

  if (nextHero !== prevHero) {
    writeFileSync(heroPath, nextHero);
    changedCount++;
  }

  console.log(`卡片刷新完成：更新 ${changedCount} 个 SVG（Fei-Craft 总星标 ${coMaintainedStars}，活跃个人仓 ${activeCount}）`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await refreshCards();
}
