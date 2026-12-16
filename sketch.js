const SYMPTOMS = ['Nausea', 'Vomit', 'Phonophobia', 'Photophobia'];

const SYMPTOM_COLORS = {
  Nausea: [64, 214, 190],
  Vomit: [190, 120, 255],
  Phonophobia: [255, 222, 112],
  Photophobia: [122, 205, 255],
};

const INTENSITY_COLORS = {
  0: [150, 156, 172],
  1: [96, 168, 255],
  2: [178, 112, 255],
  3: [255, 84, 114],
};

const INTENSITY_LABELS = { 0: 'Unspecified', 1: 'Mild', 2: 'Medium', 3: 'Severe' };
const DURATION_LABELS = { 1: '1–72 h', 2: '> 72 h', 3: '4–72 h' };
const DURATION_SIZE = { 1: 7, 2: 10, 3: 14 };
const INTENSITY_SCALE = { 0: 0.85, 1: 0.75, 2: 1.0, 3: 1.3 };
const FREQUENCY_LABELS = {
  1: '1–4 / month',
  2: '5–10 / month',
  3: '11–15 / month',
  4: '16–30 / month',
  5: '> 30 / month',
  6: '60–90 / month',
  7: '> 120 / month',
  8: '30–60 / month',
};
const FREQUENCY_TICKS = { 1: '1–4', 2: '5–10', 3: '11–15', 4: '16–30', 5: '>30', 6: '60–90', 7: '>120', 8: '30–60' };
const INTENSITY_BANDS = { 3: 0.08, 2: 0.39, 1: 0.7, 0: 0.93 };
const INTENSITY_SHORT = { 0: 'n/a', 1: 'mild', 2: 'medium', 3: 'severe' };
const LOCATION_LABELS = { 0: 'Unspecified', 1: 'Unilateral', 2: 'Bilateral' };
const CHARACTER_LABELS = { 0: 'Unspecified', 1: 'Pulsating', 2: 'Pressing' };
const GOLDEN_ANGLE = 2.39996;

let table;
let orbs = [];
let sprites = {};
let ripples = [];
let activeSymptoms = new Set();
let activeIntensities = new Set();
let selected = null;
let hovered = null;
let layoutMode = 'scatter';
let cnv;

function viewShift() {
  return Math.min(70, width * 0.05);
}

function ageToX(a) {
  return map(a, 14, 86, 110, width - 110);
}

function preload() {
  table = loadTable('migraine_data-selected-columns.csv', 'csv', 'header');
}

function setup() {
  cnv = createCanvas(windowWidth, windowHeight);
  cnv.parent('canvas-wrap');
  textFont('Space Grotesk');
  buildSprites();
  buildOrbs();
  wireUI();
  updateStats();
}

function buildSprites() {
  for (const key of Object.keys(INTENSITY_COLORS)) {
    sprites[key] = makeSprite(INTENSITY_COLORS[key]);
  }
}

function makeSprite(col) {
  const s = createGraphics(160, 160);
  const ctx = s.drawingContext;
  const g = ctx.createRadialGradient(80, 80, 0, 80, 80, 80);
  const c = `${col[0]},${col[1]},${col[2]}`;
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.14, `rgba(${c},0.95)`);
  g.addColorStop(0.32, `rgba(${c},0.42)`);
  g.addColorStop(1, `rgba(${c},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(80, 80, 80, 0, Math.PI * 2);
  ctx.fill();
  return s;
}

function buildOrbs() {
  const counts = {};
  for (let i = 0; i < table.getRowCount(); i++) {
    const o = new Orb(table.getRow(i), i);
    counts[o.intensity] = (counts[o.intensity] || 0) + 1;
    o.catIdx = counts[o.intensity] - 1;
    orbs.push(o);
  }
}

class Orb {
  constructor(row, idx) {
    this.idx = idx + 1;
    this.age = row.getNum('Age');
    this.freq = row.getNum('Frequency');
    this.dur = row.getNum('Duration');
    this.loc = row.getNum('Location');
    this.char = row.getNum('Character');
    this.intensity = row.getNum('Intensity');
    this.symptoms = {
      Nausea: row.getNum('Nausea') === 1,
      Vomit: row.getNum('Vomit') === 1,
      Phonophobia: row.getNum('Phonophobia') === 1,
      Photophobia: row.getNum('Photophobia') === 1,
    };
    this.baseR = (DURATION_SIZE[this.dur] || 10) * INTENSITY_SCALE[this.intensity];
    this.catIdx = 0;
    this.phase = random(TWO_PI);
    this.jx = random(-16, 16);
    this.jy = random(-16, 16);
    this.pos = createVector(width / 2, height / 2);
  }

  target() {
    if (activeIntensities.size > 0 && layoutMode !== 'spiral') {
      const bx = ageToX(this.age);
      const frac = INTENSITY_BANDS[this.intensity] ?? 0.5;
      return createVector(bx, lerp(190, height - 150, frac));
    }
    if (layoutMode === 'spiral') {
      const maxR = min(width, height) * 0.42;
      let boost = 1;
      if (activeSymptoms.size > 0) boost = Math.min(2.2, (width / 2 - 50) / maxR);
      const r = map(this.age, 14, 86, min(width, height) * 0.1, maxR);
      const a = this.idx * GOLDEN_ANGLE;
      return createVector(width / 2 + cos(a) * r * boost, height / 2 + sin(a) * r * 0.92);
    }
    const x = ageToX(this.age);
    const y = map(this.freq, 1, 8, height - 150, 190);
    return createVector(x, y);
  }

  update(t) {
    const tgt = this.target();
    if (layoutMode === 'spiral') tgt.x -= viewShift();
    tgt.x += this.jx + sin(t * 0.5 + this.phase) * 2.5;
    tgt.y += this.jy + cos(t * 0.4 + this.phase) * 3;
    for (const rp of ripples) {
      const age = (t - rp.t0) / 1.1;
      if (age > 1) continue;
      const waveR = age * 360;
      const d = dist(this.pos.x, this.pos.y, rp.x, rp.y);
      const k = max(0, 1 - abs(d - waveR) / 70);
      const f = 30 * k * (1 - age);
      const dd = max(d, 1);
      tgt.x += ((this.pos.x - rp.x) / dd) * f;
      tgt.y += ((this.pos.y - rp.y) / dd) * f;
    }
    this.pos.lerp(tgt, 0.06);
  }

  radius(t) {
    const speed = 0.9 + this.freq * 0.14;
    return this.baseR * (1 + 0.14 * sin(t * speed + this.phase));
  }

  matches() {
    const okSymptom =
      activeSymptoms.size === 0 ||
      SYMPTOMS.some((s) => this.symptoms[s] && activeSymptoms.has(s));
    const okIntensity = activeIntensities.size === 0 || activeIntensities.has(this.intensity);
    return okSymptom && okIntensity;
  }

  draw(t) {
    const dim = !this.matches();
    const r = this.radius(t);
    const col = INTENSITY_COLORS[this.intensity];
    push();
    drawingContext.globalAlpha = dim ? 0.07 : activeSymptoms.size > 0 ? 1 : 0.9;
    image(sprites[this.intensity], this.pos.x - 2.5 * r, this.pos.y - 2.5 * r, 5 * r, 5 * r);
    drawingContext.globalAlpha = dim ? 0.05 : activeSymptoms.size > 0 ? 0.95 : 0.85;
    noStroke();
    fill(col[0], col[1], col[2]);
    ellipse(this.pos.x, this.pos.y, r * 1.1);
    pop();

    if (dim) return;

    noFill();
    strokeWeight(1);
    if (this.loc === 2) {
      stroke(220, 228, 255, 70);
      ellipse(this.pos.x, this.pos.y, r * 2 + 9);
    }
    if (this.char === 2) {
      stroke(220, 228, 255, 70);
      drawingContext.setLineDash([3, 4]);
      ellipse(this.pos.x, this.pos.y, r * 2 + 15);
      drawingContext.setLineDash([]);
    }

    const orbSpeed = 0.15 + this.freq * 0.018;
    for (let k = 0; k < SYMPTOMS.length; k++) {
      const name = SYMPTOMS[k];
      if (!this.symptoms[name]) continue;
      if (activeSymptoms.size > 0 && !activeSymptoms.has(name)) continue;
      const a = t * orbSpeed + this.phase + k * HALF_PI;
      const sr = r + 11;
      const sx = this.pos.x + cos(a) * sr;
      const sy = this.pos.y + sin(a) * sr;
      const sc = SYMPTOM_COLORS[name];
      stroke(sc[0], sc[1], sc[2], 80);
      line(this.pos.x, this.pos.y, sx, sy);
      noStroke();
      fill(sc[0], sc[1], sc[2], 230);
      ellipse(sx, sy, 4.2);
    }

    if (this === hovered || this === selected) {
      noFill();
      stroke(255, 240);
      strokeWeight(1.2);
      const rr = r * 2 + 22 + (this === selected ? 6 : 0);
      drawingContext.setLineDash([4, 6]);
      drawingContext.lineDashOffset = -frameCount * 0.25;
      ellipse(this.pos.x, this.pos.y, rr);
      drawingContext.setLineDash([]);
      drawingContext.lineDashOffset = 0;
    }
  }
}

function draw() {
  const t = millis() / 1000;
  drawBackground();
  drawAura(t);
  drawRipples(t);

  for (const o of orbs) o.update(t);

  hovered = null;
  if (mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height) {
    let best = Infinity;
    for (const o of orbs) {
      if (!o.matches()) continue;
      const d = dist(mouseX, mouseY, o.pos.x, o.pos.y);
      if (d < o.radius(t) + 6 && d < best) {
        best = d;
        hovered = o;
      }
    }
  }

  if (activeSymptoms.size > 0) {
    for (const sym of activeSymptoms) {
      const col = SYMPTOM_COLORS[sym];
      const matched = orbs
        .filter((o) => o.symptoms[sym] && o.matches())
        .sort((a, b) => a.pos.x - b.pos.x);
      if (matched.length < 2) continue;
      push();
      noFill();
      drawingContext.shadowBlur = 14;
      drawingContext.shadowColor = `rgba(${col[0]},${col[1]},${col[2]},0.8)`;
      stroke(col[0], col[1], col[2], 180);
      strokeWeight(1);
      beginShape();
      for (const o of matched) vertex(o.pos.x, o.pos.y);
      endShape();
      drawingContext.shadowBlur = 0;
      stroke(255, 255, 255, 110);
      strokeWeight(0.5);
      beginShape();
      for (const o of matched) vertex(o.pos.x, o.pos.y);
      endShape();
      pop();
    }
  }

  for (const o of orbs) o.draw(t);
  drawAxes();

  cnv.elt.style.cursor = hovered ? 'pointer' : 'default';
  updateTooltip();
}

function drawBackground() {
  background(8, 10, 20);
  const g = drawingContext.createRadialGradient(
    width / 2, height / 2, 0,
    width / 2, height / 2, max(width, height) * 0.7
  );
  g.addColorStop(0, 'rgba(42, 50, 96, 0.32)');
  g.addColorStop(1, 'rgba(8, 10, 20, 0)');
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, 0, width, height);
}

function drawAura(t) {
  noFill();
  strokeWeight(1.4);
  for (let w = 0; w < 3; w++) {
    stroke(130, 150, 255, 13 - w * 3);
    beginShape();
    for (let x = -20; x <= width + 20; x += 14) {
      const spread = 34 + w * 30;
      const y =
        height * (0.36 + w * 0.17) +
        sin(x * 0.011 + t * 0.9 + w * 1.7) * spread * (0.6 + 0.4 * sin(x * 0.0035 + t * 0.4));
      vertex(x, y);
    }
    endShape();
  }
}

function drawRipples(t) {
  ripples = ripples.filter((rp) => t - rp.t0 < 1.15);
  for (const rp of ripples) {
    const age = (t - rp.t0) / 1.1;
    noFill();
    stroke(255, 255, 255, 60 * (1 - age));
    strokeWeight(1.5);
    ellipse(rp.x, rp.y, age * 720);
  }
}

function drawAxes() {
  push();
  noStroke();
  textSize(11);
  fill(190, 200, 230, 85);
  if (layoutMode === 'spiral') {
    textAlign(CENTER, CENTER);
    text('spiral of age — young near the center, older toward the edge', width / 2, height - 66);
    pop();
    return;
  }
  textAlign(CENTER, TOP);
  for (let a = 20; a <= 70; a += 10) {
    const x = ageToX(a);
    stroke(190, 200, 230, 50);
    line(x, height - 150, x, height - 144);
    noStroke();
    text(a, x, height - 104);
  }
  text('age →', width / 2, height - 82);
  if (activeIntensities.size > 0) {
    textAlign(RIGHT, CENTER);
    for (const key of [3, 2, 1, 0]) {
      const c = INTENSITY_COLORS[key];
      fill(c[0], c[1], c[2], 170);
      text(INTENSITY_SHORT[key], 94, lerp(190, height - 150, INTENSITY_BANDS[key]));
    }
    pop();
    return;
  }
  textAlign(RIGHT, CENTER);
  for (let f = 1; f <= 8; f++) {
    const y = map(f, 1, 8, height - 150, 190);
    stroke(190, 200, 230, 50);
    line(100, y, 106, y);
    noStroke();
    text(FREQUENCY_TICKS[f] || f, 94, y);
  }
  push();
  translate(46, height / 2);
  rotate(-HALF_PI);
  textAlign(CENTER, CENTER);
  text('attacks / month →', 0, 0);
  pop();
  pop();
}

function mouseClicked(evt) {
  if (evt && evt.target !== cnv.elt) return;
  if (hovered) {
    selected = hovered;
    showDetail(selected);
  } else {
    selected = null;
    hideDetail();
    ripples.push({ x: mouseX, y: mouseY, t0: millis() / 1000 });
    if (ripples.length > 4) ripples.shift();
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function wireUI() {
  const syncChips = (selector, isActive) => {
    document.querySelectorAll(selector).forEach((b) => {
      b.classList.toggle('active', isActive(b));
    });
  };
  document.querySelectorAll('.chip[data-symptom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = btn.dataset.symptom;
      if (s === '') activeSymptoms.clear();
      else if (activeSymptoms.has(s)) activeSymptoms.delete(s);
      else activeSymptoms.add(s);
      syncChips('.chip[data-symptom]', (b) =>
        b.dataset.symptom === '' ? false : activeSymptoms.has(b.dataset.symptom)
      );
      updateStats();
    });
  });
  document.querySelectorAll('.chip[data-intensity]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const raw = btn.dataset.intensity;
      if (raw === '') activeIntensities.clear();
      else {
        const v = Number(raw);
        if (activeIntensities.has(v)) activeIntensities.delete(v);
        else activeIntensities.add(v);
      }
      syncChips('.chip[data-intensity]', (b) =>
        b.dataset.intensity === ''
          ? false
          : activeIntensities.has(Number(b.dataset.intensity))
      );
      updateStats();
    });
  });
  const lb = document.getElementById('layout-btn');
  lb.addEventListener('click', () => {
    layoutMode = layoutMode === 'scatter' ? 'spiral' : 'scatter';
    lb.textContent = layoutMode === 'scatter' ? '✦ spiral by age' : '✦ scatter by age & frequency';
  });
}

function updateStats() {
  const el = document.getElementById('stats');
  const total = orbs.length;
  const list = orbs.filter((o) => o.matches());
  if (list.length === 0) {
    el.innerHTML = `
      <p class="label">filter</p>
      <h2>0 patients</h2>
      <div class="rows"><div><span>—</span><small>no match</small></div></div>`;
    return;
  }
  const avgAge = (list.reduce((s, o) => s + o.age, 0) / list.length).toFixed(1);
  const pct = ((list.length / total) * 100).toFixed(0);
  const severe = list.filter((o) => o.intensity === 3).length;
  const symNames = SYMPTOMS.filter((s) => activeSymptoms.has(s));
  const intKeys = [...activeIntensities].sort();
  let label = 'overview';
  let title = `${total} patients`;
  let color = null;
  if (symNames.length > 0 || intKeys.length > 0) {
    title = [...symNames, ...intKeys.map((k) => INTENSITY_LABELS[k])].join(' + ');
    label =
      symNames.length > 0 && intKeys.length > 0
        ? 'combined filter'
        : symNames.length > 0
          ? 'constellation'
          : 'intensity category';
    color = symNames.length > 0 ? SYMPTOM_COLORS[symNames[0]] : INTENSITY_COLORS[intKeys[0]];
  }
  const rows =
    intKeys.length > 0
      ? `
        <div><span>${list.length} / ${total}</span><small>patients · ${pct}%</small></div>
        <div><span>${avgAge}</span><small>avg age</small></div>`
      : `
        <div><span>${avgAge}</span><small>avg age</small></div>
        <div><span>${severe}</span><small>severe</small></div>`;
  const style = color ? ` style="color:rgb(${trip(color)})"` : '';
  el.innerHTML = `
    <p class="label">${label}</p>
    <h2${style}>${title}</h2>
    <div class="rows">${rows}</div>`;
}

function showDetail(o) {
  const el = document.getElementById('detail');
  const ic = INTENSITY_COLORS[o.intensity];
  const size = [44, 44, 58, 72][o.intensity] || 44;
  const beat = ({ 0: 2.6, 1: 3.2, 2: 2.1, 3: 1.2 }[o.intensity] || 2.6).toFixed(2) + 's';
  const sym =
    SYMPTOMS.filter((s) => o.symptoms[s])
      .map((s) => `<span class="sym" style="--c:${trip(SYMPTOM_COLORS[s])}">${s}</span>`)
      .join('') || '<span class="sym none">none reported</span>';
  el.innerHTML = `
    <button class="close" id="detail-close">✕</button>
    <p class="d-num">patient #${o.idx}</p>
    <div class="pulse-orb" style="--c:${trip(ic)};--s:${size}px;--d:${beat}"></div>
    <dl>
      <div><dt>age</dt><dd>${o.age}</dd></div>
      <div><dt>frequency</dt><dd>${FREQUENCY_LABELS[o.freq] || o.freq}</dd></div>
      <div><dt>duration</dt><dd>${DURATION_LABELS[o.dur] || o.dur}</dd></div>
      <div><dt>pain</dt><dd>${CHARACTER_LABELS[o.char]} · ${LOCATION_LABELS[o.loc]}</dd></div>
      <div><dt>intensity</dt><dd class="i-${o.intensity}">${INTENSITY_LABELS[o.intensity]}</dd></div>
    </dl>
    <p class="label">symptoms</p>
    <div class="syms">${sym}</div>`;
  el.classList.add('open');
  document.getElementById('detail-close').onclick = () => {
    selected = null;
    hideDetail();
  };
}

function hideDetail() {
  document.getElementById('detail').classList.remove('open');
}

function updateTooltip() {
  const el = document.getElementById('tooltip');
  if (!hovered) {
    el.hidden = true;
    return;
  }
  const o = hovered;
  el.innerHTML = `
    <b>patient #${o.idx}</b>
    <span>${o.age} yrs · ${FREQUENCY_LABELS[o.freq] || o.freq}</span>
    <span>${INTENSITY_LABELS[o.intensity]} · ${DURATION_LABELS[o.dur] || o.dur} · ${CHARACTER_LABELS[o.char]}</span>`;
  el.hidden = false;
  const pad = 18;
  const r = el.getBoundingClientRect();
  let x = mouseX + pad;
  let y = mouseY + pad;
  if (x + r.width > width - 10) x = mouseX - r.width - pad;
  if (y + r.height > height - 10) y = mouseY - r.height - pad;
  el.style.left = x + 'px';
  el.style.top = y + 'px';
}

function trip(c) {
  return `${c[0]},${c[1]},${c[2]}`;
}
