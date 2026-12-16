// ============================================================
//  2018 Central Park Squirrel Census — Note Squirrel & Park Stories
//  Field notes rendered on a p5.js canvas using primitive shapes:
//  rect, ellipse, circle, triangle, arc, quad and line.
// ============================================================

const CSV_PATH = '2018_Central_Park_Squirrel_Census_-_Stories_20260929.csv';

const PAPER = '#FFFDF4';
const PAPER_EDGE = '#D8C7A2';
const INK = '#3B2F23';
const ACCENT = '#D97B29';
const ACCENT_DARK = '#B0451F';

const TOPIC_COLS = [
  { name: 'Story Topic: Squirrel Experience or Squirrel Story', label: 'Squirrel', color: '#D97B29' },
  { name: 'Story Topic: Park Experience or Census Taker Story', label: 'Park', color: '#5F8C4F' },
  { name: 'Story Topic: Dogs', label: 'Dogs', color: '#8A6238' },
  { name: 'Story Topic: Other Animals', label: 'Animals', color: '#4E7FA3' },
  { name: 'Story Topic: Accidental Poems', label: 'Poem', color: '#8A66A0' },
  { name: 'Story Topic: Squirrels Acting Odd', label: 'Odd Squirrel', color: '#C95E7F' },
  { name: 'Story Topic: Census Takers Recognized', label: 'Census Taker', color: '#3E8D86' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let table;
let stories = [];
let loadFailed = false;

let idx = 0;
let scrollY = 0;
let maxScroll = 0;
let dragging = false;
let scrubbing = false;

let M = {};
let clouds = [];
let leaves = [];
let hop = 0;
let sqX = 0, sqY = 0;

const linesCache = new Map();
const chipsCache = new Map();

// ------------------------------------------------------------
// Data
// ------------------------------------------------------------

function preload() {
  loadTable(
    CSV_PATH,
    'csv',
    'header',
    t => { table = t; },
    () => { loadFailed = true; }
  );
}

function setup() {
  createCanvas(windowWidth, windowHeight);
  if (table) buildStories();
  initWeather();
  computeMetrics();
}

function buildStories() {
  for (let i = 0; i < table.getRowCount(); i++) {
    const o = table.getRow(i).obj;
    const note = (o['Note Squirrel & Park Stories'] || '').trim();
    if (!note) continue;

    const topics = [];
    for (const t of TOPIC_COLS) {
      const v = (o[t.name] || '').trim().toLowerCase();
      if (v === 'true') topics.push({ label: t.label, color: t.color });
    }
    const other = (o['Story Topic: Other'] || '').trim();
    if (other) {
      topics.push({
        label: other.toLowerCase() === 'true' ? 'Other' : other,
        color: '#7B8794',
      });
    }

    stories.push({
      hectare: o['Hectare'] || '',
      shift: (o['Shift'] || 'AM').toUpperCase(),
      date: formatDate(o['Date'] || ''),
      note,
      topics,
    });
  }
}

function formatDate(d) {
  if (/^\d{8}$/.test(d)) {
    const m = parseInt(d.slice(0, 2), 10);
    const day = parseInt(d.slice(2, 4), 10);
    if (m >= 1 && m <= 12) return `${MONTHS[m - 1]} ${day}, ${d.slice(4)}`;
  }
  return d;
}

// ------------------------------------------------------------
// Layout & caches
// ------------------------------------------------------------

function computeMetrics() {
  const cw = constrain(min(width - 300, 620), 280, 620);
  const ch = constrain(min(height - 260, 460), 220, 460);
  M = {
    cw,
    ch,
    x: (width - cw) / 2,
    y: (height - ch) / 2 + 18,
    pad: 30,
    lineH: 25,
  };
  linesCache.clear();
  chipsCache.clear();
  scrollY = 0;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  initWeather();
  computeMetrics();
}

function getLines(i) {
  if (linesCache.has(i)) return linesCache.get(i);
  textFont('Georgia');
  textSize(17);
  const maxW = M.cw - M.pad * 2;
  const paras = stories[i].note.replace(/\r/g, '').split('\n');
  const lines = [];
  for (const p of paras) {
    const words = p.trim().split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(''); continue; }
    let cur = words[0];
    for (let k = 1; k < words.length; k++) {
      const test = cur + ' ' + words[k];
      if (textWidth(test) > maxW) { lines.push(cur); cur = words[k]; }
      else cur = test;
    }
    lines.push(cur);
  }
  const out = [];
  for (const l of lines) {
    if (l === '' && out[out.length - 1] === '') continue;
    out.push(l);
  }
  linesCache.set(i, out);
  return out;
}

function getChips(i) {
  if (chipsCache.has(i)) return chipsCache.get(i);
  textFont('Helvetica');
  textSize(11.5);
  const rowW = M.cw - M.pad * 2;
  const rows = [[]];
  let x = 0;
  for (const t of stories[i].topics) {
    let label = t.label.length > 22 ? t.label.slice(0, 21) + '…' : t.label;
    const w = textWidth(label) + 20;
    if (x + w > rowW && rows[rows.length - 1].length) { rows.push([]); x = 0; }
    rows[rows.length - 1].push({ label, color: t.color, w });
    x += w + 8;
  }
  const out = rows.slice(0, 2);
  chipsCache.set(i, out);
  return out;
}

// ------------------------------------------------------------
// Weather (falling leaves + clouds, all primitive shapes)
// ------------------------------------------------------------

function initWeather() {
  leaves = [];
  for (let i = 0; i < 16; i++) leaves.push(makeLeaf(true));
  clouds = [];
  for (let i = 0; i < 4; i++) {
    clouds.push({
      x: random(width),
      y: random(height * 0.06, height * 0.24),
      s: random(0.7, 1.4),
      v: random(0.08, 0.25),
    });
  }
}

function makeLeaf(anyY) {
  const cols = ['#C77B3B', '#D9A441', '#B0552F', '#8A9A5B', '#A34A2A'];
  return {
    x: random(width),
    y: anyY ? random(-height, 0) : -20,
    vy: random(0.35, 0.9),
    ph: random(TWO_PI),
    sw: random(0.4, 1.1),
    s: random(7, 12),
    rot: random(TWO_PI),
    vr: random(-0.02, 0.02),
    c: random(cols),
  };
}

// ------------------------------------------------------------
// Main draw loop
// ------------------------------------------------------------

function draw() {
  background('#22301F');
  if (loadFailed) { drawError(); return; }
  if (!stories.length) { drawLoading(); return; }
  updateCursor();
  drawScene();
  drawCard();
  drawHUD();
  drawButtons();
  if (height >= 560) drawProgress();
}

function drawLoading() {
  fill(PAPER);
  textAlign(CENTER, CENTER);
  textFont('Georgia');
  textSize(18);
  text('Loading the squirrel stories…', width / 2, height / 2);
}

function drawError() {
  noStroke();
  fill(PAPER);
  rect(width / 2 - 280, height / 2 - 130, 560, 260, 16);
  fill(INK);
  textAlign(CENTER, CENTER);
  textFont('Georgia');
  textSize(19);
  text('Could not load the stories CSV.', width / 2, height / 2 - 76);
  textSize(14);
  text('Browsers block local files — run a tiny web server instead:', width / 2, height / 2 - 26);
  textFont('Courier New');
  textSize(15);
  text('python3 -m http.server 8000', width / 2, height / 2 + 10);
  textFont('Georgia');
  textSize(14);
  text('then open http://localhost:8000', width / 2, height / 2 + 46);
}

// ------------------------------------------------------------
// Park scene — sky, sun, clouds, skyline, grass, path, trees
// ------------------------------------------------------------

function horizon() { return height * 0.58; }

function drawScene() {
  const pm = stories[idx].shift === 'PM';
  const hy = horizon();

  noStroke();
  const topC = pm ? color(247, 205, 141) : color(188, 222, 236);
  const botC = pm ? color(250, 233, 197) : color(243, 236, 210);
  const steps = 32;
  for (let i = 0; i < steps; i++) {
    fill(lerpColor(topC, botC, i / (steps - 1)));
    rect(0, (hy / steps) * i - 1, width, hy / steps + 2);
  }

  drawSun(pm);
  drawClouds();
  drawSkyline(pm, hy);

  fill(pm ? '#8FA35B' : '#83A663');
  rect(0, hy - 8, width, height - hy + 8);
  fill(pm ? '#74884C' : '#6E9154');
  rect(0, hy - 8, width, 14);

  drawPath();
  drawBushes(pm);
  drawTrees();
  drawLeaves();
}

function drawSun(pm) {
  const x = pm ? width * 0.84 : width * 0.13;
  const y = pm ? height * 0.16 : horizon() - 70;
  const r = pm ? 46 : 40;
  push();
  translate(x, y);
  rotate(frameCount * (pm ? 0.001 : 0.0016));
  stroke(pm ? 'rgba(255,190,90,0.8)' : 'rgba(255,220,140,0.9)');
  strokeWeight(3);
  for (let i = 0; i < 10; i++) {
    rotate(TWO_PI / 10);
    line(r + 10, 0, r + 24, 0);
  }
  pop();
  noStroke();
  fill(pm ? '#FFC96B' : '#FFE7A3');
  circle(x, y, r * 2);
  fill(255, 245, 220, 120);
  circle(x - r * 0.25, y - r * 0.25, r * 0.9);
}

function drawClouds() {
  noStroke();
  for (const c of clouds) {
    c.x += c.v;
    if (c.x > width + 120) c.x = -120;
    fill(255, 250);
    ellipse(c.x, c.y, 90 * c.s, 34 * c.s);
    ellipse(c.x - 34 * c.s, c.y + 8 * c.s, 60 * c.s, 26 * c.s);
    ellipse(c.x + 36 * c.s, c.y + 6 * c.s, 64 * c.s, 28 * c.s);
    ellipse(c.x + 6 * c.s, c.y - 14 * c.s, 56 * c.s, 30 * c.s);
  }
}

function drawSkyline(pm, hy) {
  noStroke();
  fill(pm ? color(151, 120, 104, 150) : color(120, 138, 148, 140));
  for (let i = 0; i < 22; i++) {
    const w = 34 + ((i * 53) % 46);
    const h = 26 + ((i * 91) % 74);
    const x = (i * 87) % (width + 60) - 30;
    rect(x, hy - h, w, h);
  }
}

function drawPath() {
  noStroke();
  const cx = width / 2;
  fill(232, 216, 176, 230);
  quad(cx - 46, horizon() - 6, cx + 46, horizon() - 6, cx + 170, height, cx - 170, height);
  fill(226, 208, 166, 160);
  quad(cx - 30, horizon() - 6, cx + 30, horizon() - 6, cx + 110, height, cx - 110, height);
}

function drawBushes(pm) {
  noStroke();
  fill(pm ? '#6F8A49' : '#688C4F');
  for (let i = 0; i < 9; i++) {
    const x = (i * 173.3) % width;
    const y = horizon() + 22 + ((i * 97) % 60);
    arc(x, y, 70, 44, PI, TWO_PI);
  }
}

function drawTrees() {
  const spots = [0.05, 0.14, 0.24, 0.38, 0.62, 0.76, 0.88, 0.96];
  for (let i = 0; i < spots.length; i++) {
    const x = width * spots[i];
    const gy = horizon() + 30 + (i % 3) * 26;
    const s = 0.8 + ((i * 37) % 40) / 100;
    drawTree(x, gy, s, i);
  }
}

function drawTree(x, gy, s, kind) {
  const trunkW = 14 * s;
  const trunkH = 64 * s;
  fill('#6B4F35');
  rect(x - trunkW / 2, gy - trunkH, trunkW, trunkH + 6);
  noStroke();
  if (kind % 2 === 0) {
    const greens = ['#5E7F45', '#6C8C4C', '#7A9A57'];
    for (let l = 0; l < 3; l++) {
      fill(greens[l]);
      const w = (86 - l * 22) * s;
      const yy = gy - trunkH - l * 30 * s;
      triangle(x - w / 2, yy, x + w / 2, yy, x, yy - 52 * s);
    }
  } else {
    const cols = ['#C77B3B', '#D9A441', '#8A9A5B', '#B0552F'];
    fill(cols[kind % cols.length]);
    circle(x, gy - trunkH - 46 * s, 74 * s);
    circle(x - 30 * s, gy - trunkH - 28 * s, 58 * s);
    circle(x + 30 * s, gy - trunkH - 28 * s, 58 * s);
    rect(x - 34 * s, gy - trunkH - 30 * s, 68 * s, 20 * s, 8);
  }
}

function drawLeaves() {
  for (const l of leaves) {
    l.y += l.vy;
    l.ph += 0.02 * l.sw;
    l.x += sin(l.ph) * 0.6;
    l.rot += l.vr;
    if (l.y > height + 20) Object.assign(l, makeLeaf(false));
    push();
    translate(l.x, l.y);
    rotate(l.rot + sin(l.ph) * 0.4);
    noStroke();
    fill(l.c);
    rect(-l.s / 2, -l.s / 3, l.s, l.s / 1.6, 3);
    pop();
  }
}

// ------------------------------------------------------------
// Story card — a paper squirrel holding the notes
// ------------------------------------------------------------

function drawCard() {
  const { x, y, cw, ch, pad, lineH } = M;
  hop *= 0.94;
  const hopY = -abs(sin(frameCount * 0.3)) * 12 * hop;

  const bl = x - 26;
  const bt = y - 22;
  const bw = cw + 56;
  const bh = ch + 44;
  const hyBase = y + ch * 0.38;
  const hx = x + cw + 40;
  const hy = hyBase + hopY;
  sqX = hx;
  sqY = hy;

  const tailC = [
    [x - 16, y + ch - 24, 46],
    [x - 48, y + ch - 82, 40],
    [x - 58, y + ch - 138, 34],
    [x - 46, y + 40, 26],
    [x - 22, y + 22, 18],
  ];

  // shadow silhouette
  noStroke();
  fill(58, 48, 30, 60);
  for (const [cx, cy, r] of tailC) circle(cx + 9, cy + 11, r * 2);
  rect(bl + 9, bt + 11, bw, bh, 44);
  circle(hx + 9, hyBase + 11, 92);

  // tail curl (behind the body)
  noStroke();
  fill(PAPER);
  for (const [cx, cy, r] of tailC) circle(cx, cy, r * 2);
  fill('#F0E4C8');
  circle(x - 50, y + ch - 86, 34);
  circle(x - 56, y + ch - 140, 26);
  circle(x - 20, y + 24, 14);

  // body + belly patch
  stroke(PAPER_EDGE);
  strokeWeight(2);
  fill(PAPER);
  rect(bl, bt, bw, bh, 44);
  noStroke();
  fill('#FBF4E2');
  rect(x + 8, y + 4, cw - 16, ch - 8, 32);

  // feet
  fill('#C99C69');
  ellipse(x + cw * 0.2, y + ch + 24, 30, 9);
  ellipse(x + cw * 0.42, y + ch + 24, 30, 9);

  // head, ears and face (bounces when you click it)
  fill(PAPER);
  stroke(PAPER_EDGE);
  strokeWeight(2);
  triangle(hx - 34, hy - 30, hx - 8, hy - 42, hx - 26, hy - 86);
  triangle(hx + 2, hy - 42, hx + 26, hy - 28, hx + 14, hy - 82);
  noStroke();
  fill('#E8D3AC');
  triangle(hx - 30, hy - 38, hx - 14, hy - 46, hx - 26, hy - 76);
  triangle(hx + 4, hy - 46, hx + 20, hy - 36, hx + 12, hy - 72);
  stroke(PAPER_EDGE);
  strokeWeight(2);
  fill(PAPER);
  circle(hx, hy, 92);
  noStroke();
  fill('#C99C69');
  ellipse(hx + 30, hy + 12, 34, 26);
  fill(201, 156, 105, 110);
  ellipse(hx + 6, hy + 16, 16, 9);
  fill(40, 30, 20);
  if (frameCount % 220 < 9) rect(hx + 12, hy - 10, 9, 2, 1);
  else {
    circle(hx + 16, hy - 10, 10);
    fill(255);
    circle(hx + 18, hy - 12, 3.5);
  }
  fill(60, 40, 28);
  circle(hx + 44, hy + 2, 9);
  fill(255);
  stroke(PAPER_EDGE);
  strokeWeight(1.5);
  rect(hx + 36, hy + 8, 7, 11, 2);
  rect(hx + 43, hy + 8, 7, 11, 2);
  noStroke();
  stroke(107, 79, 53, 160);
  strokeWeight(1.5);
  line(hx + 26, hy + 2, hx + 62, hy - 6);
  line(hx + 28, hy + 10, hx + 64, hy + 10);
  line(hx + 26, hy + 18, hx + 60, hy + 26);
  noStroke();

  if (hop > 0.35) {
    const bx = hx + 4;
    const by = hy - 108;
    fill(PAPER);
    rect(bx - 34, by - 14, 68, 28, 12);
    triangle(bx - 6, by + 13, bx + 10, by + 13, bx + 2, by + 26);
    stroke(PAPER_EDGE);
    strokeWeight(2);
    noFill();
    rect(bx - 34, by - 14, 68, 28, 12);
    noStroke();
    fill(INK);
    textAlign(CENTER, CENTER);
    textFont('Georgia');
    textSize(13);
    text('kuk kuk!', bx, by + 1);
  }

  const lines = getLines(idx);
  const chips = getChips(idx);
  const chipTop = y + ch - 18 - chips.length * 26 - 6;
  const textTop = y + pad - 6;
  const textBottom = chipTop - 10;
  const visibleH = textBottom - textTop;
  maxScroll = max(0, lines.length * lineH - visibleH);
  scrollY = constrain(scrollY, 0, maxScroll);

  textFont('Georgia');
  textSize(17);
  fill(INK);
  noStroke();
  textAlign(LEFT, TOP);
  for (let i = 0; i < lines.length; i++) {
    const ly = textTop + i * lineH - scrollY;
    if (ly < textTop - lineH || ly > textBottom) continue;
    if (lines[i]) text(lines[i], x + pad, ly);
  }

  // soft paper fades (only while there is more to scroll)
  noStroke();
  if (scrollY > 2) {
    for (let k = 0; k < 3; k++) {
      fill(251, 244, 226, 100 - k * 35);
      rect(x + 3, textTop + k * 8, cw - 6, 8);
    }
  }
  if (scrollY < maxScroll - 2) {
    for (let k = 0; k < 3; k++) {
      fill(251, 244, 226, 100 - k * 35);
      rect(x + 3, textBottom - 8 - k * 8, cw - 6, 8);
    }
  }

  // scroll arrows
  fill(122, 106, 84);
  if (scrollY > 2) triangle(x + cw / 2 - 7, y + 18, x + cw / 2 + 7, y + 18, x + cw / 2, y + 11);
  if (scrollY < maxScroll - 2) triangle(x + cw / 2 - 7, y + ch - 18, x + cw / 2 + 7, y + ch - 18, x + cw / 2, y + ch - 11);

  // topic chips
  let cy = chipTop;
  textSize(11.5);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  for (const row of chips) {
    let cx = x + pad;
    for (const c of row) {
      noStroke();
      fill(c.color);
      rect(cx, cy, c.w, 22, 11);
      fill(PAPER);
      text(c.label, cx + c.w / 2, cy + 12);
      cx += c.w + 8;
    }
    cy += 26;
  }
  textStyle(NORMAL);
}

// ------------------------------------------------------------
// HUD, buttons, progress
// ------------------------------------------------------------

function drawHUD() {
  const s = stories[idx];
  textFont('Helvetica');
  textSize(13);
  const tag = 'HECTARE ' + s.hectare;
  textStyle(BOLD);
  const tagW = textWidth(tag);
  textStyle(NORMAL);
  let rest = ` ·  ${s.shift}  ·  ${s.date}  ·  story ${idx + 1} / ${stories.length}`;
  if (width < 620) rest = ` ·  ${s.shift}  ·  ${s.date}`;
  const restW = textWidth(rest);
  const total = tagW + 26 + 14 + restW;
  const x0 = width / 2 - total / 2;
  const yy = M.y - 32;

  noStroke();
  fill('#3E4A3A');
  rect(x0, yy - 13, tagW + 26, 26, 13);
  fill('#F4EEDC');
  textStyle(BOLD);
  textAlign(LEFT, CENTER);
  text(tag, x0 + 13, yy + 1);
  textStyle(NORMAL);
  fill(INK);
  text(rest, x0 + tagW + 26 + 14, yy + 1);
}

function prevPos() {
  return { x: width / 2 - 84, y: M.y + M.ch + 50 };
}

function nextPos() {
  return { x: width / 2 + 84, y: M.y + M.ch + 50 };
}

function diePos() {
  return { x: width / 2, y: M.y + M.ch + 50 };
}

function arrowButton(x, y, dir) {
  const hov = dist(mouseX, mouseY, x, y) < 28;
  noStroke();
  fill(hov ? '#F3E7C9' : PAPER);
  stroke(PAPER_EDGE);
  strokeWeight(2);
  circle(x, y, 48);
  noStroke();
  fill(hov ? ACCENT_DARK : ACCENT);
  const s = 11;
  if (dir < 0) triangle(x + s * 0.6, y - s, x + s * 0.6, y + s, x - s * 0.8, y);
  else triangle(x - s * 0.6, y - s, x - s * 0.6, y + s, x + s * 0.8, y);
}

function drawDie() {
  const { x, y } = diePos();
  const hov = abs(mouseX - x) < 22 && abs(mouseY - y) < 22;
  push();
  translate(x, y);
  rotate(hov ? -0.12 : 0);
  stroke(PAPER_EDGE);
  strokeWeight(2);
  fill(hov ? '#F3E7C9' : PAPER);
  rect(-17, -17, 34, 34, 8);
  noStroke();
  fill(ACCENT_DARK);
  const p = 8.5;
  for (const [a, b] of [[-p, -p], [0, 0], [p, p], [-p, p], [p, -p]]) circle(a, b, 5);
  pop();
}

function drawButtons() {
  const p = prevPos();
  const q = nextPos();
  arrowButton(p.x, p.y, -1);
  arrowButton(q.x, q.y, 1);
  drawDie();
}

function progressBar() {
  const w = min(420, M.cw);
  return { x: width / 2 - w / 2, y: height - 30, w };
}

function overProgressBar() {
  if (height < 560 || !stories.length) return false;
  const b = progressBar();
  return mouseX > b.x - 12 && mouseX < b.x + b.w + 12 && mouseY > b.y - 14 && mouseY < b.y + 20;
}

function scrubTo(mx) {
  const b = progressBar();
  const i = round(constrain((mx - b.x) / b.w, 0, 1) * (stories.length - 1));
  if (i !== idx) goTo(i);
}

function drawProgress() {
  const b = progressBar();
  const f = stories.length > 1 ? idx / (stories.length - 1) : 1;
  const active = scrubbing || overProgressBar();
  noStroke();
  fill(58, 48, 30, 70);
  rect(b.x, b.y, b.w, 6, 3);
  fill(ACCENT);
  rect(b.x, b.y, b.w * f, 6, 3);
  fill(ACCENT_DARK);
  circle(b.x + b.w * f, b.y + 3, active ? 18 : 12);
}

// ------------------------------------------------------------
// Interaction
// ------------------------------------------------------------

function goTo(i) {
  idx = (i + stories.length) % stories.length;
  scrollY = 0;
}

function randomStory() {
  if (stories.length < 2) return;
  let r;
  do { r = floor(random(stories.length)); } while (r === idx);
  goTo(r);
}

function mousePressed() {
  if (!stories.length) return;
  const p = prevPos();
  if (dist(mouseX, mouseY, p.x, p.y) < 28) { goTo(idx - 1); return; }
  const q = nextPos();
  if (dist(mouseX, mouseY, q.x, q.y) < 28) { goTo(idx + 1); return; }
  const d = diePos();
  if (abs(mouseX - d.x) < 22 && abs(mouseY - d.y) < 22) { randomStory(); return; }
  if (overProgressBar()) { scrubbing = true; scrubTo(mouseX); return; }
  if (dist(mouseX, mouseY, sqX, sqY) < 64) { hop = 1; return; }
  if (mouseX > M.x && mouseX < M.x + M.cw && mouseY > M.y && mouseY < M.y + M.ch) {
    dragging = true;
  }
}

function mouseDragged() {
  if (scrubbing) { scrubTo(mouseX); return; }
  if (dragging) {
    scrollY -= mouseY - pmouseY;
    scrollY = constrain(scrollY, 0, maxScroll);
  }
}

function mouseReleased() {
  dragging = false;
  scrubbing = false;
}

function mouseWheel(e) {
  if (!stories.length) return;
  if (mouseX > M.x && mouseX < M.x + M.cw && mouseY > M.y && mouseY < M.y + M.ch) {
    scrollY = constrain(scrollY + e.deltaY, 0, maxScroll);
    return false;
  }
}

function keyPressed() {
  if (!stories.length) return;
  if (keyCode === RIGHT_ARROW) goTo(idx + 1);
  else if (keyCode === LEFT_ARROW) goTo(idx - 1);
  else if (key === 'r' || key === 'R') randomStory();
}

function updateCursor() {
  let over = false;
  let overBar = false;
  if (stories.length) {
    const p = prevPos();
    const q = nextPos();
    const d = diePos();
    over =
      dist(mouseX, mouseY, p.x, p.y) < 28 ||
      dist(mouseX, mouseY, q.x, q.y) < 28 ||
      (abs(mouseX - d.x) < 22 && abs(mouseY - d.y) < 22) ||
      dist(mouseX, mouseY, sqX, sqY) < 64;
    overBar = overProgressBar();
  }
  cursor(
    scrubbing || dragging ? 'grabbing'
      : overBar ? 'ew-resize'
      : over ? 'pointer'
      : 'default'
  );
}
