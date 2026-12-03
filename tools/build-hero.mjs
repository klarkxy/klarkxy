// build-hero.mjs — 生成 assets/hero.svg（终端窗口 + ASCII 名字 + 打字动画）
// 用法：node build-hero.mjs [输出路径]   改文案后重新跑一遍即可
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const OUT = process.argv[2] ?? 'assets/hero.svg';

const W = 460, H = 356, PAD = 22;
const FS = 14, CW = FS * 0.6;   // 字号 / ASCII 单字符宽
const LH = 22;                   // 命令行行高
const T = 5;                     // 动画总时长（秒），所有动画共用一条时间线
const MONO = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace";

const C = {
  bg: '#0d1117', bar: '#161b22', line: '#30363d',
  dot: ['#ff5f56', '#ffbd2e', '#27c93f'],
  dim: '#7d8590', text: '#e6edf3', out: '#c9d1d9',
  green: '#3fb950', blue: '#79c0ff', purple: '#d2a8ff', bright: '#7ee787',
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const kt = (t) => (t / T).toFixed(4);
const r1 = (n) => n.toFixed(1);
const width = (s) => [...s].reduce((w, ch) => w + (ch.codePointAt(0) > 0x2e80 ? FS : CW), 0);

// ---- ASCII 名字：KLARKXY（figlet standard 风格，5 行） ----
const GLYPHS = {
  K: [' _  __', '| |/ /', "| ' / ", '| . \\ ', '|_|\\_\\'],
  L: [' _     ', '| |    ', '| |    ', '| |___ ', '|_____|'],
  A: ['    _    ', '   / \\   ', '  / _ \\  ', ' / ___ \\ ', '/_/   \\_\\'],
  R: [' _____  ', '|  __ \\ ', '| |__) |', '|  _  / ', '|_| \\_\\ '],
  X: ['__  __', '\\ \\/ /', ' \\  / ', ' /  \\ ', '/_/\\_\\'],
  Y: ['__   __', '\\ \\ / /', ' \\ V / ', '  | |  ', '  |_|  '],
};
const BANNER = [0, 1, 2, 3, 4].map((r) => 'KLARKXY'.split('').map((ch) => GLYPHS[ch][r]).join(''));
const BANNER_Y = 62, BANNER_LH = 18;
for (const [ch, rows] of Object.entries(GLYPHS)) {
  if (rows.some((r) => r.length !== rows[0].length)) throw new Error('glyph ' + ch + ' 的各行宽度不一致');
}
if (BANNER.some((r) => r.length !== BANNER[0].length)) throw new Error('ASCII 名字各行宽度不一致');

// ---- 命令行：命令逐字敲出，输出瞬间出现 ----
let clipId = 0;
function cmd(o) {
  const y = o.y, command = o.command, t0 = o.t0, cps = o.cps ?? 0.1;
  const id = 'clip' + ++clipId;
  const t1 = t0 + command.length * cps;
  const cx = PAD + 2 * CW;              // 命令文字起点（提示符之后）
  const clipW = r1(width(command) + 3);
  const promptAt = Math.max(0.02, t0 - 0.12);
  const promptAnim = o.promptAlways
    ? ''
    : '<animate attributeName="opacity" dur="' + T + 's" fill="freeze" values="0;0;1;1" keyTimes="0;' + kt(promptAt) + ';' + kt(promptAt + 0.04) + ';1"/>';
  const svg =
    '\n  <g opacity="1"><text x="' + PAD + '" y="' + y + '" fill="' + C.green + '" xml:space="preserve" style="white-space:pre">$</text>' + promptAnim + '</g>\n' +
    '  <clipPath id="' + id + '">\n' +
    '    <rect x="' + r1(cx - 1) + '" y="' + (y - 15) + '" width="' + clipW + '" height="20">\n' +
    '      <animate attributeName="width" dur="' + T + 's" fill="freeze" values="0;0;' + clipW + ';' + clipW + '" keyTimes="0;' + kt(t0) + ';' + kt(t1) + ';1"/>\n' +
    '    </rect>\n' +
    '  </clipPath>\n' +
    '  <g clip-path="url(#' + id + ')">\n' +
    '    <text x="' + r1(cx) + '" y="' + y + '" fill="' + C.text + '" xml:space="preserve" style="white-space:pre">' + esc(command) + '</text>\n' +
    '  </g>';
  return { t0, t1, x1: cx + command.length * CW, svg };
}

function cursor(o) {
  const y = o.y, t0 = o.t0, t1 = o.t1, x1 = o.x1;
  const x0 = PAD + 2 * CW;
  const vis = o.showFromStart
    ? 'values="1;1;0;0" keyTimes="0;' + kt(t1) + ';' + kt(t1 + 0.03) + ';1"'
    : 'values="0;0;1;1;0;0" keyTimes="0;' + kt(t0 - 0.03) + ';' + kt(t0) + ';' + kt(t1) + ';' + kt(t1 + 0.03) + ';1"';
  return '\n  <rect x="' + r1(x1) + '" y="' + (y - 13) + '" width="' + r1(CW) + '" height="16" fill="' + C.text + '" opacity="0">\n' +
    '    <animate attributeName="x" dur="' + T + 's" fill="freeze" values="' + r1(x0) + ';' + r1(x0) + ';' + r1(x1) + ';' + r1(x1) + '" keyTimes="0;' + kt(t0) + ';' + kt(t1) + ';1"/>\n' +
    '    <animate attributeName="opacity" dur="' + T + 's" fill="freeze" ' + vis + '/>\n' +
    '  </rect>';
}

function out(o) {
  const y = o.y, at = o.at;
  const body = o.segments.map(function (s) {
    const text = s[0], color = s[1], x = s[2];
    return x === undefined
      ? '<tspan fill="' + color + '">' + esc(text) + '</tspan>'
      : '<tspan x="' + r1(x) + '" fill="' + color + '">' + esc(text) + '</tspan>';
  }).join('');
  return '\n  <g opacity="1"><text x="' + PAD + '" y="' + y + '" xml:space="preserve" style="white-space:pre">' + body + '</text>' +
    '<animate attributeName="opacity" dur="' + T + 's" fill="freeze" values="0;0;1;1" keyTimes="0;' + kt(at) + ';' + kt(at + 0.04) + ';1"/></g>';
}

// ---- 时间线 ----
const Y0 = 166;
const yAt = (i) => Y0 + i * LH;

const c1 = cmd({ y: yAt(0), command: 'whoami', t0: 0.35, promptAlways: true });
const c2 = cmd({ y: yAt(3), command: 'ls ~', t0: 1.7 });
const c3 = cmd({ y: yAt(5), command: 'cat motto.txt', t0: 2.75 });

const lsTokens = (function () {
  const segs = [];
  let x = PAD;
  for (const d of ['projects/', 'games/', 'mods/', 'blog/']) {
    segs.push([d, C.blue, x]);
    x += (d.length + 2) * CW;
  }
  return segs;
})();

const y8 = yAt(8);
const promptSvg =
  '\n  <g opacity="1">\n' +
  '    <text x="' + PAD + '" y="' + y8 + '" fill="' + C.green + '" xml:space="preserve" style="white-space:pre">$</text>\n' +
  '    <rect x="' + r1(PAD + 2 * CW) + '" y="' + (y8 - 13) + '" width="' + r1(CW) + '" height="16" fill="' + C.text + '">\n' +
  '      <animate attributeName="opacity" values="1;0" calcMode="discrete" dur="1.06s" repeatCount="indefinite"/>\n' +
  '    </rect>\n' +
  '    <animate attributeName="opacity" dur="' + T + 's" fill="freeze" values="0;0;1;1" keyTimes="0;' + kt(4.5) + ';' + kt(4.54) + ';1"/>\n' +
  '  </g>';

const body = [
  c1.svg, cursor({ y: yAt(0), t0: c1.t0, t1: c1.t1, x1: c1.x1, showFromStart: true }),
  out({ y: yAt(1), segments: [['klarkxy', C.bright]], at: 1.15 }),
  out({ y: yAt(2), segments: [['写 AI 代理的工具链，也做游戏 MOD', C.out]], at: 1.15 }),
  c2.svg, cursor({ y: yAt(3), t0: c2.t0, t1: c2.t1, x1: c2.x1 }),
  out({ y: yAt(4), segments: lsTokens, at: 2.2 }),
  c3.svg, cursor({ y: yAt(5), t0: c3.t0, t1: c3.t1, x1: c3.x1 }),
  out({ y: yAt(6), segments: [['Thus the grace I would had', C.purple]], at: 4.15 }),
  out({ y: yAt(7), segments: [['will always in my heart.', C.purple]], at: 4.15 }),
  promptSvg,
].join('');

const banner = BANNER.map(function (row, i) {
  return '    <text x="' + PAD + '" y="' + (BANNER_Y + i * BANNER_LH) + '" textLength="' + r1(row.length * CW) + '" lengthAdjust="spacing" xml:space="preserve" style="white-space:pre">' + esc(row) + '</text>';
}).join('\n');

const svg = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="终端窗口里的 klarkxy 自我介绍">',
  '  <title>klarkxy — 终端里的个人简介</title>',
  '  <defs>',
  '    <linearGradient id="bannerGrad" gradientUnits="userSpaceOnUse" x1="0" y1="' + (BANNER_Y - 12) + '" x2="0" y2="' + (BANNER_Y + 4 * BANNER_LH + 4) + '">',
  '      <stop offset="0" stop-color="' + C.bright + '"/>',
  '      <stop offset="1" stop-color="#58a6ff"/>',
  '    </linearGradient>',
  '    <clipPath id="win"><rect width="' + W + '" height="' + H + '" rx="12"/></clipPath>',
  '  </defs>',
  '  <g clip-path="url(#win)">',
  '    <rect width="' + W + '" height="' + H + '" fill="' + C.bg + '"/>',
  '    <rect width="' + W + '" height="32" fill="' + C.bar + '"/>',
  '    <line x1="0" y1="32.5" x2="' + W + '" y2="32.5" stroke="' + C.line + '"/>',
  '  </g>',
  '  <rect x="0.5" y="0.5" width="' + (W - 1) + '" height="' + (H - 1) + '" rx="12" fill="none" stroke="' + C.line + '"/>',
  '  <circle cx="20" cy="16" r="5.5" fill="' + C.dot[0] + '"/>',
  '  <circle cx="38" cy="16" r="5.5" fill="' + C.dot[1] + '"/>',
  '  <circle cx="56" cy="16" r="5.5" fill="' + C.dot[2] + '"/>',
  '  <text x="' + (W / 2) + '" y="20" text-anchor="middle" font-size="11" fill="' + C.dim + '" font-family="' + MONO + '">klarkxy — zsh</text>',
  '  <g font-family="' + MONO + '" font-size="' + FS + '" fill="url(#bannerGrad)">',
  banner,
  '  </g>',
  '  <g font-family="' + MONO + '" font-size="' + FS + '">' + body,
  '  </g>',
  '</svg>',
  '',
].join('\n');

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, svg);
console.log('wrote', OUT, svg.length, 'bytes');
