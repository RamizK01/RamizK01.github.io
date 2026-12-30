{
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MONTHS = 36, N = 8000;

/* ---------- The game ----------
   Each round simulates patients who are either fitter or frailer. Fitness affects
   both survival and who gets the drug, so the raw curves mislead. Weighting each
   patient by 1 / P(the treatment they got | fitness) makes the groups comparable.
   hr: true hazard ratio of the drug. pFit, pFrail: chance of getting the drug. */
const CASES = [
  {hr: 1,   pFit: .78, pFrail: .22},  // looks great, does nothing
  {hr: .5,  pFit: .24, pFrail: .76},  // works, hidden because frailer patients got it
  {hr: .52, pFit: .62, pFrail: .4},   // works, looks even better than it is
  {hr: 1,   pFit: .7,  pFrail: .2},   // looks great, does nothing
];
let round = 0, pts, mix = 0, frame, right = 0, played = 0;

const simulate = c => Array.from({length: N}, () => {
  const fit = Math.random() < .5;
  const p = fit ? c.pFit : c.pFrail;
  const drug = Math.random() < p;
  const hazard = (fit ? .013 : .062) * (drug ? c.hr : 1);
  return {fit, drug, t: -Math.log(1 - Math.random()) / hazard, w: 1 / (drug ? p : 1 - p)};
});

// Weighted share still alive each month. a = 0 is raw, a = 1 is fully weighted.
function summarise(drug, a) {
  const alive = Array(MONTHS + 1).fill(0);
  let total = 0, fit = 0;
  for (const p of pts) {
    if (p.drug !== drug) continue;
    const w = p.w ** a;
    total += w;
    if (p.fit) fit += w;
    const last = Math.min(MONTHS, Math.floor(p.t));
    for (let m = 0; m <= last; m++) alive[m] += w;
  }
  return {curve: alive.map(v => v / total), fit: fit / total};
}

const pct = v => Math.round(v * 100) + '%';

function draw() {
  const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight;
  if (!W) return;
  const L = 42, R = W - 78, T = 10, B = H - 30;
  const x = m => L + (R - L) * m / MONTHS, y = v => B - (B - T) * v;
  const d = summarise(true, mix), n = summarise(false, mix);
  const step = c => c.map((v, i) => i ? `H${x(i).toFixed(1)}V${y(v).toFixed(1)}` : `M${x(0)} ${y(v)}`).join('');
  const back = c => c.map((v, i) => [v, i]).reverse().map(([v, i], k) => k ? `V${y(v).toFixed(1)}H${x(i).toFixed(1)}` : `L${x(i)} ${y(v)}`).join('');
  let yd = y(d.curve[MONTHS]), yn = y(n.curve[MONTHS]);
  const gap = 20 - Math.abs(yd - yn);
  if (gap > 0) { const s = yd <= yn ? -1 : 1; yd += s * gap / 2; yn -= s * gap / 2; }
  const grid = [0, .5, 1].map(v => `<line x1="${L}" x2="${R}" y1="${y(v)}" y2="${y(v)}" stroke="#5a459f"/><text class="axis" x="${L - 8}" y="${y(v) + 5}" text-anchor="end">${v * 100}%</text>`).join('');
  const ticks = [0, 12, 24, 36].map(m => `<text class="axis" x="${x(m)}" y="${H - 6}" text-anchor="${m ? 'middle' : 'start'}">${m === 36 && W > 420 ? '36 months' : m}</text>`).join('');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = grid + ticks +
    `<path d="${step(d.curve)}${back(n.curve)}Z" fill="#f7a8c4" opacity=".28"/>` +
    `<path d="${step(n.curve)}" fill="none" stroke="#f7a8c4" stroke-width="4"/>` +
    `<path d="${step(d.curve)}" fill="none" stroke="#dcf24a" stroke-width="4"/>` +
    `<text x="${R + 10}" y="${yd + 5}" style="fill:#dcf24a">Drug</text>` +
    `<text x="${R + 10}" y="${yn + 5}" style="fill:#f7a8c4">No drug</text>` +
    `<text class="axis" x="${L + 8}" y="${B - 10}">Patients still alive</text>`;
  $('mixT').style.width = pct(d.fit); $('mixTn').textContent = pct(d.fit) + ' fitter';
  $('mixC').style.width = pct(n.fit); $('mixCn').textContent = pct(n.fit) + ' fitter';
  return {d, n};
}

function describe() {
  const d = summarise(true, mix), n = summarise(false, mix);
  $('chartText').textContent = `${mix ? 'Weighted' : 'Raw'} survival at 24 months: ${pct(d.curve[24])} with the drug, ${pct(n.curve[24])} without.`;
  $('mixTitle').textContent = mix ? 'After weighting, the groups match' : 'Who was in each group?';
}

function glide(to) {
  cancelAnimationFrame(frame);
  const from = mix, t0 = performance.now(), ms = calm ? 1 : 1400;
  const tick = now => {
    const k = Math.min(1, Math.max(0, (now - t0) / ms));
    mix = from + (to - from) * (k * k * (3 - 2 * k));
    draw();
    if (k < 1) frame = requestAnimationFrame(tick); else describe();
  };
  frame = requestAnimationFrame(tick);
  $('flip').textContent = to ? 'Show the raw data' : 'Show it weighted';
  $('flip').dataset.to = to ? 0 : 1;
}

function deal() {
  cancelAnimationFrame(frame);
  pts = simulate(CASES[round % CASES.length]);
  mix = 0;
  $('ask').hidden = false; $('ask').style.display = ''; $('answer').hidden = true;
  draw(); describe();
}

function guess(saysYes) {
  const c = CASES[round % CASES.length], works = c.hr < 1, ok = saysYes === works;
  played++; if (ok) right++;
  const raw = [summarise(true, 0), summarise(false, 0)], adj = [summarise(true, 1), summarise(false, 1)];
  const points = pair => Math.round((pair[0].curve[24] - pair[1].curve[24]) * 100);
  const size = v => `${Math.abs(v)} ${Math.abs(v) === 1 ? 'point' : 'points'}`;
  const a = points(raw), b = points(adj);
  const who = c.pFit > c.pFrail ? 'Fitter' : 'Frailer';
  const text = works
    ? `${who} patients were more likely to get the drug, which ${c.pFit > c.pFrail ? 'flattered' : 'hid'} it. Compare like with like and it adds ${size(b)} of survival at two years.`
    : `Fitter patients were more likely to get the drug. Compare like with like and a ${a}-point lead at two years shrinks to ${size(b)}. What’s left is noise.`;
  const head = document.createElement('b');
  head.textContent = (ok ? 'Right. ' : 'Not quite. ') + (works ? 'It works.' : 'It’s a mirage.');
  $('verdict').replaceChildren(head, text);
  $('score').textContent = `You’ve called ${right} of ${played}. Simulated patients, real method: inverse probability weighting.`;
  $('ask').hidden = true; $('ask').style.display = 'none'; $('answer').hidden = false;
  $('next').focus({preventScroll: true});
  glide(1);
}

$('yes').onclick = () => guess(true);
$('no').onclick = () => guess(false);
$('next').onclick = () => { round++; deal(); $('yes').focus({preventScroll: true}); };
$('flip').onclick = e => glide(+e.currentTarget.dataset.to);
deal();
const resized = new ResizeObserver(draw);
resized.observe($('chart'));

/* ---------- Project pictures ---------- */
const lanes = [[20,210],[90,330],[60,150],[190,400],[250,250],[140,470]];
$('trials').innerHTML = lanes.map(([s, w], i) =>
  `<rect x="${s}" y="${12 + i * 30}" width="${w}" height="20" rx="4" fill="${['#2b1a5e', '#6a4bc4', '#f7a8c4'][i % 3]}"/>` +
  `<circle cx="${s + w}" cy="${22 + i * 30}" r="10" fill="#fff" stroke="#2b1a5e" stroke-width="3"/>`).join('');

let dots = '';
for (let la = -75; la <= 75; la += 15) for (let lo = -80; lo <= 80; lo += 16) {
  const a = la * Math.PI / 180, o = lo * Math.PI / 180;
  const r = 2 + 6 * Math.abs(Math.sin(la * 1.7 + lo * .9)) * Math.cos(o) * Math.cos(a);
  dots += `<circle cx="${(160 + 100 * Math.cos(a) * Math.sin(o)).toFixed(1)}" cy="${(110 - 100 * Math.sin(a)).toFixed(1)}" r="${r.toFixed(1)}" fill="${r > 5 ? '#dcf24a' : '#f7a8c4'}"/>`;
}
$('globe').innerHTML = `<circle cx="160" cy="110" r="108" fill="#2b1a5e"/>${dots}`;
}
