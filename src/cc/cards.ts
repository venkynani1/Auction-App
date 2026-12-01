// Keepsake cards drawn on a canvas, so the PNGs look the same on every phone:
// the team access pass, one card per question the team played, and the final scorecard.
import type { MemData, MemProfile, MemQuestion } from './engine';
import { money } from './engine';
import { ORGANISER, ordinal, passId, PROGRAMME } from './memories';

const W = 1080;
const D = '"Big Shoulders Display", "Arial Narrow", Impact, sans-serif';
const B = '"Barlow", "Segoe UI", system-ui, sans-serif';
const M = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
const C = {
  ink: '#070a12', panel: '#10162a', panel2: '#161e36', line: '#2f3d6b', fg: '#eef1fb', muted: '#8e98b8',
  gold: '#f5b833', gold2: '#ffd977', cyan: '#22e3ff', info: '#4fb3ff', violet: '#8b5cff', ok: '#2fd58a', live: '#ff3b55',
};
type G = CanvasRenderingContext2D;

async function fonts() {
  try {
    await Promise.all([document.fonts.load(`800 80px ${D}`), document.fonts.load(`700 30px ${B}`), document.fonts.load(`400 30px ${B}`), document.fonts.load(`500 26px ${M}`)]);
  } catch { /* system fonts */ }
}
export function loadImg(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not load the photo')); i.src = src; });
}
function rr(g: G, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function fit(g: G, text: string, maxW: number, size: number, weight = 800, font = D) {
  let s = size;
  do { g.font = `${weight} ${s}px ${font}`; s -= 2; } while (g.measureText(text).width > maxW && s > 14);
}
function wrap(g: G, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/)) {
      const t = line ? `${line} ${w}` : w;
      if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}
function glowText(g: G, text: string, x: number, y: number, color = C.cyan) {
  g.save(); g.shadowColor = color; g.shadowBlur = 28; g.fillStyle = color; g.fillText(text, x, y); g.restore();
  g.fillStyle = C.fg; g.fillText(text, x, y);
}

function base(h: number) {
  const c = document.createElement('canvas'); c.width = W; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = C.ink; g.fillRect(0, 0, W, h);
  let gr = g.createRadialGradient(W * 0.1, 0, 0, W * 0.1, 0, 1000); gr.addColorStop(0, '#22e3ff33'); gr.addColorStop(1, 'transparent'); g.fillStyle = gr; g.fillRect(0, 0, W, h);
  gr = g.createRadialGradient(W * 0.95, h, 0, W * 0.95, h, 1000); gr.addColorStop(0, '#8b5cff33'); gr.addColorStop(1, 'transparent'); g.fillStyle = gr; g.fillRect(0, 0, W, h);
  gr = g.createRadialGradient(W / 2, h * 0.45, 0, W / 2, h * 0.45, 700); gr.addColorStop(0, '#f5b83312'); gr.addColorStop(1, 'transparent'); g.fillStyle = gr; g.fillRect(0, 0, W, h);
  // circuit grid
  g.globalAlpha = 0.07; g.strokeStyle = C.info; g.lineWidth = 1;
  for (let x = 0; x <= W; x += 54) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = 0; y <= h; y += 54) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.globalAlpha = 1;
  g.lineWidth = 6; const edge = g.createLinearGradient(0, 0, W, h); edge.addColorStop(0, C.cyan); edge.addColorStop(0.55, C.violet); edge.addColorStop(1, C.gold);
  g.strokeStyle = edge; rr(g, 22, 22, W - 44, h - 44, 40); g.stroke();
  return { c, g };
}

function wordmark(g: G, y: number, size = 92) {
  g.textBaseline = 'alphabetic'; g.font = `900 ${size}px ${D}`;
  const a = 'CODE', amp = ' & ', b = 'CHAOS';
  const wa = g.measureText(a).width, wm = g.measureText(amp).width, wb = g.measureText(b).width;
  let x = (W - wa - wm - wb) / 2;
  g.textAlign = 'left';
  glowText(g, a, x, y); x += wa;
  g.fillStyle = C.gold; g.fillText(amp, x, y); x += wm;
  glowText(g, b, x, y);
}

async function photo(g: G, src: string | null | undefined, x: number, y: number, w: number, h: number, fallback: string) {
  g.save(); rr(g, x, y, w, h, 28); g.clip();
  g.fillStyle = C.panel; g.fillRect(x, y, w, h);
  let drawn = false;
  if (src) {
    try {
      const img = await loadImg(src);
      const s = Math.max(w / img.width, h / img.height);
      g.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s);
      drawn = true;
    } catch { /* fallback below */ }
  }
  if (!drawn) {
    const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#22e3ff22'); gr.addColorStop(1, '#8b5cff33');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.textAlign = 'center'; fit(g, fallback, w * 0.8, Math.min(220, h * 0.5), 900);
    glowText(g, fallback, x + w / 2, y + h / 2 + h * 0.12);
  }
  g.restore();
  g.lineWidth = 4; g.strokeStyle = C.line; rr(g, x, y, w, h, 28); g.stroke();
}

function label(g: G, text: string, value: string, x: number, y: number, maxW: number, size = 40) {
  g.textAlign = 'left'; g.fillStyle = C.muted; g.font = `700 22px ${B}`; g.fillText(text.toUpperCase().split('').join(' '), x, y);
  g.fillStyle = C.fg; fit(g, value || '—', maxW, size, 800); g.fillText(value || '—', x, y + size + 6);
}

function pill(g: G, text: string, cx: number, y: number, bg: string, fg = C.ink, size = 28) {
  g.font = `800 ${size}px ${D}`; const w = g.measureText(text).width + 64;
  g.fillStyle = bg; rr(g, cx - w / 2, y, w, size + 28, (size + 28) / 2); g.fill();
  g.fillStyle = fg; g.textAlign = 'center'; g.fillText(text, cx, y + size + 6);
}

function barcode(g: G, text: string, x: number, y: number, w: number, h: number) {
  let seed = 0; for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  let cx = x; g.fillStyle = C.fg;
  while (cx < x + w) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const bw = 2 + (seed % 5); if (seed % 3) g.fillRect(cx, y, bw, h); cx += bw + 2 + ((seed >> 4) % 4);
  }
}

/** The team's access pass: selfie, team name, members, college, event, pass id. */
export async function renderPass(p: MemProfile, selfie: string | null | undefined): Promise<HTMLCanvasElement> {
  await fonts();
  const H = 1760; const { c, g } = base(H);
  wordmark(g, 150);
  g.textAlign = 'center'; g.fillStyle = C.muted; g.font = `700 26px ${B}`;
  g.fillText(`BID WARS 2.0  ·  ${PROGRAMME}  ·  ${ORGANISER}`.toUpperCase(), W / 2, 205);
  pill(g, 'OFFICIAL TEAM ACCESS PASS', W / 2, 236, C.gold);
  await photo(g, selfie, 100, 330, 880, 620, `T${p.team}`);
  g.textAlign = 'center'; fit(g, p.name, 880, 104, 900); glowText(g, p.name.toUpperCase(), W / 2, 1066);
  pill(g, `TEAM ${p.team}`, W / 2, 1094, C.cyan);
  g.fillStyle = C.fg; g.textAlign = 'center';
  g.font = `600 36px ${B}`;
  const lines = wrap(g, p.members.join('  ·  '), 880).slice(0, 2);
  lines.forEach((l, i) => g.fillText(l, W / 2, 1214 + i * 48));
  label(g, 'Event', p.event, 100, 1340, 560, 38);
  label(g, 'Date', p.date, 700, 1340, 280, 36);
  label(g, 'College', p.college || '—', 100, 1450, 560, 34);
  label(g, 'Pass ID', passId(p), 700, 1450, 280, 30);
  barcode(g, passId(p), 100, 1540, 880, 64);
  g.textAlign = 'center'; g.fillStyle = C.ok; g.font = `800 32px ${D}`;
  g.fillText('●  ACCESS GRANTED  ●', W / 2, 1666);
  g.fillStyle = C.muted; g.font = `500 22px ${B}`; g.fillText('Bid smart · Think fast · Rule the arena', W / 2, 1708);
  return c;
}

/** One card per question the team played: the question, the options, what the team answered, the result. */
export async function renderQuestionCard(p: MemProfile, q: MemQuestion, n: number): Promise<HTMLCanvasElement> {
  await fonts();
  const m = document.createElement('canvas').getContext('2d')!;
  m.font = `600 40px ${B}`; const promptLines = wrap(m, q.prompt, W - 220).slice(0, 5);
  m.font = `500 28px ${M}`; const codeLines = q.code ? q.code.split('\n').slice(0, 8) : [];
  m.font = `400 28px ${B}`; const explainLines = q.explain ? wrap(m, q.explain, W - 220).slice(0, 3) : [];
  const optH = q.options.length ? q.options.length * 92 + 20 : 0;
  const H = 520 + promptLines.length * 52 + (codeLines.length ? codeLines.length * 40 + 60 : 0) + optH + 300 + (explainLines.length ? explainLines.length * 38 + 40 : 0) + 110;
  const { c, g } = base(H);
  wordmark(g, 120, 64);
  g.textAlign = 'center'; g.fillStyle = C.muted; g.font = `700 24px ${B}`;
  const how = q.how === 'bought' ? `WON AT AUCTION FOR ${money(q.price ?? 0).replace('₹', 'RS ')}` : q.how === 'steal' ? 'STOLEN WHEN IT OPENED TO EVERYONE' : 'OPEN TO EVERY TEAM';
  g.fillText(`${q.label}  ·  ${q.category}  ·  ${q.difficulty}`.toUpperCase(), W / 2, 176);
  pill(g, how, W / 2, 200, q.how === 'bought' ? C.gold : C.violet, q.how === 'bought' ? C.ink : C.fg, 24);
  g.fillStyle = C.fg; fit(g, q.title.toUpperCase(), 920, 72, 900); g.textAlign = 'center'; g.fillText(q.title.toUpperCase(), W / 2, 330);

  let y = 400;
  g.textAlign = 'left'; g.fillStyle = C.fg; g.font = `600 40px ${B}`;
  promptLines.forEach((l, i) => g.fillText(l, 110, y + i * 52)); y += promptLines.length * 52 + 10;
  if (codeLines.length) {
    const ch = codeLines.length * 40 + 36;
    g.fillStyle = '#050810'; rr(g, 100, y, W - 200, ch, 20); g.fill(); g.strokeStyle = C.line; g.lineWidth = 2; rr(g, 100, y, W - 200, ch, 20); g.stroke();
    g.fillStyle = '#c7f5ff'; g.font = `500 28px ${M}`;
    codeLines.forEach((l, i) => { fit(g, l, W - 260, 28, 500, M); g.fillText(l, 130, y + 46 + i * 40); });
    y += ch + 30;
  }
  if (q.options.length) {
    q.options.forEach((o, i) => {
      const right = o === q.answer || q.answer === o;
      const mine = q.picked?.startsWith(`${String.fromCharCode(65 + i)}.`);
      g.fillStyle = right ? '#2fd58a26' : mine ? '#ff3b5526' : C.panel; rr(g, 100, y, W - 200, 76, 18); g.fill();
      g.strokeStyle = right ? C.ok : mine ? C.live : C.line; g.lineWidth = right || mine ? 3 : 2; rr(g, 100, y, W - 200, 76, 18); g.stroke();
      g.fillStyle = right ? C.ok : C.info; g.font = `800 34px ${D}`; g.textAlign = 'left'; g.fillText(String.fromCharCode(65 + i), 130, y + 50);
      g.fillStyle = C.fg; fit(g, o, W - 400, 32, 600, B); g.fillText(o, 180, y + 50);
      g.textAlign = 'right'; g.font = `700 24px ${B}`;
      if (right) { g.fillStyle = C.ok; g.fillText('✓ ANSWER', W - 130, y + 48); } else if (mine) { g.fillStyle = C.live; g.fillText('OUR PICK', W - 130, y + 48); }
      y += 92;
    });
    y += 20;
  }
  // result block
  g.fillStyle = q.correct ? '#2fd58a1f' : '#ff3b551a'; rr(g, 100, y, W - 200, 250, 28); g.fill();
  g.textAlign = 'center';
  g.font = `900 110px ${D}`; g.fillStyle = q.correct ? C.ok : C.live;
  g.fillText(q.correct ? `+${q.pts}` : '0', W / 2, y + 125);
  g.fillStyle = C.muted; g.font = `700 24px ${B}`; g.fillText(q.correct ? 'POINTS WON' : 'NO POINTS THIS TIME', W / 2, y + 165);
  g.fillStyle = C.fg; g.font = `600 28px ${B}`;
  const ours = q.picked ? `We answered: ${q.picked}` : 'We did not answer in time';
  fit(g, ours, W - 280, 28, 600, B); g.fillText(ours, W / 2, y + 212);
  y += 280;
  if (!q.options.length) {
    g.fillStyle = C.ok; g.font = `700 30px ${B}`; g.textAlign = 'center'; g.fillText(`Answer: ${q.answer}`, W / 2, y); y += 50;
  }
  if (explainLines.length) {
    g.textAlign = 'left'; g.fillStyle = C.muted; g.font = `700 22px ${B}`; g.fillText('WHY', 110, y);
    g.fillStyle = C.fg; g.font = `400 28px ${B}`; explainLines.forEach((l, i) => g.fillText(l, 110, y + 40 + i * 38));
  }
  g.textAlign = 'center'; g.fillStyle = C.muted; g.font = `700 22px ${B}`;
  g.fillText(`${p.name}  ·  TEAM ${p.team}  ·  ${p.event}  ·  #${n}`.toUpperCase(), W / 2, H - 64);
  return c;
}

/** Final scorecard: position, points, every question with its points. */
export async function renderScorecard(p: MemProfile, d: MemData, selfie: string | null | undefined): Promise<HTMLCanvasElement> {
  await fonts();
  const rows = d.questions.slice(0, 18);
  const H = 1200 + rows.length * 62 + 120;
  const { c, g } = base(H);
  wordmark(g, 140);
  g.textAlign = 'center'; g.fillStyle = C.muted; g.font = `700 26px ${B}`; g.fillText(`${PROGRAMME}  ·  ${ORGANISER}`.toUpperCase(), W / 2, 194);
  const podium = d.rank !== null && d.rank <= 3;
  pill(g, d.rank === 1 ? 'CHAMPIONS' : podium ? 'PODIUM FINISH' : 'MISSION COMPLETE', W / 2, 228, podium ? C.gold : C.cyan);
  await photo(g, selfie, 240, 320, 600, 400, `T${p.team}`);
  g.textAlign = 'center'; fit(g, p.name.toUpperCase(), 880, 84, 900); glowText(g, p.name.toUpperCase(), W / 2, 822);
  g.fillStyle = C.muted; fit(g, p.members.join('  ·  '), 900, 30, 500, B); g.fillText(p.members.join('  ·  '), W / 2, 872);
  const stat = (k: string, v: string, x: number, w: number, color: string) => {
    g.fillStyle = C.panel; rr(g, x, 912, w, 160, 26); g.fill(); g.strokeStyle = C.line; g.lineWidth = 2; rr(g, x, 912, w, 160, 26); g.stroke();
    g.textAlign = 'center'; g.fillStyle = C.muted; g.font = `700 22px ${B}`; g.fillText(k, x + w / 2, 956);
    g.fillStyle = color; fit(g, v, w - 40, 70, 900); g.fillText(v, x + w / 2, 1038);
  };
  stat('POSITION', d.rank ? `${ordinal(d.rank)} / ${d.teamCount}` : '–', 100, 280, C.gold2);
  stat('POINTS', String(d.points), 400, 280, C.cyan);
  stat('CORRECT', String(d.correct), 700, 280, C.ok);
  let y = 1150;
  for (const q of rows) {
    g.textAlign = 'left'; g.fillStyle = q.how === 'bought' ? C.gold : C.violet; rr(g, 100, y - 30, 10, 40, 5); g.fill();
    const t = `${q.label}: ${q.title}`;
    g.fillStyle = C.fg; fit(g, t, 640, 30, 600, B); g.fillText(t, 130, y);
    g.textAlign = 'right'; g.fillStyle = C.muted; g.font = `500 24px ${B}`;
    g.fillText(q.how === 'bought' ? money(q.price ?? 0).replace('₹', 'Rs ') : q.how === 'steal' ? 'steal' : 'open', W - 240, y);
    g.fillStyle = q.correct ? C.ok : C.muted; g.font = `800 38px ${D}`; g.fillText(q.correct ? `+${q.pts}` : '0', W - 100, y);
    y += 62;
  }
  if (!rows.length) { g.textAlign = 'center'; g.fillStyle = C.muted; g.font = `500 28px ${B}`; g.fillText('No questions played this time.', W / 2, y); }
  g.textAlign = 'center'; g.fillStyle = C.muted; g.font = `700 22px ${B}`;
  g.fillText(`${p.event}  ·  ${p.date}  ·  ${passId(p)}`.toUpperCase(), W / 2, H - 64);
  return c;
}

export function canvasBlob(c: HTMLCanvasElement, type = 'image/png', q?: number) {
  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not draw the card'))), type, q));
}

export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
