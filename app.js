'use strict';

// ---- 地形データ ---------------------------------------------------------
// 各問題は標高を返す関数 h(x, y) で地形を表す。x, y は 0〜1（y は下が南）。
// 等高線はこの関数から描くので、形が地形として正しくなる。

const EXPLANATIONS = {
  '尾根': '等高線が低い方（数字が小さい方）へ張り出しているのが尾根です。張り出しの先端を結んだ線が尾根筋になります。',
  '谷': '等高線が高い方（数字が大きい方）へ食い込んでいるのが谷（沢）です。雨水が集まる場所で、下りで迷い込みやすい地形です。',
  'ピーク': '閉じた等高線が同心円のように重なり、内側ほど高くなっているのがピーク（山頂）です。',
  '鞍部': '2つの高まりにはさまれた低い所が鞍部（コル）です。左右の高まりに向かって登り、その間を横切る方向には下っています。',
};

function gauss(dx, dy, sx, sy) {
  return Math.exp(-(dx * dx) / (2 * sx * sx) - (dy * dy) / (2 * sy * sy));
}

// 斜面の上に尾根（sign=+1）または谷（sign=-1）を置いた地形
function slopeFeature({ cx, cy, angle, sign, base }) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle); // (dx, dy) は下り方向
  const h = (x, y) => {
    const s = (x - cx) * dx + (y - cy) * dy;
    const t = (x - cx) * -dy + (y - cy) * dx + 0.02 * Math.sin(4 * s);
    return base - 200 * s + sign * 60 * gauss(t, 0, 0.13, 1);
  };
  // 標高の数字は、地形の脇を斜面に沿って並べる
  const ox = cx + -dy * 0.33;
  const oy = cy + dx * 0.33;
  const labelPaths = [[[ox - dx * 0.8, oy - dy * 0.8], [ox + dx * 0.8, oy + dy * 0.8]]];
  return { h, marker: [cx, cy], labelPaths };
}

// 線分 a→b 上で最も低い点（2つの山の間の鞍部を探すのに使う）
function lowestAlong(h, a, b) {
  let best = a;
  let bestH = Infinity;
  for (let i = 0; i <= 200; i++) {
    const t = i / 200;
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const v = h(p[0], p[1]);
    if (v < bestH) { bestH = v; best = p; }
  }
  return best;
}

const PROBLEMS = [
  {
    answer: 'ピーク',
    ...(() => {
      const h = (x, y) => 300 + 180 * gauss(x - 0.5, y - 0.5, 0.18, 0.18);
      return { h, marker: [0.5, 0.5], labelPaths: [[[0.5, 0.5], [0.98, 0.5]]] };
    })(),
  },
  {
    answer: 'ピーク',
    ...(() => {
      const c = Math.cos(0.6), s = Math.sin(0.6);
      const h = (x, y) => {
        const u = (x - 0.45) * c + (y - 0.52) * s;
        const v = -(x - 0.45) * s + (y - 0.52) * c;
        return 500 + 150 * gauss(u, v, 0.26, 0.12) + 30 * gauss(x - 0.8, y - 0.25, 0.1, 0.1);
      };
      return { h, marker: [0.45, 0.52], labelPaths: [[[0.45, 0.52], [0.05, 0.95]], [[0.45, 0.52], [0.45, 0.02]]] };
    })(),
  },
  {
    answer: '鞍部',
    ...(() => {
      const h = (x, y) => 300 + 150 * gauss(x - 0.22, y - 0.5, 0.15, 0.15) + 150 * gauss(x - 0.78, y - 0.5, 0.15, 0.15);
      return { h, marker: [0.5, 0.5], labelPaths: [[[0.5, 0.5], [0.22, 0.5]], [[0.5, 0.5], [0.5, 0.98]]] };
    })(),
  },
  {
    answer: '鞍部',
    ...(() => {
      const p1 = [0.28, 0.28], p2 = [0.74, 0.72];
      const h = (x, y) => 700 + 160 * gauss(x - p1[0], y - p1[1], 0.16, 0.16) + 120 * gauss(x - p2[0], y - p2[1], 0.15, 0.15);
      const m = lowestAlong(h, p1, p2);
      return { h, marker: m, labelPaths: [[m, p1], [m, [0.95, 0.05]]] };
    })(),
  },
  { answer: '尾根', ...slopeFeature({ cx: 0.5, cy: 0.5, angle: Math.PI / 2, sign: 1, base: 450 }) },
  { answer: '尾根', ...slopeFeature({ cx: 0.5, cy: 0.5, angle: -Math.PI / 4, sign: 1, base: 850 }) },
  { answer: '谷', ...slopeFeature({ cx: 0.5, cy: 0.5, angle: Math.PI, sign: -1, base: 620 }) },
  { answer: '谷', ...slopeFeature({ cx: 0.5, cy: 0.5, angle: Math.PI * 0.75, sign: -1, base: 1240 }) },
];

// ---- 等高線の描画 -------------------------------------------------------

const SVG_NS = 'http://www.w3.org/2000/svg';
const GRID = 100;       // 格子の分割数
const SIZE = 300;       // SVG の座標系の大きさ
const INTERVAL = 10;    // 主曲線の間隔（m）
const MAJOR = 50;       // 計曲線の間隔（m）

function svgEl(name, attrs) {
  const el = document.createElementNS(SVG_NS, name);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
}

function fmt(v) {
  return (v * SIZE).toFixed(1);
}

// マーチングスクエア法で、ある標高の等高線を線分の集まりとして求める
function contourPath(vals, level) {
  const n = GRID;
  const at = (i, j) => vals[j * (n + 1) + i];
  let d = '';
  const seg = (a, b) => { d += `M${fmt(a[0])} ${fmt(a[1])}L${fmt(b[0])} ${fmt(b[1])}`; };

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const tl = at(i, j), tr = at(i + 1, j), br = at(i + 1, j + 1), bl = at(i, j + 1);
      const up = [tl >= level, tr >= level, br >= level, bl >= level];
      if (up[0] === up[1] && up[1] === up[2] && up[2] === up[3]) continue;

      const x0 = i / n, y0 = j / n, step = 1 / n;
      const lerp = (v1, v2) => (level - v1) / (v2 - v1);
      const top = up[0] !== up[1] ? [x0 + lerp(tl, tr) * step, y0] : null;
      const right = up[1] !== up[2] ? [x0 + step, y0 + lerp(tr, br) * step] : null;
      const bottom = up[3] !== up[2] ? [x0 + lerp(bl, br) * step, y0 + step] : null;
      const left = up[0] !== up[3] ? [x0, y0 + lerp(tl, bl) * step] : null;

      const pts = [top, right, bottom, left].filter(Boolean);
      if (pts.length === 2) {
        seg(pts[0], pts[1]);
      } else {
        // 4点交差するあいまいなマス：中心の標高で結び方を決める
        const center = (tl + tr + br + bl) / 4 >= level;
        if (center === up[0]) { seg(top, right); seg(bottom, left); }
        else { seg(top, left); seg(right, bottom); }
      }
    }
  }
  return d;
}

// 計曲線の標高の数字を、指定した線に沿って置く
function placeLabels(h, labelPaths, marker) {
  const labels = [];
  const used = new Set();
  for (const [a, b] of labelPaths) {
    const samples = 300;
    let prev = h(a[0], a[1]);
    for (let k = 1; k <= samples; k++) {
      const t = k / samples;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      if (x < 0.05 || x > 0.95 || y < 0.05 || y > 0.95) { prev = h(x, y); continue; }
      const v = h(x, y);
      const lo = Math.min(prev, v), hi = Math.max(prev, v);
      const level = Math.ceil(lo / MAJOR) * MAJOR;
      if (level <= hi && level > lo && !used.has(level)) {
        const near = Math.hypot(x - marker[0], y - marker[1]) < 0.07;
        const crowded = labels.some((l) => Math.hypot(l.x - x, l.y - y) < 0.08);
        if (!near && !crowded) {
          used.add(level);
          labels.push({ x, y, text: String(level) });
        }
      }
      prev = v;
    }
  }
  return labels;
}

function drawMap(problem) {
  const vals = new Float64Array((GRID + 1) * (GRID + 1));
  let min = Infinity, max = -Infinity;
  for (let j = 0; j <= GRID; j++) {
    for (let i = 0; i <= GRID; i++) {
      const v = problem.h(i / GRID, j / GRID);
      vals[j * (GRID + 1) + i] = v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }

  const svg = svgEl('svg', {
    viewBox: `0 0 ${SIZE} ${SIZE}`,
    role: 'img',
    'aria-label': '等高線の地図。● の地点の地形を答えてください。',
  });
  svg.appendChild(svgEl('rect', { class: 'paper', x: 0, y: 0, width: SIZE, height: SIZE }));

  let minor = '', major = '';
  for (let level = Math.ceil(min / INTERVAL) * INTERVAL; level <= max; level += INTERVAL) {
    const d = contourPath(vals, level);
    if (level % MAJOR === 0) major += d; else minor += d;
  }
  svg.appendChild(svgEl('path', { class: 'contour', d: minor }));
  svg.appendChild(svgEl('path', { class: 'contour major', d: major }));

  for (const l of placeLabels(problem.h, problem.labelPaths, problem.marker)) {
    const text = svgEl('text', { class: 'elev', x: fmt(l.x), y: fmt(l.y) });
    text.textContent = l.text;
    svg.appendChild(text);
  }

  // 北の印
  const north = svgEl('g', { class: 'north', transform: `translate(${SIZE - 22} 30)` });
  north.appendChild(svgEl('path', { d: 'M0 -18 L6 0 L0 -4 L-6 0 Z' }));
  const n = svgEl('text', { x: 0, y: 14 });
  n.textContent = 'N';
  north.appendChild(n);
  svg.appendChild(north);

  svg.appendChild(svgEl('circle', {
    class: 'marker', cx: fmt(problem.marker[0]), cy: fmt(problem.marker[1]), r: 6,
  }));
  svg.appendChild(svgEl('rect', { class: 'frame', x: 0.5, y: 0.5, width: SIZE - 1, height: SIZE - 1 }));
  return svg;
}

// ---- クイズの進行 -------------------------------------------------------

const $ = (id) => document.getElementById(id);
const state = { order: [], index: 0, score: 0 };

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function render() {
  const problem = PROBLEMS[state.order[state.index]];
  $('progress').textContent = `第${state.index + 1}問 / 全${state.order.length}問`;
  $('map').replaceChildren(drawMap(problem));
  for (const btn of document.querySelectorAll('.choice')) {
    btn.disabled = false;
    btn.classList.remove('correct', 'wrong');
  }
  $('feedback').hidden = true;
}

function answer(choice) {
  const problem = PROBLEMS[state.order[state.index]];
  const ok = choice === problem.answer;
  if (ok) state.score++;

  for (const btn of document.querySelectorAll('.choice')) {
    btn.disabled = true;
    if (btn.dataset.choice === problem.answer) btn.classList.add('correct');
    else if (btn.dataset.choice === choice) btn.classList.add('wrong');
  }

  const result = $('result');
  result.className = ok ? 'ok' : 'ng';
  result.textContent = ok ? '正解！' : `不正解…　正解は「${problem.answer}」`;
  $('explanation').textContent = EXPLANATIONS[problem.answer];
  $('next').textContent = state.index + 1 < state.order.length ? '次の問題へ' : '結果を見る';
  $('feedback').hidden = false;
  $('next').focus();
}

function next() {
  state.index++;
  if (state.index < state.order.length) {
    render();
    $('quiz').scrollIntoView({ block: 'start' });
    return;
  }
  $('quiz').hidden = true;
  $('progress').textContent = '結果';
  $('score').textContent = `${state.order.length}問中 ${state.score}問 正解`;
  $('finish').hidden = false;
  $('restart').focus();
}

function restart() {
  state.order = shuffle(PROBLEMS.map((_, i) => i));
  state.index = 0;
  state.score = 0;
  $('finish').hidden = true;
  $('quiz').hidden = false;
  render();
}

for (const btn of document.querySelectorAll('.choice')) {
  btn.addEventListener('click', () => answer(btn.dataset.choice));
}
$('next').addEventListener('click', next);
$('restart').addEventListener('click', restart);
restart();
